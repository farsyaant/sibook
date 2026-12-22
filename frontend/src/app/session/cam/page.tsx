"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Flame,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  Sun,
  User,
  Video,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import { INITIAL_USER_BOOKS } from "@/lib/demo-data";

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function CamSessionInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialBookId = searchParams.get("bookId") ?? INITIAL_USER_BOOKS[0].id;
  const targetMinutes = Number(searchParams.get("targetMinutes") ?? "25");

  const [selectedBookId, setSelectedBookId] = useState(initialBookId);
  const [showBookModal, setShowBookModal] = useState(false);

  const activeBook =
    INITIAL_USER_BOOKS.find((b) => b.id === selectedBookId) ??
    INITIAL_USER_BOOKS[0];

  const [currentPage, setCurrentPage] = useState(activeBook.current_page);
  const [paused, setPaused] = useState(false);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [elapsedS, setElapsedS] = useState(1080); // 18:00 demo starting point, ticks live

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(
    searchParams.get("camera") !== "0"
  );
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    setCurrentPage(activeBook.current_page);
  }, [activeBook]);

  useEffect(() => {
    if (!cameraEnabled) {
      setCameraActive(false);
      return;
    }

    let stream: MediaStream | null = null;
    async function startCamera() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError("Browser tidak mendukung akses kamera.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraActive(true);
        setCameraError(null);
      } catch {
        setCameraError(
          "Kamera tidak tersedia atau izin ditolak. Anda tetap dapat mencatat progres halaman."
        );
      }
    }
    startCamera();

    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraEnabled]);

  useEffect(() => {
    if (paused || showWarningModal) return;
    const id = setInterval(() => {
      setElapsedS((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [paused, showWarningModal]);

  const targetSeconds = Math.max(60, targetMinutes * 60);
  const remainingS = Math.max(0, targetSeconds - elapsedS);
  const elapsedMinutes = Math.floor(elapsedS / 60);
  const remainingMinutes = Math.max(0, Math.ceil(remainingS / 60));
  const progressPct = Math.min(
    100,
    Math.round((elapsedS / targetSeconds) * 100)
  );
  const pagesDelta = Math.max(0, currentPage - activeBook.current_page);

  function handleFinishSession() {
    const params = new URLSearchParams({
      bookId: activeBook.id,
      durationMin: String(Math.max(1, elapsedMinutes)),
      pagesDelta: String(pagesDelta > 0 ? pagesDelta : 14),
      endPage: String(currentPage),
      focusPct: "98",
    });
    router.push(`/session/done?${params.toString()}`);
  }

  return (
    <AppShell hideChrome>
      <div className="min-h-screen bg-[#f7f9fc] pb-10">
        {/* Top Bar matching Screenshot */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b-2 border-[#e2e8f0] px-4 py-3">
          <div className="max-w-lg mx-auto flex items-center justify-between">
            <Link
              href="/target"
              aria-label="Tutup sesi"
              className="w-9 h-9 rounded-xl tactile-btn-secondary flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </Link>
            <h1 className="font-display font-bold text-base sm:text-lg text-[#121c28]">
              Sesi Membaca Cerdas
            </h1>
            <Link
              href="/profile"
              aria-label="Profil"
              className="w-9 h-9 rounded-full bg-[#006590] text-white flex items-center justify-center border-2 border-[#004c6e]"
            >
              <User className="w-4 h-4" />
            </Link>
          </div>
        </header>

        <main className="max-w-lg mx-auto px-4 py-4 space-y-4">
          {/* Active Book Card */}
          <section className="tactile-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eafaf1] border border-[#2ed573] text-[#166534] text-[11px] font-display font-bold uppercase">
                <span className="w-2 h-2 rounded-full bg-[#2ed573] animate-pulse" />
                {paused ? "Dijeda" : "Sesi Langsung"}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBookModal(true)}
                  className="tactile-btn-secondary px-2.5 py-1 rounded-xl text-xs font-display font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Ganti Buku
                </button>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="tactile-btn-secondary px-2.5 py-1 rounded-xl text-xs font-display font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {paused ? (
                    <>
                      <Play className="w-3.5 h-3.5" /> Lanjut
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Jeda
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <BookCoverThumb title={activeBook.book.title} size="sm" />
              <div className="min-w-0">
                <h2 className="font-display font-bold text-base text-[#121c28] truncate">
                  {activeBook.book.title}
                </h2>
                <p className="text-xs text-[#6e7881] line-clamp-2">
                  {activeBook.book.author} • {activeBook.book.category}
                </p>
              </div>
            </div>
          </section>

          {/* Timer & Streak Row */}
          <section className="grid grid-cols-2 gap-3">
            <div className="tactile-card rounded-2xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#ebf8ff] border-2 border-[#88ceff] text-[#1cb0f6] flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-bold text-base text-[#121c28] leading-tight">
                  {formatClock(remainingS)}{" "}
                  <span className="text-xs font-semibold text-[#6e7881]">
                    / {targetMinutes}m
                  </span>
                </p>
                <p className="text-[11px] font-display font-bold text-[#006590]">
                  Target {targetMinutes} Mnt
                </p>
              </div>
            </div>

            <div className="tactile-card rounded-2xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#fff8e1] border-2 border-[#ffc800] text-[#ff9600] flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5 fill-[#ff9600]" />
              </div>
              <div>
                <p className="font-display font-bold text-base text-[#121c28] leading-tight">
                  14 Hari
                </p>
                <p className="text-[11px] font-display font-bold text-[#e07800]">
                  Streak Harian
                </p>
              </div>
            </div>
          </section>

          {/* Kamera CV Deteksi Buku */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#121c28] flex items-center gap-1.5">
                <Video className="w-4 h-4 text-[#1cb0f6]" />
                Kamera CV Deteksi Buku
              </h3>
              <button
                type="button"
                onClick={() => setShowWarningModal(true)}
                className="text-[11px] font-display font-bold text-[#ff9600] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Simulasi Warning
              </button>
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-[#1e293b] border-2 border-[#cbd5e1] shadow-[0_3px_0_0_#cbd5e1] aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive && cameraEnabled ? "block" : "hidden"}`}
              />

              {(!cameraActive || !cameraEnabled) && (
                <div className="text-center px-6 text-slate-300 space-y-2">
                  <CameraOff className="w-9 h-9 mx-auto text-slate-400" />
                  <p className="text-xs font-medium">
                    {!cameraEnabled
                      ? "Kamera dimatikan sementara"
                      : (cameraError ?? "Mengaktifkan kamera lokal...")}
                  </p>
                </div>
              )}

              {/* CV Bounding Box Overlay */}
              <div className="pointer-events-none absolute inset-6 border-2 border-[#1cb0f6]/80 rounded-xl">
                <div className="absolute -top-3 left-3 px-2 py-0.5 rounded bg-slate-900/75 text-[10px] font-display font-bold text-white">
                  Fokus: 215 Kpm
                </div>
                <div className="absolute -top-3 right-3 px-2 py-0.5 rounded bg-slate-900/75 text-[10px] font-display font-bold text-white">
                  Jarak: 38 cm
                </div>
              </div>

              {/* Top Controls */}
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-[10px] font-display font-bold uppercase">
                  <span className="w-2 h-2 rounded-full bg-[#1cb0f6]" />
                  {cameraEnabled ? "AI Aktif" : "AI Nonaktif"}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCameraEnabled((v) => !v)}
                    aria-label="Toggle kamera"
                    className="w-8 h-8 rounded-lg bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Fullscreen preview"
                    className="w-8 h-8 rounded-lg bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Progres Sesi Membaca & Verifikasi Halaman Buku */}
          <section className="tactile-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm sm:text-base text-[#121c28]">
                Progres Sesi Membaca
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-[#ebf8ff] text-[#006590] text-xs font-display font-bold">
                {progressPct}%
              </span>
            </div>

            <div className="w-full h-3 bg-[#e2e8f0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1cb0f6] rounded-full transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#3e4850]">
                {elapsedMinutes} / {targetMinutes} Menit Selesai
              </span>
              <span className="text-[#e07800] font-display font-bold">
                Tersisa {remainingMinutes} mnt (+25 XP)
              </span>
            </div>

            <div className="bg-[#f0f6ff] border-2 border-[#dfe9fa] rounded-2xl p-4 text-center space-y-3">
              <p className="font-display text-[11px] font-bold uppercase tracking-wider text-[#3e4850]">
                Verifikasi Halaman Buku
              </p>

              <div className="flex items-center justify-center gap-5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                  aria-label="Kurangi halaman"
                  className="w-11 h-11 rounded-2xl tactile-btn-secondary flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-5 h-5" />
                </button>

                <div className="font-display font-bold text-2xl text-[#121c28] min-w-[110px]">
                  <span className="text-[#006590]">{currentPage}</span>{" "}
                  <span className="text-base text-[#6e7881]">
                    / {activeBook.book.total_pages}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage((p) =>
                      Math.min(activeBook.book.total_pages, p + 1)
                    )
                  }
                  aria-label="Tambah halaman"
                  className="w-11 h-11 rounded-2xl tactile-btn-primary flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>
          </section>

          {/* Stabilitas Ritme Baca */}
          <section className="tactile-card rounded-2xl p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#6e7881]">
                Stabilitas Ritme Baca
              </p>
              <p className="font-display font-bold text-base sm:text-lg text-[#121c28] mt-0.5">
                Konsistensi 96%
              </p>
              <p className="text-xs font-display font-bold text-[#006590] mt-0.5">
                Rata-rata 215 Kpm
              </p>
            </div>

            <svg
              viewBox="0 0 120 40"
              className="w-28 h-10 shrink-0"
              aria-hidden="true"
            >
              <polyline
                fill="none"
                stroke="#1cb0f6"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points="4,32 26,24 44,29 66,18 88,21 114,9"
              />
              <circle cx="114" cy="9" r="4" fill="#006590" />
            </svg>
          </section>

          {/* Selesai Sesi Membaca CTA */}
          <button
            type="button"
            onClick={handleFinishSession}
            className="w-full tactile-btn-primary rounded-2xl py-3.5 px-4 flex items-center justify-center gap-2 font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
          >
            <CheckCircle2 className="w-5 h-5" />
            Selesai Sesi Membaca
          </button>
        </main>

        {/* Book Switcher Modal */}
        {showBookModal && (
          <div className="fixed inset-0 z-40 bg-[#121c28]/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm tactile-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#121c28]">
                  Ganti Buku Sesi
                </h3>
                <button
                  type="button"
                  onClick={() => setShowBookModal(false)}
                  className="text-[#6e7881] hover:text-[#121c28] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-2">
                {INITIAL_USER_BOOKS.map((book) => (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => {
                      setSelectedBookId(book.id);
                      setShowBookModal(false);
                    }}
                    className={`w-full text-left p-3 rounded-xl border-2 text-xs font-semibold cursor-pointer ${
                      book.id === selectedBookId
                        ? "bg-[#ebf8ff] border-[#1cb0f6] text-[#006590]"
                        : "bg-white border-[#e2e8f0] text-[#3e4850]"
                    }`}
                  >
                    {book.book.title} — {book.book.author}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Warning Modal ("Reading Not Detected") matching Screenshot */}
        {showWarningModal && (
          <div className="fixed inset-0 z-50 bg-[#121c28]/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm tactile-card rounded-3xl p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#fff4cc] border-2 border-[#ffc800] text-[#ff9600] flex items-center justify-center mx-auto">
                <AlertTriangle className="w-7 h-7" />
              </div>

              <div>
                <h2 className="font-display font-bold text-lg text-[#121c28]">
                  Reading Not Detected
                </h2>
                <p className="text-xs sm:text-sm text-[#6e7881] mt-1.5 leading-relaxed">
                  Kamera tidak mendeteksi buku atau aktivitas membacamu. Pastikan
                  buku berada di dalam frame dan pencahayaan cukup.
                </p>
              </div>

              <div className="bg-[#f0f6ff] border-2 border-[#dfe9fa] rounded-2xl p-3.5 text-left space-y-2 text-xs text-[#3e4850]">
                <div className="flex items-center gap-2 font-semibold">
                  <Camera className="w-4 h-4 text-[#1cb0f6] shrink-0" />
                  <span>Arahkan kamera ke halaman buku</span>
                </div>
                <div className="flex items-center gap-2 font-semibold">
                  <Sun className="w-4 h-4 text-[#ff9600] shrink-0" />
                  <span>Aktifkan Ring Light jika ruangan redup</span>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowWarningModal(false);
                    setPaused(false);
                  }}
                  className="w-full tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm cursor-pointer"
                >
                  Lanjutkan Membaca
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowWarningModal(false);
                    setPaused(true);
                  }}
                  className="w-full tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm cursor-pointer"
                >
                  Jeda Sesi
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function CamSessionPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center text-sm text-[#6e7881]">
          Memuat Sesi Membaca Cerdas...
        </div>
      }
    >
      <CamSessionInner />
    </Suspense>
  );
}
