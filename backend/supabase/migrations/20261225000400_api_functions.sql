-- SIBOOK 4/5: function yang dipanggil frontend lewat supabase.rpc()

create function private.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Harus login' using errcode = '42501'; end if;
  return auth.uid();
end $$;

create function private.lock_open_session(p_session_id uuid) returns public.reading_sessions
language plpgsql security definer set search_path = '' as $$
declare s public.reading_sessions;
begin
  select * into s from public.reading_sessions
  where id = p_session_id and user_id = private.require_user() for update;
  if not found then raise exception 'Sesi tidak ditemukan'; end if;
  if s.status not in ('active', 'paused') then raise exception 'Sesi sudah berakhir'; end if;
  return s;
end $$;

-- ---------- Sesi membaca ----------

create function public.start_session(
  p_user_book_id uuid, p_target_minutes int, p_target_pages int default null
) returns public.reading_sessions
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); ub public.user_books; s public.reading_sessions;
begin
  select * into ub from public.user_books where id = p_user_book_id and user_id = v_user for update;
  if not found then raise exception 'Buku tidak ada di rak'; end if;
  if ub.status = 'completed' then raise exception 'Buku sudah selesai dibaca'; end if;
  if exists (select 1 from public.reading_sessions where user_id = v_user and status in ('active', 'paused')) then
    raise exception 'Masih ada sesi yang belum diakhiri';
  end if;
  if ub.status = 'want_to_read' then update public.user_books set status = 'ongoing' where id = ub.id; end if;
  insert into public.reading_sessions (user_id, user_book_id, target_minutes, target_pages, start_page)
  values (v_user, ub.id, p_target_minutes, p_target_pages, ub.current_page) returning * into s;
  return s;
end $$;

create function public.pause_session(p_session_id uuid) returns public.reading_sessions
language plpgsql security definer set search_path = '' as $$
declare s public.reading_sessions := private.lock_open_session(p_session_id);
begin
  if s.status = 'active' then
    update public.reading_sessions set status = 'paused', paused_at = now() where id = s.id returning * into s;
  end if;
  return s;
end $$;

create function public.resume_session(p_session_id uuid) returns public.reading_sessions
language plpgsql security definer set search_path = '' as $$
declare s public.reading_sessions := private.lock_open_session(p_session_id);
begin
  if s.status = 'paused' then
    update public.reading_sessions set status = 'active', paused_at = null,
      paused_s = paused_s + extract(epoch from now() - s.paused_at)
    where id = s.id returning * into s;
  end if;
  return s;
end $$;

