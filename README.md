<div align="center">

# 📚 SIBOOK

**A Digital Reading Habit Builder**

*We make reading a habit you can commit to, prove, and enjoy.*

🔗 **[sibook-seven.vercel.app](https://sibook-seven.vercel.app)**

<p align="center">
  <a href="#gambaran-umum">Gambaran Umum</a> •
  <a href="#fitur-utama">Fitur Utama</a> •
  <a href="#arsitektur-sistem">Arsitektur</a> •
  <a href="#teknologi">Teknologi</a> •
  <a href="#api-endpoints">API</a> •
  <a href="#cara-menjalankan">Instalasi</a> •
  <a href="#struktur-direktori">Struktur Folder</a> •
  <a href="#tampilan-aplikasi">Galeri</a>
</p>

</div>

---

## 🏛️ Identitas Proyek

**Proyek Capstone (FZH) 2026 - Kelompok 1**  
Universitas Gadjah Mada

| Nama Anggota | NIM |
| :--- | :--- |
| Farsya Nabila Tori | 24/543855/PA/23113 |
| Kesya Izumi | 24/533729/PA/22612 |
| Keyne Elvaretta Zulfa Arafah | 24/533391/PA/22572 |

---

## <a id="gambaran-umum"></a>📋 Gambaran Umum

**SIBOOK** adalah aplikasi web pendamping membaca yang membantu pengguna membangun kebiasaan membaca yang konsisten dan bermakna. Pengguna menetapkan target, membaca dalam sesi yang dipantau kamera, menulis refleksi, lalu melihat progresnya bersama teman.

### Masalah Utama: Reading More Is Easy to Intend, Hard to Sustain

| Tantangan | Permasalahan |
| :--- | :--- |
| 🔄 **Lack of Consistency** | Niat membaca sering terhenti karena rutinitas yang berubah dan distraksi. |
| 🎯 **Low Accountability** | Target membaca mudah terlewat tanpa mekanisme pendukung komitmen. |
| 📝 **Passive Tracking** | Pencatatan manual membutuhkan usaha tambahan dan mudah terlupakan. |
| 💭 **Reading ≠ Comprehension** | Durasi dan jumlah halaman belum tentu mencerminkan pemahaman bacaan. |

> How might we help users build and maintain a flexible reading habit that fits their changing circumstances while enabling them to gain meaningful understanding and value from their reading?

### Core Loop

| Tahap | Aktivitas |
| :--- | :--- |
| **Commit** | Memilih buku dan target durasi: 15, 25, atau 45 menit. |
| **Read** | Membaca di depan kamera sampai target tercapai. |
| **Reflect** | Menulis refleksi singkat tentang bacaan. |
| **Reward** | Memperoleh XP, streak, badge, dan item avatar. |
| **Repeat** | Kembali membaca sesuai ritme pribadi. |

---

## <a id="fitur-utama"></a>🚀 Fitur Utama

| Fitur | Deskripsi |
| :--- | :--- |
| **Verified Reading Session** 📖 | Timer sesi dengan estimasi aktivitas membaca dari kamera, jeda/lanjut, dan peringatan otomatis. |
| **Reading Reflection** ✍️ | Refleksi setelah sesi, tersimpan sebagai catatan bacaan. |
| **Personal Library** 📚 | Rak buku berstatus *Want to Read*, *Ongoing*, dan *Completed*, dengan katalog bersama berisi 61 buku kurasi dalam 12 kategori. |
| **Habit Gamification** 🏆 | XP, streak, 6 badge, item avatar, dan liga mingguan Bronze sampai Diamond. |
| **Social Accountability** 🤝 | Pertemanan, peringkat teman, aktivitas teman, dan kirim semangat. |
| **Smart Reading Insights** 💡 | Prediksi waktu selesai dari kecepatan membaca dan rekomendasi buku (TF-IDF + cosine similarity). |

### Aturan Sesi

| Aturan | Ketentuan |
| :--- | :--- |
| **Lulus** | Waktu aktif mencapai target dan status `READING` minimal 60% dari target. |
| **Peringatan** | Muncul setelah 60 detik tidak membaca atau 30 detik tidak terlihat. Peringatan ke-4 membuat sesi gagal, dan sesi bisa diulang di hari yang sama. |
| **XP** | 15, 30, atau 60 XP untuk target 15, 25, atau 45 menit. |
| **Streak** | Sesi lulus ditambah refleksi minimal 10 kata dalam 24 jam. |
| **Liga** | Grup berisi maksimal 10 orang, dihitung ulang setiap Senin. |

---

## <a id="arsitektur-sistem"></a>🧩 Arsitektur Sistem

```mermaid
flowchart LR
    U[Pengguna] --> F

    subgraph Vercel
        F[Next.js / React]
    end

    subgraph Supabase
        A[Auth]
        DB[(PostgreSQL + RLS)]
    end

    subgraph Azure["Azure VM (Docker)"]
        C[Caddy HTTPS] --> API[FastAPI WebSocket]
        API --> CV[CV Engine]
    end

    F -->|login| A
    F <-->|data dan hasil| DB
    F <-->|gambar kamera dan status| C
    API -->|durasi hasil kamera| DB
```

- **Aturan berjalan di database.** Kelulusan, XP, streak, badge, dan liga dihitung oleh fungsi PostgreSQL, bukan oleh browser.
- **Durasi ditulis oleh server kamera.** Server memeriksa pemilik sesi, lalu menyimpan durasi setiap 10 detik. Browser tidak dapat mengubahnya.
- **Akses data dibatasi per pengguna** dengan Row Level Security.

### Modul Reading Activity Estimation

Setiap gambar diolah menjadi 69 kandidat fitur dari landmark wajah, orientasi kepala, mata, objek, dan gerakan. Random Forest dan temporal smoothing (hysteresis) kemudian menghasilkan status `READING`, `UNCERTAIN`, atau `ABSENT`.

> **Batasan:** model saat ini adalah model pilot yang dilatih dari satu peserta, sehingga masih dapat salah mengenali aktivitas lain sebagai membaca. Status kamera adalah estimasi visual, bukan bukti pemahaman. Evaluasi dengan peserta tambahan sedang berjalan.

---

## <a id="teknologi"></a>💻 Teknologi

| Komponen | Teknologi |
| :--- | :--- |
| UI/UX Design | Figma |
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS 4 |
| Backend & Auth | Supabase (Auth, Row Level Security, pg_cron) |
| Database | PostgreSQL |
| Camera API | Python 3.9, FastAPI, WebSocket |
| Computer Vision | OpenCV, MediaPipe, YOLO11n, Lucas-Kanade Optical Flow |
| Machine Learning | Scikit-learn (Random Forest) |
| Deployment | Vercel, Azure VM, Docker Compose, Caddy |
| Version Control | Git, GitHub |

---

## <a id="api-endpoints"></a>🔌 API Endpoints

### Camera API (FastAPI)

| Protokol | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/health` | Memeriksa apakah server menyala. |
| `WS` | `/ws/cv/{session_id}` | Menerima gambar, lalu mengirim status, peringatan, dan ringkasan. |

<details>
<summary><b>Pesan WebSocket</b></summary>

| Arah | Pesan | Fungsi |
| :--- | :--- | :--- |
| Browser → server | `auth` | Pesan pertama, berisi access token pengguna. |
| Browser → server | `start`, `pause`, `resume`, `finish` | Mengatur sesi. |
| Browser → server | JPEG biner | Gambar kamera. |
| Server → browser | `ready` | Model siap. |
| Server → browser | `status` | Status dan durasi terbaru. |
| Server → browser | `warning` | Penyebab peringatan: `not_reading` atau `absent`. |
| Server → browser | `summary` | Durasi akhir sesi. |
| Server → browser | `error` | Pesan kesalahan. |

Contoh ringkasan akhir dengan nilai ilustrasi:

```json
{
  "type": "summary",
  "reading_s": 720.0,
  "uncertain_s": 170.0,
  "absent_s": 8.0,
  "gap_s": 2.0
}
```

</details>

### Fungsi Database (Supabase RPC)

| Kelompok | Fungsi |
| :--- | :--- |
| Sesi | `start_session`, `pause_session`, `resume_session`, `record_warning`, `get_session_progress`, `finish_session`, `cancel_session` |
| Progres | `get_my_stats`, `get_league_leaderboard`, `equip_avatar_item` |
| Insight | `get_reading_predictions`, `get_book_recommendations` |
| Sosial | `send_friend_request`, `respond_friend_request`, `get_friendships`, `get_friend_leaderboard`, `get_friend_feed`, `toggle_cheer` |
| Tantangan | `create_challenge`, `join_challenge`, `get_challenges` |

Kontrak lengkap: [Camera API](backend/api/README.md) dan [penghubung frontend](frontend/src/lib/sibook/README.md).

---

## <a id="cara-menjalankan"></a>⚙️ Cara Menjalankan

Cara tercepat adalah membuka **[sibook-seven.vercel.app](https://sibook-seven.vercel.app)**. Sesi membaca membutuhkan server kamera yang menyala.

Untuk menjalankan secara lokal, siapkan Node.js, Python 3.9, dan satu proyek Supabase.

### 1. 🗄️ Database (Supabase)

Jalankan di SQL Editor, berurutan:

1. semua file di `backend/supabase/migrations/`, sesuai urutan nama
2. `backend/supabase/seed.sql`
3. `backend/supabase/league_cron.sql`

### 2. 📷 Camera API (Python)

Simpan tiga file model berikut di `backend/cv_engine/`. File ini tidak disertakan di Git.

| Model | Lokasi |
| :--- | :--- |
| MediaPipe Face Landmarker | `models/pretrained/face_landmarker.task` |
| YOLO11n | `models/pretrained/yolo11n.pt` |
| Random Forest | `outputs/stage10_pilot_v1/selected_model.joblib` |

```bash
cd backend
python3.9 -m venv cv_engine/.venv
source cv_engine/.venv/bin/activate
python -m pip install --no-compile -r cv_engine/requirements.txt
python -m pip install -r api/requirements.txt
cp api/.env.example api/.env        # lalu isi
python -m uvicorn api.main:app --env-file api/.env
```

### 3. 🎨 Frontend (Next.js)

```bash
cd frontend
npm install
cp .env.example .env.local          # lalu isi
npm run dev
```

Buka `http://localhost:3000`.

### 🔑 Environment Variable

| File | Variabel |
| :--- | :--- |
| `frontend/.env.local` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CV_API_URL` (opsional di lokal) |
| `backend/api/.env` | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` |
| `backend/api/.env` di server | Ditambah `SIBOOK_ALLOWED_ORIGINS` dan `SIBOOK_DOMAIN` |

`SUPABASE_SECRET_KEY` hanya boleh ada di server kamera. Jangan menaruhnya di frontend, Vercel, atau Git.

### 🧪 Pengujian

```bash
cd backend
python -m unittest discover -s api/tests -t .                 # 26 tes
cd cv_engine && python -m unittest discover -s tests          # 79 tes
```

---

## 🚀 Deployment

| Komponen | Platform | Cara memperbarui |
| :--- | :--- | :--- |
| Frontend | Vercel | Otomatis setiap push ke `main`. |
| Camera API | Azure VM | `git pull`, lalu `sudo docker compose --env-file api/.env up -d --build` dari folder `backend`. |
| Database | Supabase | Jalankan file migration baru di SQL Editor. |

Langkah pemasangan server ada di [panduan Camera API](backend/api/README.md).

---

## <a id="struktur-direktori"></a>📂 Struktur Direktori

```text
sibook/
├── frontend/
│   └── src/
│       ├── app/                  # Halaman aplikasi
│       ├── components/           # Komponen bersama
│       └── lib/sibook/           # Penghubung ke Supabase dan Camera API
├── backend/
│   ├── api/                      # Camera API (FastAPI) dan tes
│   ├── cv_engine/                # Deteksi, ekstraksi fitur, dan model
│   ├── supabase/
│   │   ├── migrations/           # Tabel, aturan, dan keamanan database
│   │   ├── seed.sql
│   │   └── league_cron.sql       # Penutupan liga mingguan
│   ├── Dockerfile
│   └── compose.yaml
├── docs/
│   ├── cv/                       # Dokumentasi tahap pengembangan CV
│   └── screenshots/              # Gambar untuk README
└── README.md
```

---

## 📍 Status Pengembangan

| Komponen | Status |
| :--- | :--- |
| User Research & Product Requirements | ✅ |
| UI/UX Design | ✅ |
| Frontend Development | ✅ |
| Reading Session & Camera API | ✅ |
| Reading Reflection & Personal Library | ✅ |
| Gamification, League & Friends | ✅ |
| Smart Reading Insights | ✅ |
| Backend & Frontend Integration | ✅ |
| Deployment | ✅ |

Tanda centang berarti fitur sudah tersedia di aplikasi online. Pengujian dan penyempurnaan masih berjalan.

## 🔒 Privasi & Penggunaan Data

- Kamera hanya menyala selama sesi membaca dan setelah pengguna memberi persetujuan. Kamera wajib untuk menjalankan sesi.
- Gambar dikirim ke server kamera melalui koneksi terenkripsi, diproses di memori, dan **tidak disimpan**. Hasil kamera yang disimpan hanya durasi tiap status dan jumlah peringatan.
- Rekaman penelitian, model, dan kredensial disimpan secara privat di luar repository.

## 📖 Pelajari Lebih Lanjut

[Next.js](https://nextjs.org/docs) • [Supabase](https://supabase.com/docs) • [FastAPI](https://fastapi.tiangolo.com) • [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/guide) • [Scikit-learn](https://scikit-learn.org/stable/)

---

## <a id="tampilan-aplikasi"></a>📸 Tampilan Aplikasi

Berikut adalah cuplikan antarmuka SIBOOK:

| Beranda | Rak Buku |
| :---: | :---: |
| ![Beranda](docs/screenshots/beranda.png) | ![Rak Buku](docs/screenshots/rak-buku.png) |
| *Progres dan Rekomendasi* | *Koleksi dan Katalog* |

| Sesi Baca | Komunitas |
| :---: | :---: |
| ![Sesi Baca](docs/screenshots/sesi-baca.png) | ![Komunitas](docs/screenshots/komunitas.png) |
| *Timer dan Status Kamera* | *Teman dan Peringkat* |

---

<div align="center">

Made with 🩷 by Kelompok 1 Capstone FZH

</div>
