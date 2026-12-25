-- SIBOOK 5/5: RLS dan hak akses

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Data referensi: semua pengguna yang login boleh membaca.
create policy "baca pengaturan" on public.app_settings for select to authenticated using (true);
create policy "baca katalog" on public.books for select to authenticated using (true);
create policy "baca badge" on public.badges for select to authenticated using (true);
create policy "baca aturan liga" on public.league_rules for select to authenticated using (true);
create policy "baca item avatar" on public.avatar_items for select to authenticated using (true);
grant select on public.app_settings, public.books, public.badges, public.avatar_items, public.league_rules to authenticated;

-- Katalog: boleh menambah, tidak boleh mengubah atau menghapus.
create policy "tambah buku" on public.books for insert to authenticated with check (created_by = (select auth.uid()));
grant insert (title, author, isbn, cover_url, total_pages, category, description) on public.books to authenticated;

-- Profil: hanya kolom pengaturan yang boleh diubah, bukan XP atau streak.
create policy "baca profil sendiri" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "ubah profil sendiri" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url, daily_target_minutes, timezone) on public.profiles to authenticated;

create policy "rak sendiri" on public.user_books for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on public.user_books to authenticated;
grant insert (book_id, status, current_page, total_pages, target_minutes) on public.user_books to authenticated;
grant update (status, current_page, total_pages, target_minutes) on public.user_books to authenticated;

create policy "refleksi sendiri" on public.reflections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on public.reflections to authenticated;
grant insert (user_book_id, session_id, title, content, mood, page_reference) on public.reflections to authenticated;
grant update (title, content, mood, page_reference) on public.reflections to authenticated;

-- Hanya baca. Perubahan dilakukan lewat function.
create policy "sesi sendiri" on public.reading_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy "xp sendiri" on public.xp_events for select to authenticated using (user_id = (select auth.uid()));
create policy "hari baca sendiri" on public.reading_days for select to authenticated using (user_id = (select auth.uid()));
create policy "badge sendiri" on public.user_badges for select to authenticated using (user_id = (select auth.uid()));
create policy "avatar sendiri" on public.user_avatar_items for select to authenticated using (user_id = (select auth.uid()));
create policy "hasil liga sendiri" on public.league_members for select to authenticated using (user_id = (select auth.uid()));
grant select on public.reading_sessions, public.xp_events, public.reading_days, public.user_badges,
  public.user_avatar_items, public.league_members to authenticated;

-- Hapus teman atau batalkan undangan.
create policy "lihat pertemanan" on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
create policy "hapus pertemanan" on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
grant select, delete on public.friendships to authenticated;

-- Function: tutup semua, lalu buka hanya untuk pengguna yang login.
revoke execute on all functions in schema private from public, anon, authenticated;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in (
             'start_session', 'pause_session', 'resume_session', 'cancel_session', 'record_warning', 'get_session_progress', 'finish_session',
             'get_my_stats', 'equip_avatar_item', 'get_league_leaderboard', 'get_friend_leaderboard',
             'send_friend_request', 'respond_friend_request', 'get_friendships', 'get_friend_feed', 'toggle_cheer',
             'create_challenge', 'join_challenge', 'get_challenges')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