create function public.cancel_session(p_session_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.reading_sessions := private.lock_open_session(p_session_id);
begin
  update public.reading_sessions set status = 'cancelled', paused_at = null, ended_at = now() where id = s.id;
end $$;

-- Durasi sesi dihitung dari jam server, bukan dari browser.
create function private.session_durations(s public.reading_sessions, out elapsed numeric, out paused numeric, out active numeric)
language sql stable set search_path = '' as $$
  select e, p, greatest(e - p, 0) from (
    select extract(epoch from now() - s.started_at) as e,
      s.paused_s + case when s.status = 'paused' then extract(epoch from now() - s.paused_at) else 0 end as p
  ) t
$$;

-- Dipanggil saat "Reading Not Detected" muncul. Sesi otomatis dijeda sampai
-- resume_session dipanggil. Melewati max_warnings, sesi berstatus 'failed'.
create function public.record_warning(p_session_id uuid) returns public.reading_sessions
language plpgsql security definer set search_path = '' as $$
declare s public.reading_sessions := private.lock_open_session(p_session_id); v record; v_max int;
begin
  if s.status = 'paused' then return s; end if; -- peringatan yang sama tidak dihitung dua kali
  select max_warnings into v_max from public.app_settings;
  if s.warning_count + 1 > v_max then
    v := private.session_durations(s);
    update public.reading_sessions set status = 'failed', warning_count = warning_count + 1, ended_at = now(),
      elapsed_s = v.elapsed, paused_s = v.paused, active_s = v.active
    where id = s.id returning * into s;
  else
    update public.reading_sessions set status = 'paused', paused_at = now(), warning_count = warning_count + 1
    where id = s.id returning * into s;
  end if;
  return s;
end $$;

-- Mengecek syarat lolos tanpa mengakhiri sesi. Dipakai saat tombol selesai ditekan:
-- jika passed = false, tawarkan "Lanjut membaca" atau "Akhiri tanpa XP dan streak".
create function public.get_session_progress(p_session_id uuid, p_reading_s numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.reading_sessions := private.lock_open_session(p_session_id); v record; cfg public.app_settings; v_need numeric;
begin
  select * into cfg from public.app_settings;
  v := private.session_durations(s);
  v_need := s.target_minutes * 60 * cfg.min_reading_ratio;
  return jsonb_build_object(
    'active_s', round(v.active), 'target_s', s.target_minutes * 60, 'time_ok', v.active >= s.target_minutes * 60,
    'reading_s', round(coalesce(p_reading_s, 0)), 'required_reading_s', v_need, 'reading_ok', coalesce(p_reading_s, 0) >= v_need,
    'warning_count', s.warning_count, 'max_warnings', cfg.max_warnings,
    'passed', v.active >= s.target_minutes * 60 and coalesce(p_reading_s, 0) >= v_need);
end $$;

-- Mengakhiri sesi. Frontend mengirim halaman akhir dan ringkasan durasi dari modul kamera.
create function public.finish_session(
  p_session_id uuid, p_end_page int,
  p_reading_s numeric, p_uncertain_s numeric, p_absent_s numeric, p_gap_s numeric default 0
) returns public.reading_sessions
language plpgsql security definer set search_path = '' as $$
declare
  s public.reading_sessions := private.lock_open_session(p_session_id);
  ub public.user_books; v record; v_total int; v_active numeric; v_passed boolean; v_xp int := 0; cfg public.app_settings;
begin
  select * into ub from public.user_books where id = s.user_book_id for update;
  select coalesce(ub.total_pages, b.total_pages) into v_total from public.books b where b.id = ub.book_id;
  if p_end_page is null or p_end_page < s.start_page or p_end_page > v_total then
    raise exception 'Halaman akhir harus antara % dan %', s.start_page, v_total;
  end if;
  if p_reading_s is null or p_uncertain_s is null or p_absent_s is null then
    raise exception 'Hasil kamera wajib dikirim';
  end if;

  v := private.session_durations(s);
  if p_reading_s + p_uncertain_s + p_absent_s + coalesce(p_gap_s, 0) > v.elapsed + 10 then
    raise exception 'Durasi dari kamera melebihi durasi sesi';
  end if;
  select * into cfg from public.app_settings;
  v_active := least(v.active, cfg.max_session_minutes * 60);
  -- Peringatan tidak perlu dicek: sesi yang melewati batas sudah berstatus 'failed'.
  v_passed := v_active >= s.target_minutes * 60
    and p_reading_s >= s.target_minutes * 60 * cfg.min_reading_ratio;
  if v_passed then v_xp := private.xp_for_target(s.target_minutes); end if;

  update public.reading_sessions set
    status = 'completed', ended_at = now(), paused_at = null, end_page = p_end_page,
    elapsed_s = v.elapsed, paused_s = v.paused, active_s = v_active,
    reading_s = p_reading_s, uncertain_s = p_uncertain_s, absent_s = p_absent_s, gap_s = coalesce(p_gap_s, 0),
    passed = v_passed, xp_earned = v_xp
  where id = s.id returning * into s;

  update public.user_books set
    current_page = greatest(current_page, p_end_page),
    status = case when p_end_page >= v_total then 'completed'::public.book_status else 'ongoing'::public.book_status end
  where id = ub.id;

  perform private.award_xp(s.user_id, v_xp, 'session', s.id);
  perform private.evaluate_badges(s.user_id);
  return s;
end $$;

-- ---------- Beranda dan profil ----------

create function public.get_my_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'total_xp', p.total_xp,
    'weekly_xp', private.weekly_xp(p.id),
    'current_streak', private.effective_streak(p.id),
    'longest_streak', p.longest_streak,
    'league_tier', p.league_tier,
    'daily_target_minutes', p.daily_target_minutes,
    'minutes_today', (
      select coalesce(floor(sum(s.active_s) / 60), 0)::int from public.reading_sessions s
      where s.user_id = p.id and s.status = 'completed'
        and (s.ended_at at time zone p.timezone)::date = private.local_today(p.id)),
    'week', (
      select jsonb_agg(jsonb_build_object('date', d::date, 'done', r.user_id is not null) order by d)
      from generate_series(date_trunc('week', private.local_today(p.id)::timestamp),
                           date_trunc('week', private.local_today(p.id)::timestamp) + interval '6 days', interval '1 day') d
      left join public.reading_days r on r.user_id = p.id and r.reading_date = d::date)
  ) from public.profiles p where p.id = private.require_user()
$$;

create function public.equip_avatar_item(p_item_id uuid, p_equipped boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  if not exists (select 1 from public.user_avatar_items where user_id = v_user and item_id = p_item_id) then
    raise exception 'Item belum terbuka';
  end if;
  update public.user_avatar_items u set equipped = (p_equipped and u.item_id = p_item_id)
  from public.avatar_items i, public.avatar_items chosen
  where u.user_id = v_user and i.id = u.item_id and chosen.id = p_item_id and i.slot = chosen.slot;
end $$;

-- ---------- Liga dan teman ----------

-- Grup liga pengguna minggu ini. Kosong jika belum mendapat XP sesi minggu ini.
create function public.get_league_leaderboard()
returns table (rank int, user_id uuid, display_name text, avatar_url text, weekly_xp int,
               tier public.league_tier, zone text, is_self boolean)
language sql stable security definer set search_path = '' as $$
  select s.rnk, p.id, p.display_name, p.avatar_url, s.xp, g.tier, s.zone, p.id = me.user_id
  from public.league_members me
  join public.league_groups g on g.id = me.group_id
  cross join lateral private.league_standings(g.id) s
  join public.profiles p on p.id = s.user_id
  where me.user_id = private.require_user() and me.week_start = private.week_start()
  order by s.rnk
$$;

create function public.get_friend_leaderboard()
returns table (rank int, user_id uuid, display_name text, avatar_url text, weekly_xp int, streak int, shared_streak int, is_self boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select private.require_user() as id),
  people as (select id from me union select private.friend_ids(id) from me)
  select (rank() over (order by private.weekly_xp(p.id) desc))::int, p.id, p.display_name, p.avatar_url,
    private.weekly_xp(p.id), private.effective_streak(p.id),
    case when p.id = me.id then null else private.shared_streak(me.id, p.id) end, p.id = me.id
  from people join public.profiles p on p.id = people.id cross join me order by 1, 3
$$;

create function public.send_friend_request(p_username text) returns public.friendship_status
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_target uuid; f public.friendships;
begin
  select id into v_target from public.profiles where username = lower(trim(p_username));
  if v_target is null then raise exception 'Pengguna tidak ditemukan'; end if;
  if v_target = v_user then raise exception 'Tidak bisa menambahkan diri sendiri'; end if;
  select * into f from public.friendships
  where least(requester_id, addressee_id) = least(v_user, v_target)
    and greatest(requester_id, addressee_id) = greatest(v_user, v_target) for update;
  if not found then
    insert into public.friendships (requester_id, addressee_id) values (v_user, v_target) returning * into f;
  elsif f.status = 'pending' and f.addressee_id = v_user then
    update public.friendships set status = 'accepted' where id = f.id returning * into f; -- saling mengundang
  end if;
  return f.status;
end $$;

create function public.respond_friend_request(p_friendship_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.friendships set status = 'accepted'
    where id = p_friendship_id and addressee_id = private.require_user() and status = 'pending';
  else
    delete from public.friendships
    where id = p_friendship_id and addressee_id = private.require_user() and status = 'pending';
  end if;
  if not found then raise exception 'Undangan tidak ditemukan'; end if;
end $$;

create function public.get_friendships()
returns table (friendship_id uuid, user_id uuid, username text, display_name text, avatar_url text,
               status public.friendship_status, incoming boolean)
language sql stable security definer set search_path = '' as $$
  select f.id, p.id, p.username, p.display_name, p.avatar_url, f.status, f.addressee_id = me.id
  from (select private.require_user() as id) me
  join public.friendships f on me.id in (f.requester_id, f.addressee_id)
  join public.profiles p on p.id = case when f.requester_id = me.id then f.addressee_id else f.requester_id end
  order by f.status, p.display_name
$$;

create function public.get_friend_feed(p_limit int default 20)
returns table (session_id uuid, user_id uuid, display_name text, avatar_url text, book_title text, pages int,
               minutes int, streak int, ended_at timestamptz, cheer_count int, cheered boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, p.id, p.display_name, p.avatar_url, b.title, s.end_page - s.start_page, floor(s.active_s / 60)::int,
    private.effective_streak(p.id), s.ended_at,
    (select count(*)::int from public.cheers c where c.session_id = s.id),
    exists (select 1 from public.cheers c where c.session_id = s.id and c.user_id = me.id)
  from (select private.require_user() as id) me
  cross join lateral private.friend_ids(me.id) as friend(id)
  join public.profiles p on p.id = friend.id
  join public.reading_sessions s on s.user_id = p.id and s.passed
  join public.user_books ub on ub.id = s.user_book_id
  join public.books b on b.id = ub.book_id
  order by s.ended_at desc limit least(greatest(p_limit, 1), 50)
$$;

create function public.toggle_cheer(p_session_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  if not exists (select 1 from public.reading_sessions s
                 where s.id = p_session_id and s.passed and private.are_friends(v_user, s.user_id)) then
    raise exception 'Sesi teman tidak ditemukan';
  end if;
  delete from public.cheers where session_id = p_session_id and user_id = v_user;
  if found then return false; end if;
  insert into public.cheers (session_id, user_id) values (p_session_id, v_user);
  return true;
end $$;

-- ---------- Tantangan ----------

create function public.create_challenge(p_title text, p_metric public.challenge_metric, p_target_value int,
                                        p_starts_on date, p_ends_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user(); v_id uuid;
begin
  insert into public.challenges (created_by, title, metric, target_value, starts_on, ends_on)
  values (v_user, trim(p_title), p_metric, p_target_value, p_starts_on, p_ends_on) returning id into v_id;
  insert into public.challenge_participants (challenge_id, user_id) values (v_id, v_user);
  return v_id;
end $$;

create function public.join_challenge(p_challenge_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_user();
begin
  if not exists (select 1 from public.challenges c where c.id = p_challenge_id
                 and c.ends_on >= private.local_today(v_user) and private.are_friends(v_user, c.created_by)) then
    raise exception 'Tantangan tidak ditemukan atau sudah berakhir';
  end if;
  insert into public.challenge_participants (challenge_id, user_id) values (p_challenge_id, v_user) on conflict do nothing;
end $$;

-- Satu baris per peserta. Tantangan teman yang belum diikuti tampil tanpa peserta.
create function public.get_challenges()
returns table (challenge_id uuid, title text, metric public.challenge_metric, target_value int, starts_on date, ends_on date,
               joined boolean, participant_id uuid, participant_name text, progress int, completed boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select private.require_user() as id),
  visible as (
    select c.*, exists (select 1 from public.challenge_participants x where x.challenge_id = c.id and x.user_id = me.id) as joined
    from public.challenges c cross join me
    where private.are_friends(me.id, c.created_by) or c.created_by = me.id
       or exists (select 1 from public.challenge_participants x where x.challenge_id = c.id and x.user_id = me.id)
  )
  select v.id, v.title, v.metric, v.target_value, v.starts_on, v.ends_on, v.joined,
    p.id, p.display_name, g.progress, g.progress >= v.target_value
  from visible v
  left join public.challenge_participants cp on cp.challenge_id = v.id and v.joined
  left join public.profiles p on p.id = cp.user_id
  left join lateral (select private.challenge_progress(v.id, p.id) as progress where p.id is not null) g on true
  order by v.ends_on, v.id, g.progress desc nulls last
$$;
