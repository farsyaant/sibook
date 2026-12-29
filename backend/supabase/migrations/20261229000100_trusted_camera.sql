-- SIBOOK 10: durasi kamera ditulis server kamera, bukan browser
-- Server kamera mengisi reading_s, uncertain_s, absent_s, dan gap_s dengan secret key selama sesi terbuka.
-- Browser tidak bisa mengubah kolom itu, jadi finish_session cukup membaca isinya.

drop function public.finish_session(uuid, int, numeric, numeric, numeric, numeric);

create function public.finish_session(p_session_id uuid, p_end_page int) returns public.reading_sessions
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
  if s.reading_s is null then
    raise exception 'Hasil kamera belum diterima. Coba lagi sebentar lagi.';
  end if;

  v := private.session_durations(s);
  select * into cfg from public.app_settings;
  v_active := least(v.active, cfg.max_session_minutes * 60);
  -- Peringatan tidak perlu dicek: sesi yang melewati batas sudah berstatus 'failed'.
  v_passed := v_active >= s.target_minutes * 60
    and s.reading_s >= s.target_minutes * 60 * cfg.min_reading_ratio;
  if v_passed then v_xp := private.xp_for_target(s.target_minutes); end if;

  update public.reading_sessions set
    status = 'completed', ended_at = now(), paused_at = null, end_page = p_end_page,
    elapsed_s = v.elapsed, paused_s = v.paused, active_s = v_active,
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

revoke execute on function public.finish_session(uuid, int) from public, anon;
grant execute on function public.finish_session(uuid, int) to authenticated;
