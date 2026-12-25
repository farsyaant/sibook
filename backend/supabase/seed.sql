-- Data contoh. Aman dijalankan ulang. Katalog buku ada di migration 000800.
-- Contoh item avatar. Ganti nama dan gambarnya sesuai desain tim.
insert into public.avatar_items (code, name, slot, required_xp) values
  ('skin_default', 'Skin Awal', 'skin', 0),
  ('hat_reader', 'Topi Pembaca', 'hat', 100),
  ('glasses_round', 'Kacamata Bulat', 'accessory', 300),
  ('bg_library', 'Latar Perpustakaan', 'background', 600)
on conflict do nothing;
