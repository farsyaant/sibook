# API kamera SIBOOK

Menerima gambar dari browser, menjalankan `cv_engine`, lalu mengirim status membaca, durasi, dan peringatan.
Gambar diproses di memori dan tidak disimpan.

## Memasang

Memakai `.venv` yang sama dengan `cv_engine`. Dari folder `backend`:

```bash
source cv_engine/.venv/bin/activate
python -m pip install --no-compile -r cv_engine/requirements.txt
python -m pip install -r api/requirements.txt
```

`--no-compile` diperlukan karena MediaPipe membawa satu file tes yang gagal dikompilasi di Python 3.9.

Tiga file model harus ada di `cv_engine` dan tidak disimpan di Git:

- `models/pretrained/face_landmarker.task`
- `models/pretrained/yolo11n.pt`
- `outputs/stage10_pilot_v1/selected_model.joblib`

Salin `api/.env.example` menjadi `api/.env`, lalu isi. `SUPABASE_SECRET_KEY` bisa membuka seluruh database, jadi hanya disimpan di server kamera.

## Menjalankan

Dari folder `backend`:

```bash
python -m uvicorn api.main:app --env-file api/.env
```

- Cek server: http://localhost:8000/health
- Tes otomatis (tanpa file model): `python -m unittest discover -s api/tests -t .`

## Memasang di server online

Butuh server Linux dengan Docker, memori minimal 2 GB (lebih aman 4 GB), port 80 dan 443 terbuka, dan satu domain yang mengarah ke server itu.

1. Di server: `git clone` repo ini, lalu buat `backend/api/.env`. Isi juga `SIBOOK_ALLOWED_ORIGINS` dan `SIBOOK_DOMAIN`.
2. Dari laptop, kirim tiga file model ke folder yang sama di server dengan `scp`.
3. Di server, dari folder `backend`: `docker compose --env-file api/.env up -d --build`
4. Buka `https://domain-server/health`. Hasilnya harus `{"status":"ok"}`. Jika tidak, lihat `docker compose --env-file api/.env logs camera`.
5. Di Vercel, isi `NEXT_PUBLIC_CV_API_URL` dengan `wss://domain-server`, lalu deploy ulang.

Untuk mengganti model, timpa filenya di server, lalu `docker compose --env-file api/.env restart camera`.

## Kontrak untuk frontend

Alamat: `ws://localhost:8000/ws/cv/{session_id}`, dengan `session_id` dari `start_session` di Supabase.

| Dari browser | Kapan |
|---|---|
| `{"type":"auth","token":"..."}` | Pesan pertama, berisi access token Supabase milik pengguna |
| `{"type":"start"}` | Setelah menerima `ready` |
| JPEG biner, lebar 640 px, tidak dicerminkan | Setiap 100 ms |
| `{"type":"pause"}` dan `{"type":"resume"}` | Pengguna menjeda atau melanjutkan |
| `{"type":"finish"}` | Pengguna mengakhiri sesi |

| Dari server | Isi |
|---|---|
| `ready` | Model siap. Sesi masih dijeda sampai `start` dikirim. |
| `status` | `state`, `reason`, `paused`, `reading_s`, `uncertain_s`, `absent_s`, `gap_s`, `not_reading_for_s`, `absent_for_s` |
| `warning` | Isi `status` ditambah `cause`: `not_reading` atau `absent`. Sesi otomatis dijeda. |
| `summary` | `reading_s`, `uncertain_s`, `absent_s`, `gap_s` |
| `error` | `message` |

Urutan bersama Supabase:

1. `start_session` di Supabase, buka WebSocket, kirim `auth`, tunggu `ready`, lalu kirim `start`.
2. Saat `warning` datang, panggil `record_warning`. Jika statusnya `failed`, kirim `finish` dan tampilkan hasil gagal.
3. Saat pengguna melanjutkan, panggil `resume_session`, lalu kirim `resume`. Untuk jeda, `pause_session` dan `pause`.
4. Sebelum mengakhiri, panggil `get_session_progress` dengan `reading_s` terakhir.
5. Kirim `finish`, tunggu `summary`, lalu panggil `finish_session`.
6. Jika koneksi terputus, panggil `pause_session` dan sambungkan lagi dengan `session_id` yang sama.

## Keamanan

- Server hanya menerima sesi yang masih terbuka dan milik pemegang token. Selain itu, koneksi ditutup dengan kode 4401.
- Durasi ditulis server ke tabel `reading_sessions` setiap 10 detik, saat koneksi putus, dan sebelum `summary` dikirim. Browser tidak bisa mengubahnya, dan `finish_session` membaca angka itu.
- Batas peringatan di `config.py` harus sama dengan tabel `app_settings` di Supabase.
