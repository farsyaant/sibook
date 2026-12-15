<div align="center">

# 📚 SIBOOK

**A Digital Reading Habit Builder**

*We make reading a habit you can commit to, prove, and enjoy.*

![Status](https://img.shields.io/badge/Status-In%20Development-E6B566?style=for-the-badge)

<p align="center">
  <a href="#gambaran-umum">Gambaran Umum</a> •
  <a href="#fitur-utama">Fitur Utama</a> •
  <a href="#arsitektur-sistem">Arsitektur</a> •
  <a href="#teknologi">Teknologi</a> •
  <a href="#api-endpoints">API Endpoints</a> •
  <a href="#cara-menjalankan">Instalasi</a> •
  <a href="#struktur-direktori">Struktur Folder</a> •
  <a href="#tampilan-aplikasi">Galeri</a>
</p>

</div>

---

## 🏛️ Identitas Proyek

**Proyek Capstone (FZH) 2026 - Kelompok 1**  
Universitas Gadjah Mada

### 👥 Kelompok 1

| Nama Anggota | NIM |
| :--- | :--- |
| Farsya Nabila Tori | 24/543855/PA/23113 |
| Kesya Izumi | 24/533729/PA/22612 |
| Keyne Elvaretta Zulfa Arafah | 24/533391/PA/22572 |

---

## <a id="gambaran-umum"></a>📋 Gambaran Umum

**SIBOOK** adalah aplikasi pendamping membaca yang membantu pengguna membangun kebiasaan membaca yang konsisten dan bermakna melalui target personal, sesi membaca, refleksi, pengelolaan buku, gamifikasi, dan dukungan komunitas.

### Masalah Utama — Reading More Is Easy to Intend, Hard to Sustain

| Tantangan | Permasalahan |
| :--- | :--- |
| 🔄 **Lack of Consistency** | Niat membaca sering terhenti karena rutinitas yang berubah dan distraksi. |
| 🎯 **Low Accountability** | Target membaca mudah terlewat tanpa mekanisme pendukung komitmen. |
| 📝 **Passive Tracking** | Pencatatan manual membutuhkan usaha tambahan dan mudah terlupakan. |
| 💭 **Reading ≠ Comprehension** | Durasi dan jumlah halaman belum tentu mencerminkan pemahaman bacaan. |

> How might we help users build and maintain a flexible reading habit that fits their changing circumstances while enabling them to gain meaningful understanding and value from their reading?

### Solusi yang Ditawarkan

Lebih dari sekadar *reading tracker*, SIBOOK membantu pengguna menetapkan target yang fleksibel, menjalankan sesi membaca, merefleksikan bacaan, dan menjaga motivasi melalui progres, penghargaan, serta dukungan teman.

### Core Loop

| Tahap | Aktivitas |
| :--- | :--- |
| **Commit** | Memilih buku dan menetapkan target durasi membaca. |
| **Read** | Menjalankan sesi membaca dan mencatat aktivitasnya. |
| **Reflect** | Menuliskan refleksi singkat mengenai bacaan. |
| **Reward** | Memperoleh progres streak, XP, badge, atau item avatar sesuai mekanisme yang dirancang. |
| **Repeat** | Kembali membaca secara konsisten sesuai ritme pengguna. |

### Value Proposition

- **Consistency:** membantu membangun rutinitas membaca yang berkelanjutan.
- **Accountability:** mendukung komitmen terhadap target membaca.
- **Awareness:** membantu memahami pola dan progres membaca personal.
- **Motivation:** menjadikan perkembangan kebiasaan membaca lebih terlihat.
- **Community:** mendukung motivasi melalui teman dan tantangan bersama.

---

## <a id="fitur-utama"></a>🚀 Fitur Utama

| Fitur | Deskripsi |
| :--- | :--- |
| **Verified Reading Session** 📖 | Sesi membaca dengan bantuan estimasi aktivitas berbasis kamera lokal, timer, dan pencatatan durasi. |
| **Reading Reflection** ✍️ | Refleksi setelah sesi untuk membantu pengguna mengingat dan menghubungkan insight dari bacaan. |
| **Personal Library** 📚 | Pengelolaan koleksi buku berdasarkan status *Want to Read*, *Ongoing*, dan *Completed*, disertai pencatatan progres. |
| **Habit Gamification** 🏆 | Streak, XP, badges, avatar, dan leagues sebagai pendukung motivasi membaca. |
| **Social Accountability** 🤝 | Interaksi dengan teman melalui shared streak, leaderboard, dan reading challenges. |
| **Smart Reading Insights** 💡 | Estimasi waktu penyelesaian buku berdasarkan reading pace serta rekomendasi berdasarkan riwayat bacaan dan preferensi pengguna. |

Daftar tersebut merupakan ruang lingkup produk yang dirancang dalam proyek capstone. Implementasi dan integrasi setiap fitur masih dikembangkan secara bertahap.

---

## <a id="arsitektur-sistem"></a>🧩 Arsitektur Sistem

SIBOOK dirancang sebagai aplikasi modular agar pengembangan antarmuka, layanan aplikasi, basis data, dan komponen AI/ML dapat berjalan paralel.

```mermaid
flowchart TD
    U[Pengguna] --> F[Frontend - Next.js / React]
    F --> L[Personal Library & Reading Goals]
    F --> R[Reading Session & Reflection]
    F --> G[Gamification & Social]
    F --> I[Reading Insights]
    L --> B[Application Services - Supabase]
    R --> B
    G --> B
    I --> B
    B --> DB[(PostgreSQL)]
    R -. Integrasi direncanakan .-> API[Python / FastAPI]
    I -. Integrasi direncanakan .-> API
    API --> CV[Reading Activity Estimation]
    API --> ML[Reading Insights / Recommendation]
    C[Local Camera] --> CV
    CV --> S[Session Summary]
    S -. Integrasi direncanakan .-> R
```

Diagram menggambarkan rancangan arsitektur target, bukan seluruh koneksi yang telah berjalan. Aliran kamera dan lokasi eksekusi akhir modul CV akan ditetapkan pada tahap integrasi dengan mempertimbangkan privasi pengguna.

### Modul AI & Reading Activity Estimation

Salah satu komponen pendukung SIBOOK adalah prototype estimasi aktivitas membaca berbasis computer vision dan machine learning. Modul ini menggabungkan landmark wajah, orientasi kepala, fitur mata, deteksi objek, serta pola gerakan menjadi 69 kandidat fitur. Random Forest dan temporal smoothing (EMA + hysteresis) digunakan untuk menghasilkan tiga state: `READING`, `UNCERTAIN`, dan `ABSENT`.

Session controller mencatat estimasi durasi membaca berdasarkan timestamp, mendukung pause/resume, serta menghasilkan ringkasan sesi dalam JSON dan CSV. Modul telah berjalan secara lokal melalui webcam hingga Stage 12; evaluasi lanjutan dan integrasi API belum selesai.

Estimasi visual bukan bukti aktivitas membaca, perhatian, atau pemahaman. Refleksi tetap merupakan aktivitas pengguna tersendiri. Model pilot masih dapat salah mengklasifikasikan aktivitas lain sebagai membaca.

### Smart Reading Insights

Modul ini dirancang untuk memanfaatkan riwayat bacaan, progres buku, reading pace, dan preferensi pengguna untuk memberikan estimasi waktu penyelesaian serta rekomendasi bacaan yang lebih relevan. Implementasi dan validasi modul ini masih menjadi bagian pengembangan selanjutnya.

---

## <a id="teknologi"></a>💻 Teknologi

| Komponen | Teknologi |
| :--- | :--- |
| UI/UX Design | Figma |
| Frontend | Next.js, React |
| Application Backend | Supabase |
| Database | PostgreSQL |
| AI/ML Service | Python, FastAPI (integrasi direncanakan) |
| Computer Vision | OpenCV, MediaPipe, YOLO11n |
| Machine Learning | Scikit-learn (Random Forest, SVM, Logistic Regression), XGBoost |
| Temporal Processing | EMA, Hysteresis, Lucas-Kanade Optical Flow |
| Version Control | Git, GitHub |

---

## <a id="api-endpoints"></a>🔌 API Endpoints

Berikut usulan kontrak API untuk integrasi frontend dengan layanan sesi membaca. Endpoint belum tersedia pada prototype lokal saat ini dan dapat disesuaikan bersama tim.

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `POST` | `/sessions/start` | Memulai sesi membaca. |
| `GET` | `/sessions/{session_id}/status` | Mengambil status dan progres sesi. |
| `POST` | `/sessions/{session_id}/pause` | Menjeda sesi. |
| `POST` | `/sessions/{session_id}/resume` | Melanjutkan sesi. |
| `POST` | `/sessions/{session_id}/end` | Mengakhiri sesi. |
| `GET` | `/sessions/{session_id}/summary` | Mengambil ringkasan sesi. |

Kontrak data untuk personal library, refleksi, gamifikasi, sosial, dan reading insights akan ditetapkan bersama desain basis data dan kebutuhan frontend. Contoh struktur ringkasan sesi dari prototype lokal:

<details>
<summary><b>Contoh Session Summary (JSON)</b></summary>

```json
{
  "status": "ENDED",
  "elapsed_s": 120.0,
  "active_s": 110.0,
  "durations_s": {
    "reading": 75.0,
    "uncertain": 30.0,
    "absent": 3.0,
    "paused": 10.0,
    "gap": 2.0
  },
  "model": "random_forest",
  "disclaimer": "Provisional visual estimate; not proof of reading or comprehension."
}
```

Contoh nilai sintetis, bukan respons API yang telah tersedia.

</details>

---

## <a id="cara-menjalankan"></a>⚙️ Cara Menjalankan

Repository ini dirancang untuk menampung frontend dan modul backend dalam satu tempat. Pada milestone awal, prototype AI/CV berjalan mandiri; layanan FastAPI dan integrasi antarmodul belum tersedia.

### 🎨 Frontend (Next.js)

Setelah source frontend dimasukkan ke `frontend/`, jalankan dari root repository:

```bash
cd frontend
npm install
npm run dev
```

Buka `http://localhost:3000`. Sesuaikan environment variable dengan konfigurasi aktual frontend dan Supabase. Contoh nama variabel yang diusulkan:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Jangan menyimpan kredensial asli di Git. Server-side service-role key tidak boleh ditempatkan pada variabel `NEXT_PUBLIC_*`.

### ⚙️ AI/CV Prototype (Python)

Dari root repository:

```bash
cd backend/cv_engine
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Prototype membutuhkan tiga artefak model yang disediakan secara terpisah:

| Artefak | Lokasi relatif terhadap `backend/cv_engine/` |
| :--- | :--- |
| MediaPipe Face Landmarker | `models/pretrained/face_landmarker.task` |
| YOLO11n | `models/pretrained/yolo11n.pt` |
| Random Forest model bundle | `outputs/stage10_pilot_v1/selected_model.joblib` |

Gunakan artefak model dari sumber resmi atau dari tim yang dipercaya. Dataset pribadi dan model hasil training tidak disertakan dalam Git. Setelah artefak tersedia, jalankan:

```bash
python main_stage12_live.py \
    --source 0 \
    --fps 10 \
    --object-fps 2 \
    --imgsz 640 \
    --object-conf 0.25 \
    --low-ear 0.18 \
    --mode original \
    --bundle outputs/stage10_pilot_v1/selected_model.joblib \
    --method hysteresis \
    --threshold 0.60
```

| Tombol | Fungsi |
| :--- | :--- |
| `P` | Pause/resume timer; kamera tetap aktif. |
| `Q` / `ESC` | Mengakhiri sesi dan menutup kamera. |
| `D` | Toggle technical debug. |
| `O` | Toggle detection overlays. |
| `L` | Toggle landmarks. |
| `C` / `X` | Kalibrasi / reset kalibrasi head pose. |

Jalankan unit test dari folder yang sama:

```bash
python -m unittest discover -s tests -v
```

Konfigurasi telah diuji pada macOS dengan Python 3.9.6. Dependency lintas platform perlu diperiksa kembali. Setup FastAPI, konfigurasi Supabase, dan deployment akan didokumentasikan setelah tersedia.

---

## <a id="struktur-direktori"></a>📂 Struktur Direktori

Struktur monorepo berikut merupakan usulan organisasi repository pertama tim. Folder frontend, docs, dan API ditambahkan atau disesuaikan mengikuti source aktual masing-masing anggota.

```text
sibook/
├── frontend/                     # Next.js / React 
├── backend/
│   ├── cv_engine/                # Prototype AI/CV hingga Stage 12
│   │   ├── src/
│   │   │   ├── acquisition/
│   │   │   ├── preprocessing/
│   │   │   ├── detection/
│   │   │   └── features/
│   │   ├── config/
│   │   ├── tests/
│   │   ├── main_stage12_live.py
│   │   └── requirements.txt
│   └── api/                     # Rencana layanan FastAPI
├── docs/                        # Dokumentasi desain dan kontrak API
├── .gitignore
└── README.md
```

Database menggunakan PostgreSQL terkelola melalui Supabase. Folder `supabase/migrations/` dapat ditambahkan ketika pengembangan skema database dimulai.

Folder `data/raw/`, `data/features/`, `data/processed/`, `outputs/`, dan `models/` pada CV engine merupakan artefak lokal yang tidak dimasukkan ke version control.

---

## <a id="tampilan-aplikasi"></a>📸 Tampilan Aplikasi

Rancangan antarmuka SIBOOK berfokus pada pengalaman membaca yang sederhana, mulai dari menentukan target, mengelola koleksi bacaan, menjalankan sesi, hingga melihat progres dan refleksi.

<!-- Tambahkan screenshot frontend aktual setelah tersedia, misalnya halaman utama, personal library, reading session, reflection, dan gamification. Gunakan gambar demo tanpa informasi pribadi; jangan mengunggah screenshot webcam tanpa persetujuan. -->

---

## 📍 Status Pengembangan

| Komponen | Status |
| :--- | :--- |
| User Research & Product Requirements | ✅ |
| UI/UX Design | ✅ |
| Frontend Development | ✅ |
| Reading Activity Estimation | ✅ |
| Reading Reflection & Personal Library | In Progress |
| Gamification & Social Accountability | In Progress |
| Smart Reading Insights | In Progress |
| Evaluation & Ablation Study | In Progress |
| Backend & Frontend Integration | In Progress |
| Deployment | In Progress |

Tanda centang menunjukkan milestone awal telah tercapai, bukan bahwa seluruh fitur sudah terintegrasi. Prototype reading activity telah berjalan secara lokal; evaluasi lanjutan dan integrasi masih tertunda. Status *In Progress* mencakup komponen yang sedang dikembangkan maupun yang menunggu tahap berikutnya.

## 🔒 Privasi & Penggunaan Data

Kamera digunakan secara sukarela dengan persetujuan pengguna dan hanya selama sesi yang dipilih. Prototype memproses video secara lokal tanpa perlu menyimpan rekaman wajah untuk ringkasan sesi. Dataset penelitian, model, dan kredensial disimpan secara privat. Estimasi aktivitas bukan bukti membaca atau pemahaman dan tidak digunakan untuk menghukum pengguna.

## 📖 Pelajari Lebih Lanjut

- [Next.js Documentation](https://nextjs.org/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [FastAPI Documentation](https://fastapi.tiangolo.com)
- [MediaPipe Documentation](https://ai.google.dev/edge/mediapipe/solutions/guide)
- [Scikit-learn Documentation](https://scikit-learn.org/stable/)

## 🚀 Deploy

Deployment frontend, backend, dan database akan ditentukan setelah integrasi serta pengujian sistem selesai. Link live site akan ditambahkan setelah tersedia.

---

<div align="center">

Made with 🩷 by Kelompok 1 Capstone FZH

</div>