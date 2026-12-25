-- SIBOOK 3/5: pertemanan, semangat, tantangan

create type public.friendship_status as enum ('pending', 'accepted');
create type public.challenge_metric as enum ('minutes', 'pages', 'sessions');

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
-- A-B dan B-A dianggap pasangan yang sama.
create unique index friendships_pair_unique
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id);
create index friendships_requester_idx on public.friendships (requester_id);

create table public.cheers (
  session_id uuid not null references public.reading_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 100),
  metric public.challenge_metric not null,
  target_value int not null check (target_value > 0),
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create table public.challenge_participants (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);

create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships where status = 'accepted'
    and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a)))
$$;

create function private.friend_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select case when requester_id = p_user then addressee_id else requester_id end
  from public.friendships where status = 'accepted' and p_user in (requester_id, addressee_id)
$$;

-- Jumlah hari berturut-turut ketika kedua teman sama-sama memenuhi syarat streak.
create function private.shared_streak(a uuid, b uuid) returns int
language sql stable security definer set search_path = '' as $$
  with days as (
    select x.reading_date from public.reading_days x
    join public.reading_days y on y.reading_date = x.reading_date and y.user_id = b
    where x.user_id = a
  ), grouped as (
    select reading_date, reading_date - (row_number() over (order by reading_date))::int as grp from days
  ), last_run as (
    select count(*)::int as len, max(reading_date) as last_date from grouped
    group by grp order by last_date desc limit 1
  )
  select coalesce((select len from last_run where last_date >= private.local_today(a) - 1), 0)
$$;

create function private.challenge_progress(p_challenge uuid, p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(case c.metric
      when 'minutes' then floor(sum(s.active_s) / 60)
      when 'pages' then sum(s.end_page - s.start_page)
      when 'sessions' then count(s.id) end, 0)::int
  from public.challenges c
  join public.profiles p on p.id = p_user
  left join public.reading_sessions s on s.user_id = p_user and s.passed
    and (s.ended_at at time zone p.timezone)::date between c.starts_on and c.ends_on
  where c.id = p_challenge group by c.metric
$$;
