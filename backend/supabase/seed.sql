-- Data contoh. Aman dijalankan ulang.
insert into public.books (title, author, isbn, total_pages, category) values
  ('Atomic Habits', 'James Clear', '9780735211292', 320, 'Self-Improvement'),
  ('Laut Bercerita', 'Leila S. Chudori', '9786024246945', 380, 'Fiksi Sejarah'),
  ('Deep Work', 'Cal Newport', '9781455586691', 296, 'Productivity'),
  ('Filosofi Teras', 'Henry Manampiring', '9786024125189', 256, 'Philosophy')
on conflict do nothing;

-- Contoh item avatar. Ganti nama dan gambarnya sesuai desain tim.
insert into public.avatar_items (code, name, slot, required_xp) values
  ('skin_default', 'Skin Awal', 'skin', 0),
  ('hat_reader', 'Topi Pembaca', 'hat', 100),
  ('glasses_round', 'Kacamata Bulat', 'accessory', 300),
  ('bg_library', 'Latar Perpustakaan', 'background', 600)
on conflict do nothing;
