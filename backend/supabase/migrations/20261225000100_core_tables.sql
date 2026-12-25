-- SIBOOK 1/5: tabel inti (profil, buku, rak, sesi, refleksi)

create schema if not exists private;
revoke all on schema private from public;

create type public.book_status as enum ('want_to_read', 'ongoing', 'completed');
create type public.session_status as enum ('active', 'paused', 'completed', 'failed', 'cancelled');
create type public.reflection_mood as enum ('inspired', 'focused', 'curious', 'reflective', 'challenged');
create type public.league_tier as enum ('bronze', 'silver', 'gold', 'platinum', 'diamond');

-- Aturan aplikasi. Selalu tepat satu baris, bisa diubah tanpa mengubah kode.
create table public.app_settings (
  id boolean primary key default true check (id),
  min_reading_ratio numeric not null default 0.60 check (min_reading_ratio between 0 and 1), -- dari target
  max_warnings int not null default 3 check (max_warnings >= 0), -- peringatan berikutnya membuat sesi gagal
  warn_uncertain_s int not null default 60 check (warn_uncertain_s > 0), -- terlihat tetapi tidak membaca
  warn_absent_s int not null default 30 check (warn_absent_s > 0), -- tidak ada di depan kamera
  reflection_min_words int not null default 10 check (reflection_min_words >= 0),
  reflection_window_hours int not null default 24 check (reflection_window_hours > 0),
  max_session_minutes int not null default 240 check (max_session_minutes > 0),
  league_group_size int not null default 10 check (league_group_size >= 5)
);
insert into public.app_settings default values;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  avatar_url text,
  daily_target_minutes int not null default 30 check (daily_target_minutes between 5 and 600),
  timezone text not null default 'Asia/Jakarta',
  -- Kolom di bawah hanya diubah oleh function di database.
  total_xp int not null default 0 check (total_xp >= 0),
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_read_date date,
  league_tier public.league_tier not null default 'bronze',
  created_at timestamptz not null default now()
);

create table public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 300),
  author text not null check (char_length(trim(author)) between 1 and 200),
  isbn text unique check (isbn ~ '^([0-9]{9}[0-9X]|[0-9]{13})$'),
  cover_url text,
  total_pages int not null check (total_pages between 1 and 10000),
  category text,
  description text check (char_length(description) <= 5000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
-- Mencegah buku tanpa ISBN tercatat dua kali.
create unique index books_no_isbn_unique
  on public.books (lower(trim(title)), lower(trim(author)), total_pages) where isbn is null;

create table public.user_books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  book_id uuid not null references public.books (id),
  status public.book_status not null default 'want_to_read',
  current_page int not null default 0 check (current_page >= 0),
  total_pages int check (total_pages between 1 and 10000), -- opsional, untuk edisi berbeda
  target_minutes int check (target_minutes between 15 and 240),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, book_id),
  unique (id, user_id)
);
create index user_books_book_idx on public.user_books (book_id);

create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  user_book_id uuid not null,
  status public.session_status not null default 'active',
  target_minutes int not null check (target_minutes between 15 and 240),
  target_pages int check (target_pages > 0),
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  ended_at timestamptz,
  start_page int not null check (start_page >= 0),
  end_page int,
  -- Dihitung server
  elapsed_s numeric not null default 0,
  active_s numeric not null default 0,
  paused_s numeric not null default 0,
  -- Dari modul kamera
  reading_s numeric check (reading_s >= 0),
  uncertain_s numeric check (uncertain_s >= 0),
  absent_s numeric check (absent_s >= 0),
  gap_s numeric check (gap_s >= 0),
  warning_count int not null default 0 check (warning_count >= 0),
  passed boolean not null default false, -- lolos verifikasi: waktu, READING, dan peringatan
  xp_earned int not null default 0,
  foreign key (user_book_id, user_id) references public.user_books (id, user_id) on delete cascade,
  unique (id, user_book_id, user_id),
  check (end_page is null or end_page >= start_page)
);
create unique index one_open_session_per_user
  on public.reading_sessions (user_id) where status in ('active', 'paused');
create index reading_sessions_user_ended_idx on public.reading_sessions (user_id, ended_at desc);
create index reading_sessions_user_book_idx on public.reading_sessions (user_book_id, user_id);

create table public.reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  user_book_id uuid not null,
  session_id uuid unique, -- kosong = catatan bebas
  title text check (char_length(title) <= 200),
  content text not null check (char_length(trim(content)) between 1 and 10000),
  mood public.reflection_mood,
  page_reference int check (page_reference >= 0),
  created_at timestamptz not null default now(),
  foreign key (user_book_id, user_id) references public.user_books (id, user_id) on delete cascade,
  foreign key (session_id, user_book_id, user_id)
    references public.reading_sessions (id, user_book_id, user_id) on delete cascade
);
create index reflections_user_idx on public.reflections (user_id, created_at desc);
create index reflections_user_book_idx on public.reflections (user_book_id, user_id);

-- Profil dibuat otomatis saat pengguna mendaftar.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    'pembaca_' || left(replace(new.id::text, '-', ''), 12),
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
                  nullif(split_part(new.email, '@', 1), ''), 'Pembaca'), 60)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.check_timezone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Zona waktu tidak dikenal: %', new.timezone;
  end if;
  return new;
end $$;
create trigger profiles_check_timezone before insert or update of timezone on public.profiles
  for each row execute function private.check_timezone();

-- Menjaga halaman, status, dan tanggal di rak tetap konsisten.
create function private.sync_user_book() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_total int;
begin
  select coalesce(new.total_pages, b.total_pages) into v_total
  from public.books b where b.id = new.book_id;
  if new.status = 'completed' then
    new.current_page := v_total;
    new.finished_at := coalesce(new.finished_at, now());
  else
    new.finished_at := null;
  end if;
  if new.current_page > v_total then
    raise exception 'Halaman % melebihi jumlah halaman buku (%)', new.current_page, v_total;
  end if;
  if new.status <> 'want_to_read' then
    new.started_at := coalesce(new.started_at, now());
  end if;
  return new;
end $$;
create trigger user_books_sync before insert or update on public.user_books
  for each row execute function private.sync_user_book();
