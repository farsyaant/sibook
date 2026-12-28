
"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Flame,
  Minus,
  Play,
  Plus,
  Sun,
  User,
  Video,
  X,
  LoaderCircle,
  RefreshCw,
  BookOpen,
  ShieldAlert,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import {
  getShelf,
  getOpenSession,
  totalPages,
  useReadingSession,
  type UserBook,
  type ReadingSession,
  type SessionProgress,
} from "@/lib/sibook";

function formatClock(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function CamSessionInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const requestedBookId = searchParams.get("bookId");
  const requestedMinutes = Number(searchParams.get("targetMinutes") ?? "25");
  const requestedPages = Number(searchParams.get("targetPages") ?? "20");

  const targetMinutes =
    Number.isFinite(requestedMinutes) && requestedMinutes > 0
      ? requestedMinutes
      : 25;

  const targetPages =
    Number.isFinite(requestedPages) && requestedPages > 0
      ? Math.floor(requestedPages)
      : undefined;

  const sesi = useReadingSession();

  const [books, setBooks] = useState<UserBook[]>([]);
  const [openSession, setOpenSession] = useState<ReadingSession | null>(null);

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [progressResult, setProgressResult] =
    useState<SessionProgress | null>(null);

  const [checkingProgress, setCheckingProgress] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [showFinishModal, setShowFinishModal] = useState(false);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);

  const [fullscreen, setFullscreen] = useState(false);

  const selectedBook = useMemo(
    () => books.find((book) => book.id === requestedBookId) ?? null,
    [books, requestedBookId]
  );

  const sessionBook = useMemo(
    () =>
      sesi.session
        ? books.find((book) => book.id === sesi.session?.user_book_id) ?? null
        : null,
    [books, sesi.session]
  );

  const activeBook = sessionBook ?? selectedBook;

  const bookPageCount = activeBook ? totalPages(activeBook) : 0;

  const sessionStartPage =
    sesi.session?.start_page ?? activeBook?.current_page ?? 1;

  const safeCurrentPage = Math.min(
    Math.max(currentPage, sessionStartPage),
    Math.max(sessionStartPage, bookPageCount)
  );

  const pagesRead = Math.max(0, safeCurrentPage - sessionStartPage);

  const targetSeconds = targetMinutes * 60;
  const elapsedS = sesi.activeS;
  const remainingS = Math.max(0, targetSeconds - elapsedS);

  const elapsedMinutes = Math.floor(elapsedS / 60);
  const remainingMinutes = Math.ceil(remainingS / 60);

  const progressPct =
    targetSeconds > 0
      ? Math.min(100, Math.round((elapsedS / targetSeconds) * 100))
      : 0;

  const isReading = sesi.phase === "reading";
  const isPaused = sesi.phase === "paused";
  const isWarning = sesi.phase === "warning";
  const isDisconnected = sesi.phase === "disconnected";
  const isConnecting = sesi.phase === "connecting";
  const isFailed = sesi.phase === "failed";
  const isFinishing = sesi.phase === "finishing";

  const hasSession = Boolean(sesi.session);

  const canStart =
    !loading &&
    !pageError &&
    !openSession &&
    Boolean(selectedBook) &&
    sesi.phase === "idle";

  const loadData = useCallback(async () => {
    setLoading(true);
    setPageError(null);

    try {
      const [shelf, open] = await Promise.all([
        getShelf(),
        getOpenSession(),
      ]);

      setBooks(shelf);
      setOpenSession(open);
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "Data buku gagal dimuat."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Pasang halaman awal dari buku yang dipilih atau sesi yang dipulihkan.
  useEffect(() => {
    if (sesi.session) {
      setCurrentPage(sesi.session.start_page);
    } else if (selectedBook && sesi.phase === "idle") {
      setCurrentPage(selectedBook.current_page);
    }
  }, [selectedBook, sesi.session, sesi.phase]);

  // Modal warning mengikuti status dari CV backend.
  useEffect(() => {
    setShowWarningModal(sesi.phase === "warning");
  }, [sesi.phase]);

  // Mulai sesi baru melalui controller.
  async function handleStart() {
    if (!selectedBook || !canStart) return;

    setActionError(null);

    await sesi.start(
      selectedBook.id,
      targetMinutes,
      targetPages
    );

    if (sesi.error) {
      setActionError(sesi.error);
    }
  }

  // Pulihkan sesi yang masih terbuka.
  async function handleReopen() {
    if (!openSession || sesi.phase !== "idle") return;

    setActionError(null);

    await sesi.reopen(openSession);

    if (sesi.error) {
      setActionError(sesi.error);
    }
  }

  async function handlePause() {
    setActionError(null);
    await sesi.pause();

    if (sesi.error) setActionError(sesi.error);
  }

  async function handleResume() {
    setActionError(null);
    setShowWarningModal(false);
    setShowFinishModal(false);
    setProgressResult(null);

    await sesi.resume();

    if (sesi.error) setActionError(sesi.error);
  }

  // Memeriksa kelayakan sesi sebelum menyelesaikannya.
  async function handleCheckProgress() {
    if (!hasSession || checkingProgress) return;

    setCheckingProgress(true);
    setActionError(null);

    try {
      const result = await sesi.checkProgress();

      if (!result) {
        setActionError(
          sesi.error ?? "Progres sesi gagal diperiksa. Silakan coba lagi."
        );
        return;
      }

      setProgressResult(result);
      setShowFinishModal(true);
    } finally {
      setCheckingProgress(false);
    }
  }

  // Menyelesaikan sesi dan mengirim hasil ke halaman ringkasan.
  async function handleFinishSession() {
    if (!sesi.session || finishing) return;

    setFinishing(true);
    setActionError(null);

    try {
      const result = await sesi.finish(safeCurrentPage);

      if (!result) {
        setActionError(
          sesi.error ?? "Sesi belum berhasil disimpan. Silakan coba lagi."
        );
        return;
      }

      router.replace(
        `/session/done?sessionId=${encodeURIComponent(result.id)}`
      );
    } finally {
      setFinishing(false);
    }
  }

  // Membatalkan sesi melalui controller agar kamera dan cache ikut dibersihkan.
  async function handleCancelSession() {
    if (!hasSession || cancelling) return;

    setCancelling(true);
    setActionError(null);

    try {
      await sesi.cancel();

      if (sesi.error) {
        setActionError(sesi.error);
        return;
      }

      router.replace("/target");
    } finally {
      setCancelling(false);
    }
  }

  function changePage(delta: number) {
    setCurrentPage((page) =>
      Math.min(
        bookPageCount,
        Math.max(sessionStartPage, page + delta)
      )
    );
  }

  const phaseLabel: Record<string, string> = {
    idle: "Belum Dimulai",
    connecting: "Menghubungkan",
    reading: "Sesi Langsung",
    paused: "Dijeda",
    warning: "Peringatan",
    disconnected: "Koneksi Terputus",
    finishing: "Menyimpan Sesi",
    completed: "Selesai",
    failed: "Sesi Gagal",
  };

  const stateLabel: Record<string, string> = {
    READING: "Membaca Terdeteksi",
    UNCERTAIN: "Aktivitas Tidak Pasti",
    ABSENT: "Tidak Terdeteksi",
  };

  const statusColor =
    isReading
      ? "bg-[#eafaf1] border-[#2ed573] text-[#166534]"
      : isWarning || isFailed
        ? "bg-[#fff4cc] border-[#ffc800] text-[#925900]"
        : "bg-[#f1f5f9] border-[#cbd5e1] text-[#475569]";

  // Loading.
  if (loading) {
    return (
      <AppShell hideChrome>
        <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center">
          <div className="text-center space-y-3">
            <LoaderCircle className="w-8 h-8 animate-spin text-[#1cb0f6] mx-auto" />
            <p className="text-sm text-[#6e7881]">
              Memuat data sesi membaca...
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  // Error memuat data.
  if (pageError) {
    return (
      <AppShell hideChrome>
        <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center p-5">
          <div className="tactile-card rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
            <ShieldAlert className="w-9 h-9 text-red-500 mx-auto" />
            <h2 className="font-display font-bold text-lg">
              Data sesi gagal dimuat
            </h2>
            <p className="text-sm text-[#6e7881]">{pageError}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="tactile-btn-primary rounded-xl px-4 py-2 text-sm font-bold"
            >
              <RefreshCw className="inline w-4 h-4 mr-1" />
              Coba Lagi
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  // Buku tidak ditemukan.
  if (!selectedBook && !openSession && !sesi.session) {
    return (
      <AppShell hideChrome>
        <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center p-5">
          <div className="tactile-card rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
            <BookOpen className="w-9 h-9 text-[#1cb0f6] mx-auto" />
            <h2 className="font-display font-bold text-lg">
              Buku tidak ditemukan
            </h2>
            <p className="text-sm text-[#6e7881]">
              Buku mungkin sudah dihapus atau tidak tersedia di rakmu.
            </p>
            <Link
              href="/library"
              className="inline-flex tactile-btn-primary rounded-xl px-4 py-2.5 text-sm font-bold"
            >
              Buka Rak Buku
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell hideChrome>
      <div className="min-h-screen bg-[#f7f9fc] pb-10">
        {/* Video harus tetap mounted selama controller aktif. */}
        <video
          ref={sesi.videoRef}
          autoPlay
          playsInline
          muted
          className="fixed w-px h-px opacity-0 pointer-events-none"
          aria-hidden="true"
        />

        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b-2 border-[#e2e8f0] px-4 py-3">
          <div className="max-w-lg mx-auto flex items-center justify-between">
            <Link
              href="/target"
              aria-label="Kembali ke target"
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
          {/* Existing open session notice */}
          {openSession && !sesi.session && (
            <section className="tactile-card rounded-2xl p-4 space-y-3 border-2 border-[#ffc800] bg-[#fff8e1]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-5 h-5 text-[#ff9600] shrink-0" />
                <div>
                  <h2 className="font-display font-bold text-sm text-[#121c28]">
                    Ada sesi yang belum selesai
                  </h2>
                  <p className="text-xs text-[#755b00] mt-1">
                    {openSession.status === "paused"
                      ? "Sesi sebelumnya dijeda. Kamu bisa mencoba melanjutkannya."
                      : "Sesi sebelumnya masih tercatat aktif. Sistem akan memeriksa apakah sesi dapat dipulihkan."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleReopen()}
                  disabled={isConnecting}
                  className="tactile-btn-primary rounded-xl px-3 py-2 text-xs font-display font-bold disabled:opacity-50"
                >
                  {isConnecting ? "Memulihkan..." : "Pulihkan Sesi"}
                </button>

                <button
                  type="button"
                  onClick={() => router.replace("/target")}
                  className="tactile-btn-secondary rounded-xl px-3 py-2 text-xs font-display font-bold"
                >
                  Kembali
                </button>
              </div>
            </section>
          )}

          {/* Active Book Card */}
          <section className="tactile-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-display font-bold uppercase ${statusColor}`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${isReading ? "bg-[#2ed573] animate-pulse" : "bg-current"
                    }`}
                />
                {phaseLabel[sesi.phase]}
              </span>

              {hasSession && (
                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  className="text-xs font-display font-bold text-red-600 hover:underline"
                >
                  Batalkan Sesi
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              {activeBook && (
                <BookCoverThumb
                  title={activeBook.book.title}
                  coverUrl={activeBook.book.cover_url}
                  size="sm"
                />
              )}

              <div className="min-w-0 flex-1">
                <h2 className="font-display font-bold text-base text-[#121c28] truncate">
                  {activeBook?.book.title ?? "Buku sesi"}
                </h2>
                <p className="text-xs text-[#6e7881] line-clamp-2">
                  {activeBook?.book.author ?? ""}
                  {activeBook?.book.category
                    ? ` • ${activeBook.book.category}`
                    : ""}
                </p>
                {sesi.session && (
                  <p className="text-[11px] text-[#006590] font-semibold mt-1">
                    Halaman awal: {sesi.session.start_page}
                  </p>
                )}
              </div>
            </div>

            {!hasSession && selectedBook && (
              <button
                type="button"
                onClick={() => void handleStart()}
                disabled={!canStart || isConnecting}
                className="w-full tactile-btn-primary rounded-xl py-3 font-display font-bold text-sm disabled:opacity-50"
              >
                {isConnecting ? (
                  <>
                    <LoaderCircle className="inline w-4 h-4 mr-1 animate-spin" />
                    Menyiapkan Kamera dan AI...
                  </>
                ) : (
                  <>
                    <Play className="inline w-4 h-4 mr-1" />
                    Mulai Sesi Membaca
                  </>
                )}
              </button>
            )}

            {hasSession && (
              <div className="flex gap-2">
                {isReading ? (
                  <button
                    type="button"
                    onClick={() => void handlePause()}
                    className="flex-1 tactile-btn-secondary rounded-xl py-2.5 font-display font-bold text-sm"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Minus className="w-4 h-4" />
                      Jeda
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleResume()}
                    disabled={isConnecting || isFinishing || isFailed}
                    className="flex-1 tactile-btn-primary rounded-xl py-2.5 font-display font-bold text-sm disabled:opacity-50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {isConnecting ? (
                        <LoaderCircle className="w-4 h-4 animate-spin" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                      {isConnecting ? "Menghubungkan..." : "Lanjut Membaca"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleCheckProgress()}
                  disabled={
                    checkingProgress ||
                    isConnecting ||
                    isFinishing ||
                    isFailed
                  }
                  className="flex-1 tactile-btn-secondary rounded-xl py-2.5 font-display font-bold text-sm disabled:opacity-50"
                >
                  {checkingProgress ? "Memeriksa..." : "Selesai"}
                </button>
              </div>
            )}
          </section>

          {/* Timer & status row */}
          <section className="grid grid-cols-2 gap-3">
            <div className="tactile-card rounded-2xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#ebf8ff] border-2 border-[#88ceff] text-[#1cb0f6] flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-bold text-base text-[#121c28] leading-tight">
                  {formatClock(remainingS)}
                  <span className="text-xs font-semibold text-[#6e7881]">
                    {" "}/ {targetMinutes}m
                  </span>
                </p>
                <p className="text-[11px] font-display font-bold text-[#006590]">
                  {elapsedMinutes} menit aktif
                </p>
              </div>
            </div>

            <div className="tactile-card rounded-2xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#fff8e1] border-2 border-[#ffc800] text-[#ff9600] flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5 fill-[#ff9600]" />
              </div>
              <div>
                <p className="font-display font-bold text-base text-[#121c28] leading-tight">
                  {sesi.warningCount}/{sesi.maxWarnings}
                </p>
                <p className="text-[11px] font-display font-bold text-[#e07800]">
                  Peringatan
                </p>
              </div>
            </div>
          </section>

          {/* Kamera CV */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#121c28] flex items-center gap-1.5">
                <Video className="w-4 h-4 text-[#1cb0f6]" />
                Kamera CV Deteksi Buku
              </h3>
              <span className="text-[10px] font-display font-bold text-[#006590]">
                WAJIB AKTIF
              </span>
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-[#1e293b] border-2 border-[#cbd5e1] shadow-[0_3px_0_0_#cbd5e1] aspect-[4/3] flex items-center justify-center">
              <div className="text-center px-6 text-slate-300 space-y-2">
                {isConnecting ? (
                  <LoaderCircle className="w-9 h-9 mx-auto animate-spin text-[#1cb0f6]" />
                ) : isDisconnected ? (
                  <CameraOff className="w-9 h-9 mx-auto text-amber-400" />
                ) : hasSession ? (
                  <Camera className="w-9 h-9 mx-auto text-[#2ed573]" />
                ) : (
                  <CameraOff className="w-9 h-9 mx-auto text-slate-400" />
                )}

                <p className="text-xs font-medium">
                  {isConnecting
                    ? "Menyalakan kamera dan menghubungkan model AI..."
                    : isDisconnected
                      ? "Koneksi kamera atau server terputus."
                      : isPaused
                        ? "Sesi dijeda."
                        : isReading
                          ? "Kamera dan deteksi AI aktif."
                          : "Kamera akan aktif saat sesi dimulai."}
                </p>
              </div>

              <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-[10px] font-display font-bold uppercase">
                  <span
                    className={`w-2 h-2 rounded-full ${isReading ? "bg-[#2ed573] animate-pulse" : "bg-slate-400"
                      }`}
                  />
                  {isReading ? "AI Aktif" : phaseLabel[sesi.phase]}
                </span>

                <button
                  type="button"
                  onClick={() => setFullscreen((value) => !value)}
                  className="w-8 h-8 rounded-lg bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900"
                  aria-label="Tampilkan detail status kamera"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>

              {fullscreen && (
                <div className="absolute inset-x-3 bottom-3 bg-slate-900/85 rounded-xl p-3 text-white text-xs">
                  Status deteksi: {stateLabel[sesi.state] ?? sesi.state}
                </div>
              )}
            </div>

            <p className="text-[11px] text-[#6e7881]">
              Kamera digunakan untuk mendeteksi status aktivitas membaca.
              Sistem tidak mengukur kecepatan membaca atau jarak buku.
            </p>
          </section>

          {/* Progress */}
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
                {elapsedMinutes} / {targetMinutes} Menit Aktif
              </span>
              <span className="text-[#e07800] font-display font-bold">
                Tersisa {remainingMinutes} mnt
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-[#eafaf1] p-3">
                <p className="text-[#166534] font-semibold">Membaca</p>
                <p className="text-[#121c28] font-display font-bold text-base">
                  {formatClock(sesi.readingS)}
                </p>
              </div>
              <div className="rounded-xl bg-[#fff8e1] p-3">
                <p className="text-[#925900] font-semibold">Tidak pasti</p>
                <p className="text-[#121c28] font-display font-bold text-base">
                  {formatClock(sesi.uncertainS)}
                </p>
              </div>
            </div>

            {/* Page verification */}
            <div className="bg-[#f0f6ff] border-2 border-[#dfe9fa] rounded-2xl p-4 text-center space-y-3">
              <p className="font-display text-[11px] font-bold uppercase tracking-wider text-[#3e4850]">
                Verifikasi Halaman Buku
              </p>

              <div className="flex items-center justify-center gap-5">
                <button
                  type="button"
                  onClick={() => changePage(-1)}
                  disabled={!hasSession || safeCurrentPage <= sessionStartPage}
                  aria-label="Kurangi halaman"
                  className="w-11 h-11 rounded-2xl tactile-btn-secondary flex items-center justify-center disabled:opacity-40"
                >
                  <Minus className="w-5 h-5" />
                </button>

                <div className="font-display font-bold text-2xl text-[#121c28] min-w-[110px]">
                  <span className="text-[#006590]">{safeCurrentPage}</span>
                  <span className="text-base text-[#6e7881]">
                    {" "}/ {bookPageCount}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => changePage(1)}
                  disabled={!hasSession || safeCurrentPage >= bookPageCount}
                  aria-label="Tambah halaman"
                  className="w-11 h-11 rounded-2xl tactile-btn-primary flex items-center justify-center disabled:opacity-40"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              <p className="text-[11px] text-[#6e7881]">
                {pagesRead} halaman dari awal sesi
              </p>
            </div>
          </section>

          {/* State dan error */}
          {(sesi.error || actionError) && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 space-y-2"
            >
              <p>{actionError ?? sesi.error}</p>

              {isDisconnected && (
                <button
                  type="button"
                  onClick={() => void handleResume()}
                  className="font-bold underline"
                >
                  Coba sambungkan kembali
                </button>
              )}
            </div>
          )}

          {isFailed && (
            <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4 space-y-2">
              <h3 className="font-display font-bold text-red-800">
                Batas peringatan tercapai
              </h3>
              <p className="text-xs text-red-700">
                Sesi dihentikan oleh sistem karena batas peringatan telah
                tercapai. Kamu masih dapat menyelesaikan pencatatan sesi.
              </p>
              <button
                type="button"
                onClick={() => void handleCheckProgress()}
                className="tactile-btn-primary rounded-xl px-4 py-2 text-xs font-bold"
              >
                Lihat Hasil Sesi
              </button>
            </div>
          )}

          {isWarning && (
            <div className="rounded-xl border-2 border-[#ffc800] bg-[#fff8e1] p-3 text-xs text-[#755b00]">
              <p className="font-display font-bold">
                Reading Not Detected
              </p>
              <p className="mt-1">
                {sesi.warningCause === "absent"
                  ? "Wajah tidak terdeteksi oleh kamera."
                  : "Aktivitas membaca belum terdeteksi. Pastikan buku berada dalam posisi yang terlihat."}
              </p>
            </div>
          )}

          {/* Finish CTA */}
          {hasSession && (
            <button
              type="button"
              onClick={() => void handleCheckProgress()}
              disabled={checkingProgress || isConnecting || isFinishing}
              className="w-full tactile-btn-primary rounded-2xl py-3.5 px-4 flex items-center justify-center gap-2 font-display font-bold text-sm uppercase tracking-wider disabled:opacity-50"
            >
              {checkingProgress ? (
                <LoaderCircle className="w-5 h-5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
              {checkingProgress ? "Memeriksa Progres..." : "Selesai Sesi Membaca"}
            </button>
          )}
        </main>

        {/* Warning Modal */}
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
                  Kamera belum mendeteksi aktivitas membaca. Pastikan wajah
                  dan buku berada dalam posisi yang sesuai.
                </p>
              </div>

              <div className="bg-[#f0f6ff] border-2 border-[#dfe9fa] rounded-2xl p-3.5 text-left space-y-2 text-xs text-[#3e4850]">
                <div className="flex items-center gap-2 font-semibold">
                  <Camera className="w-4 h-4 text-[#1cb0f6] shrink-0" />
                  <span>Periksa posisi kamera dan buku</span>
                </div>
                <div className="flex items-center gap-2 font-semibold">
                  <Sun className="w-4 h-4 text-[#ff9600] shrink-0" />
                  <span>Pastikan pencahayaan cukup</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleResume()}
                className="w-full tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm"
              >
                Lanjutkan Membaca
              </button>
            </div>
          </div>
        )}

        {/* Finish confirmation modal */}
        {showFinishModal && (
          <div className="fixed inset-0 z-50 bg-[#121c28]/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm tactile-card rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#121c28]">
                  Pemeriksaan Sesi
                </h2>
                <button
                  type="button"
                  onClick={() => setShowFinishModal(false)}
                  className="text-[#6e7881]"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {progressResult && (
                <>
                  <div className="rounded-xl bg-[#f0f6ff] p-3 space-y-2 text-xs">
                    <p className="font-bold text-[#121c28]">
                      Durasi aktif: {formatClock(progressResult.active_s)}
                      {" / "}
                      {formatClock(progressResult.target_s)}
                    </p>
                    <p className="font-bold text-[#121c28]">
                      Durasi membaca: {formatClock(progressResult.reading_s)}
                      {" / "}
                      {formatClock(progressResult.required_reading_s)}
                    </p>
                  </div>

                  <div
                    className={`rounded-xl p-3 text-xs ${progressResult.passed
                        ? "bg-[#eafaf1] text-[#166534]"
                        : "bg-[#fff8e1] text-[#755b00]"
                      }`}
                  >
                    <p className="font-bold">
                      {progressResult.passed
                        ? "Target sesi terpenuhi!"
                        : "Target sesi belum terpenuhi."}
                    </p>
                    <p className="mt-1">
                      {progressResult.passed
                        ? "Kamu dapat menyelesaikan sesi dan menyimpan hasilnya."
                        : "Kamu bisa melanjutkan membaca atau mengakhiri sesi tanpa memperoleh XP dan streak."}
                    </p>
                  </div>
                </>
              )}

              {actionError && (
                <p className="text-xs text-red-600">{actionError}</p>
              )}

              <button
                type="button"
                onClick={() => void handleFinishSession()}
                disabled={finishing}
                className="w-full tactile-btn-primary rounded-xl py-3 font-display font-bold text-sm disabled:opacity-50"
              >
                {finishing
                  ? "Menyimpan Hasil..."
                  : "Akhiri dan Simpan Sesi"}
              </button>

              {!isFailed && (
                <button
                  type="button"
                  onClick={() => void handleResume()}
                  disabled={finishing}
                  className="w-full tactile-btn-secondary rounded-xl py-2.5 font-display font-bold text-sm disabled:opacity-50"
                >
                  Lanjutkan Membaca
                </button>
              )}
            </div>
          </div>
        )}

        {/* Cancel confirmation modal */}
        {showCancelModal && (
          <div className="fixed inset-0 z-50 bg-[#121c28]/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm tactile-card rounded-3xl p-5 space-y-3">
              <h2 className="font-display font-bold text-lg text-[#121c28]">
                Batalkan Sesi?
              </h2>
              <p className="text-sm text-[#6e7881]">
                Sesi ini akan dibatalkan dan tidak dihitung sebagai sesi
                membaca yang selesai.
              </p>
              <button
                type="button"
                onClick={() => void handleCancelSession()}
                disabled={cancelling}
                className="w-full rounded-xl bg-red-600 text-white py-2.5 font-display font-bold text-sm disabled:opacity-50"
              >
                {cancelling ? "Membatalkan..." : "Ya, Batalkan Sesi"}
              </button>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={cancelling}
                className="w-full tactile-btn-secondary rounded-xl py-2.5 font-display font-bold text-sm"
              >
                Kembali
              </button>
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
