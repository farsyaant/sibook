
"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  Volume2,
  VolumeX,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import { ConfettiRain, WarningBadge } from "@/components/SessionEffects";
import {
  getShelf,
  getOpenSession,
  totalPages,
  useReadingSession,
  type UserBook,
  type ReadingSession,
  type SessionProgress,
} from "@/lib/sibook";
import {
  playTimerCompleteSound,
  playWarningSound,
  stopAllSounds,
  unlockAudio,
} from "@/lib/sound";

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
  const [showTimerDoneModal, setShowTimerDoneModal] = useState(false);
  const [showPageConfirmModal, setShowPageConfirmModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);

  const [pageInput, setPageInput] = useState("");
  const [pageInputError, setPageInputError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const prevPhaseRef = useRef(sesi.phase);
  const timerNotifiedSessionRef = useRef<string | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  const setVideoElementRef = useCallback(
    (element: HTMLVideoElement | null) => {
      localVideoRef.current = element;
      sesi.videoRef(element);
    },
    [sesi]
  );

  const [fullscreen, setFullscreen] = useState(false);
  const [ringLight, setRingLight] = useState(false);
  const [isLowLight, setIsLowLight] = useState(false);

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

  // Bersihkan seluruh audio ketika halaman ditutup.
  useEffect(() => {
    return () => {
      stopAllSounds();
    };
  }, []);

  // Hentikan audio yang tersisa jika sesi selesai atau gagal.
  useEffect(() => {
    if (sesi.phase === "completed" || sesi.phase === "failed") {
      stopAllSounds();
    }
  }, [sesi.phase]);

  // Deteksi pencahayaan redup secara lokal dari frame kamera untuk menyarankan Ring Light.
  useEffect(() => {
    if (!hasSession || isDisconnected || isFailed) {
      setIsLowLight(false);
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 24;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const checkBrightness = () => {
      const video = localVideoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let totalLuminance = 0;
      const pixelCount = data.length / 4;

      for (let i = 0; i < data.length; i += 4) {
        totalLuminance +=
          0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      }

      const avgLuminance = totalLuminance / pixelCount;
      setIsLowLight(avgLuminance < 65);
    };

    checkBrightness();
    const timer = window.setInterval(checkBrightness, 2000);
    return () => window.clearInterval(timer);
  }, [hasSession, isDisconnected, isFailed]);

  // Modal warning dan suara mengikuti status dari CV backend.
  // Suara hanya diputar satu kali ketika transisi masuk ke status warning baru.
  useEffect(() => {
    const enteredWarning =
      prevPhaseRef.current !== "warning" && sesi.phase === "warning";
    prevPhaseRef.current = sesi.phase;

    setShowWarningModal(sesi.phase === "warning");

    if (enteredWarning && soundEnabled) {
      playWarningSound();
    }
  }, [sesi.phase, soundEnabled]);

  // Pop-up dan suara satu kali saat timer mencapai target (tanpa menghentikan pemantauan).
  useEffect(() => {
    const sessionId = sesi.session?.id ?? null;
    if (!sessionId || !isReading || targetSeconds <= 0) return;
    if (elapsedS < targetSeconds) return;
    if (timerNotifiedSessionRef.current === sessionId) return;

    timerNotifiedSessionRef.current = sessionId;
    setShowTimerDoneModal(true);

    if (soundEnabled) {
      playTimerCompleteSound();
    }
  }, [elapsedS, isReading, sesi.session?.id, soundEnabled, targetSeconds]);

  // Mulai sesi baru melalui controller.
  async function handleStart() {
    if (!selectedBook || !canStart) return;

    unlockAudio();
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

    unlockAudio();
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
    unlockAudio();
    setActionError(null);
    setShowWarningModal(false);
    setShowTimerDoneModal(false);
    setShowPageConfirmModal(false);
    setShowFinishModal(false);
    setProgressResult(null);

    await sesi.resume();

    if (sesi.error) setActionError(sesi.error);
  }

  // Membuka pop-up konfirmasi halaman terakhir sebelum memeriksa kelulusan sesi.
  function openPageConfirmModal() {
    if (!hasSession || checkingProgress || isConnecting || isFinishing) return;

    setShowTimerDoneModal(false);
    setPageInput(String(safeCurrentPage));
    setPageInputError(null);
    setActionError(null);
    setShowPageConfirmModal(true);
  }

  // Memvalidasi halaman terakhir lalu memeriksa kelayakan sesi ke backend.
  async function handleConfirmPageAndCheck() {
    if (!hasSession || checkingProgress) return;

    const trimmed = pageInput.trim();
    const parsed = Number(trimmed);

    if (!trimmed || !Number.isInteger(parsed)) {
      setPageInputError("Masukkan nomor halaman yang valid (bilangan bulat).");
      return;
    }

    if (parsed < sessionStartPage) {
      setPageInputError(
        `Nomor halaman tidak boleh lebih kecil dari halaman terakhir yang tersimpan (${sessionStartPage}).`
      );
      return;
    }

    if (bookPageCount > 0 && parsed > bookPageCount) {
      setPageInputError(
        `Nomor halaman tidak boleh melebihi total halaman buku (${bookPageCount}).`
      );
      return;
    }

    setPageInputError(null);
    setCurrentPage(parsed);
    setShowPageConfirmModal(false);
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

      // Jika target sudah terpenuhi, langsung simpan dan arahkan ke halaman selesai.
      if (result.passed) {
        const finished = await sesi.finish(parsed);
        if (!finished) {
          setActionError(
            sesi.error ?? "Sesi belum berhasil disimpan. Silakan coba lagi."
          );
          return;
        }
        stopAllSounds();
        router.replace(
          `/session/done?sessionId=${encodeURIComponent(finished.id)}`
        );
        return;
      }

      // Jika target belum terpenuhi, tampilkan pop-up pengingat.
      setProgressResult(result);
      setShowFinishModal(true);
    } finally {
      setCheckingProgress(false);
    }
  }

  // Memeriksa kelayakan sesi sebelum menyelesaikannya (dipakai juga saat batas peringatan tercapai).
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

      stopAllSounds();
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

      stopAllSounds();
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
          ref={setVideoElementRef}
          autoPlay
          playsInline
          muted
          className="fixed w-px h-px opacity-0 pointer-events-none"
          aria-hidden="true"
        />

        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b-2 border-[#e2e8f0] px-4 sm:px-6 py-3">
          <div className="max-w-2xl mx-auto flex items-center justify-between">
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) unlockAudio();
                  else stopAllSounds();
                }}
                aria-label={
                  soundEnabled
                    ? "Matikan suara notifikasi"
                    : "Nyalakan suara notifikasi"
                }
                title={
                  soundEnabled ? "Suara notifikasi aktif" : "Suara notifikasi mati"
                }
                className={`w-9 h-9 rounded-xl tactile-btn-secondary flex items-center justify-center ${
                  soundEnabled ? "text-[#1cb0f6]" : "text-[#94a3b8]"
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </button>

              <Link
                href="/profile"
                aria-label="Profil"
                className="w-9 h-9 rounded-full bg-[#006590] text-white flex items-center justify-center border-2 border-[#004c6e]"
              >
                <User className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </header>

        <main className="max-w-2xl mx-auto px-4 sm:px-6 py-5 space-y-4">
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
                  onClick={openPageConfirmModal}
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
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm text-[#121c28] flex items-center gap-1.5">
                <Video className="w-4 h-4 text-[#1cb0f6]" />
                Kamera CV Deteksi Buku
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRingLight((value) => !value)}
                  aria-pressed={ringLight}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border-2 text-[10px] font-display font-bold uppercase transition cursor-pointer ${
                    ringLight
                      ? "bg-[#fff8e1] border-[#ffc800] text-[#925900] shadow-[0_2px_0_0_#e6a800]"
                      : "bg-white border-[#e2e8f0] text-[#6e7881] hover:text-[#121c28]"
                  }`}
                >
                  <Sun
                    className={`w-3 h-3 ${
                      ringLight ? "text-[#ff9600] fill-[#ffc800]" : ""
                    }`}
                  />
                  {ringLight ? "Ring Light Aktif" : "Ring Light"}
                </button>
                <span className="text-[10px] font-display font-bold text-[#006590]">
                  WAJIB AKTIF
                </span>
              </div>
            </div>

            <div
              className={`relative rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center transition-all ${
                ringLight
                  ? "bg-[#1e293b] border-[10px] border-[#fffef7] ring-4 ring-[#fff4cc] shadow-[0_0_45px_12px_rgba(255,250,230,0.95),inset_0_0_28px_rgba(255,252,240,0.85)]"
                  : "bg-[#1e293b] border-2 border-[#cbd5e1] shadow-[0_3px_0_0_#cbd5e1]"
              }`}
            >
              {ringLight && (
                <div
                  className="pointer-events-none absolute inset-2 rounded-xl border-4 border-[#fffdf5]/90 shadow-[0_0_24px_rgba(255,253,240,0.9)]"
                  aria-hidden="true"
                />
              )}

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

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRingLight((value) => !value)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                      ringLight
                        ? "bg-[#ffc800] text-[#121c28]"
                        : "bg-slate-900/75 text-white hover:bg-slate-900"
                    }`}
                    aria-label={
                      ringLight ? "Matikan Ring Light" : "Aktifkan Ring Light"
                    }
                    title={
                      ringLight ? "Matikan Ring Light" : "Aktifkan Ring Light"
                    }
                  >
                    <Sun className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setFullscreen((value) => !value)}
                    className="w-8 h-8 rounded-lg bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900"
                    aria-label="Tampilkan detail status kamera"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isLowLight && !ringLight && (
                <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-xl bg-slate-900/90 border border-[#ffc800]/60 px-3 py-2 text-white text-xs">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Sun className="w-4 h-4 text-[#ffc800] shrink-0" />
                    Ruangan terlihat redup
                  </span>
                  <button
                    type="button"
                    onClick={() => setRingLight(true)}
                    className="shrink-0 rounded-lg bg-[#ffc800] text-[#121c28] px-2.5 py-1 text-[11px] font-display font-bold"
                  >
                    Nyalakan Ring Light
                  </button>
                </div>
              )}

              {fullscreen && !(isLowLight && !ringLight) && (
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
                Membaca Tidak Terdeteksi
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
              onClick={openPageConfirmModal}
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
              <WarningBadge />

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#fff4cc] border border-[#ffc800] text-[#925900] text-[11px] font-display font-bold uppercase">
                  Peringatan {sesi.warningCount}/{sesi.maxWarnings}
                </span>
                <h2 className="font-display font-bold text-lg text-[#121c28]">
                  Membaca Tidak Terdeteksi
                </h2>
                <p className="text-xs sm:text-sm text-[#6e7881] leading-relaxed">
                  {sesi.warningCause === "absent"
                    ? "Wajah tidak terdeteksi oleh kamera. Pastikan posisi duduk dan buku berada di dalam frame."
                    : "Kamera tidak mendeteksi buku atau aktivitas membacamu. Pastikan buku berada di dalam frame dan pencahayaan cukup."}
                </p>
              </div>

              <div className="bg-[#f0f6ff] border-2 border-[#dfe9fa] rounded-2xl p-3.5 text-left space-y-2 text-xs text-[#3e4850]">
                <div className="flex items-center gap-2 font-semibold">
                  <Camera className="w-4 h-4 text-[#1cb0f6] shrink-0" />
                  <span>Arahkan kamera ke halaman buku</span>
                </div>
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span className="flex items-center gap-2">
                    <Sun className="w-4 h-4 text-[#ff9600] shrink-0" />
                    <span>Aktifkan Ring Light jika ruangan redup</span>
                  </span>
                  {!ringLight && (
                    <button
                      type="button"
                      onClick={() => setRingLight(true)}
                      className="shrink-0 rounded-lg bg-[#ffc800] text-[#121c28] px-2.5 py-1 text-[11px] font-display font-bold cursor-pointer"
                    >
                      Aktifkan
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleResume()}
                  className="w-full tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm"
                >
                  Lanjutkan Membaca
                </button>
                <button
                  type="button"
                  onClick={() => setShowWarningModal(false)}
                  className="w-full tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm"
                >
                  Jeda Sesi
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Timer Complete Modal */}
        {showTimerDoneModal && (
          <div className="fixed inset-0 z-50 bg-[#121c28]/70 backdrop-blur-xs flex items-center justify-center p-4">
            <ConfettiRain />
            <div className="relative z-50 w-full max-w-sm tactile-card rounded-3xl p-6 text-center space-y-4">
              <div className="space-y-1.5">
                <h2 className="font-display font-bold text-lg text-[#121c28]">
                  Target Waktu Tercapai!
                </h2>
                <p className="text-xs sm:text-sm text-[#6e7881] leading-relaxed">
                  Selamat! Kamu sudah mencapai target membaca{" "}
                  <span className="font-bold text-[#121c28]">
                    {targetMinutes} menit
                  </span>
                  . Pilih untuk menyelesaikan sesi atau lanjut membaca.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={openPageConfirmModal}
                  className="w-full tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm"
                >
                  Selesaikan Sesi
                </button>
                <button
                  type="button"
                  onClick={() => setShowTimerDoneModal(false)}
                  className="w-full tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm"
                >
                  Lanjut Membaca
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Last Page Confirmation Modal */}
        {showPageConfirmModal && (
          <div className="fixed inset-0 z-50 bg-[#121c28]/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm tactile-card rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#121c28]">
                  Konfirmasi Halaman Terakhir
                </h2>
                <button
                  type="button"
                  onClick={() => setShowPageConfirmModal(false)}
                  className="text-[#6e7881]"
                  aria-label="Kembali"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs sm:text-sm text-[#6e7881] leading-relaxed">
                Pastikan nomor halaman terakhir yang berhasil kamu baca pada{" "}
                <span className="font-bold text-[#121c28]">
                  {activeBook?.book.title ?? "buku ini"}
                </span>
                .
              </p>

              <div className="space-y-2">
                <label
                  htmlFor="confirm-end-page"
                  className="block font-display text-[11px] font-bold uppercase tracking-wider text-[#3e4850]"
                >
                  Halaman Terakhir
                </label>
                <input
                  id="confirm-end-page"
                  type="number"
                  inputMode="numeric"
                  min={sessionStartPage}
                  max={bookPageCount > 0 ? bookPageCount : undefined}
                  value={pageInput}
                  onChange={(e) => {
                    setPageInput(e.target.value);
                    setPageInputError(null);
                  }}
                  className="w-full rounded-2xl bg-[#f7f9fc] border-2 border-[#e2e8f0] px-4 py-3 font-display font-bold text-lg text-[#121c28] text-center focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
                />
                <p className="text-[11px] text-[#6e7881]">
                  Minimal halaman {sessionStartPage}
                  {bookPageCount > 0 ? ` dari ${bookPageCount} halaman` : ""}
                </p>
                {pageInputError && (
                  <p role="alert" className="text-xs font-semibold text-red-600">
                    {pageInputError}
                  </p>
                )}
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleConfirmPageAndCheck()}
                  disabled={checkingProgress}
                  className="w-full tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm disabled:opacity-50"
                >
                  {checkingProgress
                    ? "Memeriksa Progres..."
                    : "Konfirmasi dan Selesaikan"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPageConfirmModal(false)}
                  disabled={checkingProgress}
                  className="w-full tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm disabled:opacity-50"
                >
                  Kembali
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Target Belum Terpenuhi Modal */}
        {showFinishModal && (
          <div className="fixed inset-0 z-50 bg-[#121c28]/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm tactile-card rounded-3xl p-6 text-center space-y-4">
              <WarningBadge />

              <div className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#121c28]">
                  Target sesi belum terpenuhi.
                </h2>
                {progressResult && (
                  <p className="text-sm font-display font-bold text-[#e07800]">
                    {progressResult.target_s > progressResult.active_s
                      ? `Ayo, sisa ${Math.max(
                          1,
                          Math.ceil(
                            (progressResult.target_s -
                              progressResult.active_s) /
                              60
                          )
                        )} menit lagi!`
                      : "Ayo sedikit lagi untuk mencapai target membaca!"}
                  </p>
                )}
                <p className="text-xs sm:text-sm text-[#6e7881] leading-relaxed">
                  Kamu bisa melanjutkan membaca atau mengakhiri sesi tanpa
                  memperoleh XP dan streak.
                </p>
              </div>

              {actionError && (
                <p className="text-xs text-red-600">{actionError}</p>
              )}

              <div className="space-y-2.5 pt-1">
                {!isFailed && (
                  <button
                    type="button"
                    onClick={() => void handleResume()}
                    disabled={finishing}
                    className="w-full tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm disabled:opacity-50"
                  >
                    Lanjutkan Membaca
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleFinishSession()}
                  disabled={finishing}
                  className="w-full tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm disabled:opacity-50"
                >
                  {finishing
                    ? "Menyimpan Hasil..."
                    : "Akhiri Tanpa XP & Streak"}
                </button>
              </div>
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
