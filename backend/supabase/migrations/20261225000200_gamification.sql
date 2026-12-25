-- SIBOOK 2/5: XP, streak, badge, avatar, liga

create type public.badge_category as enum ('streak', 'session', 'book', 'reflection', 'xp');
create type public.badge_rule as enum
  ('sessions_completed', 'swift_session', 'streak_days', 'books_completed', 'reflections_written', 'total_xp');
create type public.avatar_slot as enum ('skin', 'hat', 'accessory', 'background');

-- Riwayat XP. profiles.total_xp adalah jumlah dari tabel ini.
create table public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount int not null check (amount > 0),
  source text not null check (source in ('session', 'badge')),
  ref_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, source, ref_id) -- satu sumber hanya dihitung sekali
);
create index xp_events_user_time_idx on public.xp_events (user_id, created_at);

-- Satu baris untuk setiap hari yang memenuhi syarat streak.
create table public.reading_days (
  user_id uuid not null references public.profiles (id) on delete cascade,
  reading_date date not null,
  primary key (user_id, reading_date)
);

create table public.badges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null,
  category public.badge_category not null,
  rule public.badge_rule not null,
  threshold int not null check (threshold > 0),
  xp_reward int not null default 0 check (xp_reward >= 0)
);
create table public.user_badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge_id uuid not null references public.badges (id),
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);
insert into public.badges (code, name, description, category, rule, threshold, xp_reward) values
  ('first_session', 'First Page Turned', 'Menyelesaikan sesi membaca pertama di SIBOOK.', 'session', 'sessions_completed', 1, 50),
  ('streak_5', '5-Day Habit', 'Membaca konsisten selama 5 hari berturut-turut.', 'streak', 'streak_days', 5, 100),
  ('swift_reader', 'Swift Reader', 'Membaca minimal 14 halaman dalam satu sesi dengan kecepatan minimal 0,7 halaman per menit.', 'session', 'swift_session', 14, 75),
  ('first_book_done', 'Book Finisher', 'Menyelesaikan buku pertama hingga status Completed.', 'book', 'books_completed', 1, 200),
  ('streak_7', 'Weekly Reader', 'Membaca konsisten selama 7 hari berturut-turut.', 'streak', 'streak_days', 7, 250),
  ('streak_30', 'Monthly Devotion', 'Membaca konsisten selama 30 hari berturut-turut.', 'streak', 'streak_days', 30, 1000);

create table public.avatar_items (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  slot public.avatar_slot not null,
  required_xp int not null default 0 check (required_xp >= 0),
  image_url text
);
create table public.user_avatar_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid not null references public.avatar_items (id),
  equipped boolean not null default false,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- Kuota untuk grup penuh (10 orang). Grup lebih kecil dihitung proporsional.
create table public.league_rules (
  tier public.league_tier primary key,
  promote_count int not null check (promote_count >= 0),
  demote_count int not null check (demote_count >= 0)
);
insert into public.league_rules values
  ('bronze', 7, 0), ('silver', 5, 2), ('gold', 3, 2), ('platinum', 2, 2), ('diamond', 0, 2);

