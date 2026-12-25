-- Jalankan sekali di SQL Editor Supabase.
-- Menutup liga setiap Senin 00.05 WIB (Minggu 17.05 UTC).
create extension if not exists pg_cron;
select cron.schedule('sibook-close-leagues', '5 17 * * 0', 'select private.close_finished_leagues()');
