-- SIBOOK 7: kategori, rating, dan rekomendasi buku

create table public.book_categories (
  name text primary key,
  sort_order int not null unique
);
insert into public.book_categories (name, sort_order) values
  ('Novel & Fiksi', 1), ('Fiksi Sejarah', 2), ('Fantasi & Fiksi Ilmiah', 3), ('Misteri & Thriller', 4),
  ('Romansa', 5), ('Pengembangan Diri', 6), ('Bisnis & Produktivitas', 7), ('Filsafat & Psikologi', 8),
  ('Sejarah & Biografi', 9), ('Sains & Teknologi', 10), ('Agama & Spiritualitas', 11), ('Lainnya', 12);

alter table public.books add column is_curated boolean not null default false; -- dipilih tim SIBOOK
update public.books set category = case category
  when 'Self-Improvement' then 'Pengembangan Diri'
  when 'Productivity' then 'Bisnis & Produktivitas'
  when 'Philosophy' then 'Filsafat & Psikologi'
  when 'Fiksi Sejarah' then 'Fiksi Sejarah'
  else 'Lainnya' end;
alter table public.books
  alter column category set default 'Lainnya',
  alter column category set not null,
  add constraint books_category_fkey foreign key (category) references public.book_categories (name) on update cascade;
create index books_category_idx on public.books (category);

alter table public.user_books add column rating int check (rating between 1 and 5);
alter table public.profiles add column favorite_categories text[] not null default '{}';

create function private.check_rating() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.rating is not null and new.status <> 'completed'
     and (tg_op = 'INSERT' or new.rating is distinct from old.rating) then
    raise exception 'Rating hanya untuk buku yang sudah selesai';
  end if;
  return new;
end $$;
create trigger user_books_check_rating before insert or update on public.user_books
  for each row execute function private.check_rating();

create function private.check_favorite_categories() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(new.favorite_categories) > 3 then
    raise exception 'Maksimal 3 kategori favorit';
  end if;
  if (select count(distinct c.name) from public.book_categories c
      where c.name = any (new.favorite_categories) and c.name <> 'Lainnya') <> cardinality(new.favorite_categories) then
    raise exception 'Kategori favorit tidak dikenal atau berulang';
  end if;
  return new;
end $$;
create trigger profiles_check_favorites before insert or update of favorite_categories on public.profiles
  for each row execute function private.check_favorite_categories();

-- Rekomendasi buku yang belum ada di rak pengguna, beserta alasannya.
create function public.get_book_recommendations(p_limit int default 3)
returns table (book_id uuid, title text, author text, cover_url text, total_pages int, category text, score int, reason text)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.id, p.favorite_categories, least(greatest(coalesce(p_limit, 3), 1), 12) as n
    from public.profiles p where p.id = private.require_user()
  ),
  shelf as (
    select b.title, lower(trim(b.author)) as author, b.category, ub.status, ub.rating, ub.created_at,
      coalesce(ub.total_pages, b.total_pages) as pages,
      case
        when ub.rating >= 4 then 5
        when ub.rating <= 2 then -3
        when ub.status = 'completed' then 3
        when ub.status = 'ongoing' then 2
        else 1
      end as points
    from public.user_books ub join public.books b on b.id = ub.book_id
    where ub.user_id = (select me.id from me)
  ),
  interest as (
    select x.category, sum(x.points)::int as points
    from (
      select shelf.category, shelf.points from shelf
      union all
      select unnest(me.favorite_categories), 3 from me
    ) x where x.category <> 'Lainnya' group by x.category
  ),
  comfortable as (
    select coalesce(avg(pages) filter (where status = 'completed') * 1.5, 300) as pages from shelf
  ),
  scored as (
    select b.*, same_author.title as author_of, coalesce(i.points, 0)
        + case when same_author.title is null then 0 else 3 end
        + case when b.total_pages <= comfortable.pages then 1 else 0 end as total,
      md5(current_date::text || me.id::text || b.id::text) as shuffle -- urutan skor seri berganti tiap hari
    from public.books b cross join me cross join comfortable
    left join interest i on i.category = b.category
    left join lateral (
      select s.title from shelf s
      where s.author = lower(trim(b.author)) and s.status <> 'want_to_read' and coalesce(s.rating, 3) >= 3
      order by s.points desc, s.created_at desc limit 1
    ) same_author on true
    where coalesce(i.points, 0) >= 0 -- kategori yang tidak disukai dilewati
      and not exists (select 1 from public.user_books ub where ub.user_id = me.id and ub.book_id = b.id)
      -- Buku tambahan pengguna baru muncul setelah ada di rak 3 pengguna.
      and (b.is_curated or (select count(*) from public.user_books ub where ub.book_id = b.id) >= 3)
  ),
  ranked as (
    select scored.*, row_number() over (partition by scored.category order by scored.total desc, scored.shuffle) as category_rank
    from scored
  )
  select r.id, r.title, r.author, r.cover_url, r.total_pages, r.category, r.total,
    case
      when r.author_of is not null then 'Dari penulis ' || r.author_of
      when liked.points >= 5 then 'Karena kamu menyukai ' || liked.title
      when liked.points = 3 then 'Karena kamu selesai membaca ' || liked.title
      when liked.points = 2 then 'Karena kamu sedang membaca ' || liked.title
      when r.category = any (me.favorite_categories) then 'Kategori favoritmu: ' || r.category
      when liked.points = 1 then 'Mirip dengan ' || liked.title || ' di daftar bacaanmu'
      when not exists (select 1 from interest) then 'Cocok untuk mulai membaca'
      else 'Coba kategori lain: ' || r.category
    end
  from ranked r cross join me
  left join lateral (
    select s.title, s.points from shelf s
    where s.category = r.category and s.category <> 'Lainnya' and s.points > 0
    order by s.points desc, s.created_at desc limit 1
  ) liked on true
  where r.category_rank <= ceil(me.n * 2 / 3.0) -- untuk 3 buku: maksimal 2 per kategori
  order by r.total desc, r.shuffle
  limit (select me.n from me)
$$;

-- Hak akses
alter table public.book_categories enable row level security;
revoke all on public.book_categories from anon, authenticated;
grant all on public.book_categories to service_role;
create policy "baca kategori" on public.book_categories for select to authenticated using (true);
grant select on public.book_categories to authenticated;
grant insert (rating), update (rating) on public.user_books to authenticated;
grant update (favorite_categories) on public.profiles to authenticated;
revoke execute on function private.check_rating(), private.check_favorite_categories() from public, anon, authenticated;
revoke execute on function public.get_book_recommendations(int) from public, anon;
grant execute on function public.get_book_recommendations(int) to authenticated;
