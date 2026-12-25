-- SIBOOK 6: prediksi selesai membaca

alter table public.app_settings
  add column predict_recent_sessions int not null default 5 check (predict_recent_sessions > 0),
  add column predict_min_sessions int not null default 2 check (predict_min_sessions > 0),
  add column predict_max_pages_per_min numeric not null default 3 check (predict_max_pages_per_min > 0), -- di atas ini dianggap salah input
  add column predict_habit_days int not null default 14 check (predict_habit_days > 0),
  -- Rentang umum untuk pengguna baru (halaman per menit)
  add column predict_slow_pages_per_min numeric not null default 0.6 check (predict_slow_pages_per_min > 0),
  add column predict_fast_pages_per_min numeric not null default 1.2,
  add check (predict_fast_pages_per_min >= predict_slow_pages_per_min),
  add check (predict_recent_sessions >= predict_min_sessions);

-- Total halaman dan menit dari sesi lolos terakhir, di buku ini atau di buku lain.
create function private.reading_pace(p_user uuid, p_user_book uuid, p_same_book boolean,
                                     out sessions int, out pages int, out minutes numeric)
language sql stable security definer set search_path = '' as $$
  select count(*)::int, coalesce(sum(r.pages), 0)::int, coalesce(sum(r.minutes), 0)
  from (
    select s.end_page - s.start_page as pages, s.active_s / 60 as minutes
    from public.reading_sessions s cross join public.app_settings c
    where s.user_id = p_user and s.passed and s.active_s > 0
      and (s.user_book_id = p_user_book) = p_same_book
      and s.end_page - s.start_page <= c.predict_max_pages_per_min * s.active_s / 60
    order by s.ended_at desc
    limit (select predict_recent_sessions from public.app_settings)
  ) r
$$;

-- Rata-rata menit membaca per hari, termasuk hari tanpa membaca. Kosong jika tidak ada sesi.
create function private.habit_minutes(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  with done as (
    select (s.ended_at at time zone p.timezone)::date as day, s.active_s / 60 as minutes
    from public.reading_sessions s join public.profiles p on p.id = s.user_id
    where s.user_id = p_user and s.status = 'completed'
  ),
  span as (
    select private.local_today(p_user) as today,
      least(c.predict_habit_days, private.local_today(p_user) - (select min(day) from done) + 1) as days
    from public.app_settings c
  )
  select greatest(1, round(sum(d.minutes) / span.days))::int
  from done d cross join span
  where d.day > span.today - span.days
  group by span.days
$$;

-- Prediksi untuk satu buku, atau semua buku di rak yang belum selesai.
-- Nilai _min dan _max sama, kecuali untuk source 'general'.
create function public.get_reading_predictions(p_user_book_id uuid default null)
returns table (
  user_book_id uuid,
  source text,               -- 'this_book', 'other_books', atau 'general'
  sessions_needed int,       -- sesi lagi sampai memakai kecepatan di buku ini
  remaining_pages int,
  pages_per_minute numeric,  -- kosong untuk 'general'
  minutes_min int, minutes_max int,
  target_minutes_per_day int, target_days_min int, target_days_max int,
  habit_minutes_per_day int, habit_days_min int, habit_days_max int
)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.id, p.daily_target_minutes as target, private.habit_minutes(p.id) as habit
    from public.profiles p where p.id = private.require_user()
  ),
  shelf as (
    select ub.id, coalesce(ub.total_pages, b.total_pages) - ub.current_page as remaining
    from public.user_books ub join public.books b on b.id = ub.book_id
    where ub.user_id = (select me.id from me) and ub.status <> 'completed'
      and (p_user_book_id is null or ub.id = p_user_book_id)
  ),
  pace as (
    select shelf.*, this.sessions as n, src.name, src.pages, src.minutes
    from shelf cross join me cross join public.app_settings c
    cross join lateral private.reading_pace(me.id, shelf.id, true) this
    cross join lateral private.reading_pace(me.id, shelf.id, false) other
    cross join lateral (
      select 'this_book' as name, this.pages, this.minutes
        where this.sessions >= c.predict_min_sessions and this.pages > 0
      union all
      select 'other_books', other.pages, other.minutes
        where other.sessions >= c.predict_min_sessions and other.pages > 0
          and not (this.sessions >= c.predict_min_sessions and this.pages > 0)
      union all
      select 'general', null, null
        where not (this.sessions >= c.predict_min_sessions and this.pages > 0)
          and not (other.sessions >= c.predict_min_sessions and other.pages > 0)
    ) src
    where shelf.remaining > 0
  ),
  total as (
    select pace.*,
      greatest(1, round(coalesce(remaining * minutes / pages, remaining / c.predict_fast_pages_per_min)))::int as lo,
      greatest(1, round(coalesce(remaining * minutes / pages, remaining / c.predict_slow_pages_per_min)))::int as hi,
      case when name = 'this_book' then 0 else greatest(1, c.predict_min_sessions - n) end as needed
    from pace cross join public.app_settings c
  )
  select t.id, t.name, t.needed, t.remaining, round(t.pages / t.minutes, 2), t.lo, t.hi,
    me.target, ceil(t.lo::numeric / me.target)::int, ceil(t.hi::numeric / me.target)::int,
    me.habit, ceil(t.lo::numeric / me.habit)::int, ceil(t.hi::numeric / me.habit)::int
  from total t cross join me
$$;

revoke execute on function private.reading_pace(uuid, uuid, boolean), private.habit_minutes(uuid) from public, anon, authenticated;
revoke execute on function public.get_reading_predictions(uuid) from public, anon;
grant execute on function public.get_reading_predictions(uuid) to authenticated;
