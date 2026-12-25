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

## Menjalankan

Dari folder `backend`:

```bash
python -m uvicorn api.main:app
```

- Halaman tes: http://localhost:8000/test
- Tes otomatis (tanpa file model): `python -m unittest discover -s api/tests -t .`

## Kontrak untuk frontend

Alamat: `ws://localhost:8000/ws/cv/{session_id}`, dengan `session_id` dari `start_session` di Supabase.

| Dari browser | Kapan |
|---|---|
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

1. `start_session` di Supabase, buka WebSocket, tunggu `ready`, lalu kirim `start`.
2. Saat `warning` datang, panggil `record_warning`. Jika statusnya `failed`, kirim `finish` dan tampilkan hasil gagal.
3. Saat pengguna melanjutkan, panggil `resume_session`, lalu kirim `resume`. Untuk jeda, `pause_session` dan `pause`.
4. Sebelum mengakhiri, panggil `get_session_progress` dengan `reading_s` terakhir.
5. Kirim `finish`, tunggu `summary`, lalu teruskan angkanya ke `finish_session`.
6. Jika koneksi terputus, panggil `pause_session` dan sambungkan lagi dengan `session_id` yang sama. Durasi disimpan 10 menit.

Contoh lengkap pengiriman gambar ada di `static/test.html`.

## Batasan

- Dirancang untuk berjalan di laptop yang sama dengan browser. API belum memeriksa login, jadi jangan dibuka ke internet sebelum itu ditambahkan.
- Batas peringatan di `config.py` harus sama dengan tabel `app_settings` di Supabase.