create table public.league_groups (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  tier public.league_tier not null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index league_groups_week_idx on public.league_groups (week_start, tier);

create table public.league_members (
  group_id uuid not null references public.league_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  week_start date not null,
  joined_at timestamptz not null default now(),
  -- Diisi saat minggu ditutup
  final_xp int,
  final_rank int,
  new_tier public.league_tier,
  primary key (user_id, week_start) -- satu grup per pengguna per minggu
);
create index league_members_group_idx on public.league_members (group_id);

-- ---------- Function internal ----------

-- Minggu liga dimulai Senin 00.00 WIB.
create function private.week_start(p_at timestamptz default now()) returns date
language sql stable set search_path = '' as $$
  select date_trunc('week', p_at at time zone 'Asia/Jakarta')::date
$$;

-- XP liga hanya dari sesi. XP badge hanya menambah total XP dan membuka avatar.
create function private.weekly_xp(p_user uuid, p_week date default private.week_start()) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::int from public.xp_events
  where user_id = p_user and source = 'session'
    and created_at >= (p_week::timestamp at time zone 'Asia/Jakarta')
    and created_at < ((p_week + 7)::timestamp at time zone 'Asia/Jakarta')
$$;

-- Sama dengan mode di frontend: 15 menit = 15 XP, 25 = 30 XP, 45 = 60 XP.
create function private.xp_for_target(p_minutes int) returns int
language sql immutable set search_path = '' as $$
  select case when p_minutes >= 45 then 60 when p_minutes >= 25 then 30
              when p_minutes >= 15 then 15 else 0 end
$$;

create function private.local_today(p_user uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone timezone)::date from public.profiles where id = p_user
$$;

-- Streak tersimpan bisa kedaluwarsa jika pengguna bolos, jadi dicek saat dibaca.
create function private.effective_streak(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case when last_read_date >= private.local_today(id) - 1 then current_streak else 0 end
  from public.profiles where id = p_user
$$;

-- Grup di bawah 5 orang: hanya peringkat 1 yang naik dan tidak ada yang turun.
create function private.league_zone(p_tier public.league_tier, p_size int, p_rank int) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_size < 5 then case when p_rank = 1 and promote_count > 0 then 'promote' else 'stay' end
    when p_rank <= round(promote_count * least(p_size, 10) / 10.0) then 'promote'
    when p_rank > p_size - round(demote_count * least(p_size, 10) / 10.0) then 'demote'
    else 'stay' end
  from public.league_rules where tier = p_tier
$$;

-- Peringkat satu grup. Jika XP sama, yang lebih dulu masuk grup berada di atas.
create function private.league_standings(p_group uuid)
returns table (user_id uuid, xp int, rnk int, zone text)
language sql stable security definer set search_path = '' as $$
  with scored as (
    select m.user_id, m.joined_at, g.tier, private.weekly_xp(m.user_id, g.week_start) as xp
    from public.league_members m join public.league_groups g on g.id = m.group_id where g.id = p_group
  ), ranked as (
    select s.*, (row_number() over (order by s.xp desc, s.joined_at, s.user_id))::int as rnk,
      (count(*) over ())::int as size from scored s
  )
  select r.user_id, r.xp, r.rnk, private.league_zone(r.tier, r.size, r.rnk) from ranked r
$$;

-- Menutup semua minggu yang sudah lewat. Aman dipanggil berulang.
create function private.close_finished_leagues() returns int
language plpgsql security definer set search_path = '' as $$
declare g public.league_groups; v_tiers public.league_tier[] := enum_range(null::public.league_tier); v_count int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('sibook_league'));
  for g in select * from public.league_groups
           where closed_at is null and week_start < private.week_start() order by week_start
  loop
    update public.league_members m set final_xp = s.xp, final_rank = s.rnk,
      new_tier = v_tiers[array_position(v_tiers, g.tier)
                         + case s.zone when 'promote' then 1 when 'demote' then -1 else 0 end]
    from private.league_standings(g.id) s where m.group_id = g.id and m.user_id = s.user_id;
    update public.profiles p set league_tier = m.new_tier
    from public.league_members m where m.group_id = g.id and p.id = m.user_id;
    update public.league_groups set closed_at = now() where id = g.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Masuk grup saat pertama kali mendapat XP sesi minggu ini.
create function private.join_league(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_week date := private.week_start(); v_tier public.league_tier; v_group uuid;
begin
  if exists (select 1 from public.league_members where user_id = p_user and week_start = v_week) then return; end if;
  perform private.close_finished_leagues(); -- juga mengunci, supaya grup tidak kelebihan anggota
  select league_tier into v_tier from public.profiles where id = p_user;
  select g.id into v_group from public.league_groups g
  where g.week_start = v_week and g.tier = v_tier
    and (select count(*) from public.league_members m where m.group_id = g.id)
        < (select league_group_size from public.app_settings)
  order by g.created_at limit 1;
  if v_group is null then
    insert into public.league_groups (week_start, tier) values (v_week, v_tier) returning id into v_group;
  end if;
  insert into public.league_members (group_id, user_id, week_start)
  values (v_group, p_user, v_week) on conflict do nothing;
end $$;

create function private.award_xp(p_user uuid, p_amount int, p_source text, p_ref uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_amount <= 0 then return; end if;
  insert into public.xp_events (user_id, amount, source, ref_id)
  values (p_user, p_amount, p_source, p_ref)
  on conflict (user_id, source, ref_id) do nothing;
  if not found then return; end if;
  update public.profiles set total_xp = total_xp + p_amount where id = p_user;
  insert into public.user_avatar_items (user_id, item_id)
  select p_user, i.id from public.avatar_items i
  join public.profiles p on p.id = p_user and p.total_xp >= i.required_xp
  on conflict do nothing;
  if p_source = 'session' then perform private.join_league(p_user); end if;
end $$;

create function private.evaluate_badges(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_badge record; v_value int; v_new boolean := true;
begin
  -- Diulang karena XP dari badge bisa membuka badge berbasis XP.
  while v_new loop
    v_new := false;
    for v_badge in
      select b.* from public.badges b
      where not exists (select 1 from public.user_badges ub where ub.user_id = p_user and ub.badge_id = b.id)
    loop
      v_value := case v_badge.rule
        when 'sessions_completed' then
          (select count(*) from public.reading_sessions where user_id = p_user and passed)
        when 'swift_session' then
          (select coalesce(max(end_page - start_page), 0) from public.reading_sessions
           where user_id = p_user and passed and (end_page - start_page) / (active_s / 60) >= 0.7)
        when 'streak_days' then (select longest_streak from public.profiles where id = p_user)
        -- Buku harus pernah dibaca lewat sesi, bukan hanya ditandai selesai.
        when 'books_completed' then
          (select count(*) from public.user_books ub where ub.user_id = p_user and ub.status = 'completed'
             and exists (select 1 from public.reading_sessions s where s.user_book_id = ub.id and s.passed))
        when 'reflections_written' then
          (select count(*) from public.reflections where user_id = p_user and session_id is not null)
        when 'total_xp' then (select total_xp from public.profiles where id = p_user)
      end;
      if v_value >= v_badge.threshold then
        insert into public.user_badges (user_id, badge_id) values (p_user, v_badge.id) on conflict do nothing;
        perform private.award_xp(p_user, v_badge.xp_reward, 'badge', v_badge.id);
        v_new := true;
      end if;
    end loop;
  end loop;
end $$;

create function private.recalculate_streak(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  with grouped as (
    select reading_date, reading_date - (row_number() over (order by reading_date))::int as grp
    from public.reading_days where user_id = p_user
  ), runs as (
    select count(*)::int as len, max(reading_date) as last_date from grouped group by grp
  )
  update public.profiles set
    current_streak = coalesce((select len from runs order by last_date desc limit 1), 0),
    longest_streak = greatest(longest_streak, coalesce((select max(len) from runs), 0)),
    last_read_date = (select max(last_date) from runs)
  where id = p_user
$$;

-- Syarat streak: sesi lolos verifikasi
-- + refleksi cukup panjang + ditulis tepat waktu.
create function private.on_reflection_saved() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.reading_sessions; cfg public.app_settings; v_words int;
begin
  if new.session_id is null then return new; end if;
  select * into cfg from public.app_settings;
  select * into s from public.reading_sessions where id = new.session_id;
  v_words := cardinality(regexp_split_to_array(trim(new.content), '\s+'));
  if s.status = 'completed' and s.passed
     and v_words >= cfg.reflection_min_words
     and now() <= s.ended_at + make_interval(hours => cfg.reflection_window_hours) then
    insert into public.reading_days (user_id, reading_date)
    select new.user_id, (s.ended_at at time zone p.timezone)::date
    from public.profiles p where p.id = new.user_id
    on conflict do nothing;
    if found then perform private.recalculate_streak(new.user_id); end if;
  end if;
  perform private.evaluate_badges(new.user_id);
  return new;
end $$;
create trigger reflections_award after insert or update of content on public.reflections
  for each row execute function private.on_reflection_saved();
