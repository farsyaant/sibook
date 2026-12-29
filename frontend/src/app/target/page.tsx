
"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Eye,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import {
  cancelSession,
  getOpenSession,
  getShelf,
  totalPages,
  type ReadingSession,
  type UserBook,
} from "@/lib/sibook";

const SESSION_MODES = [
  { key: "santai", label: "SANTAI", minutes: 15, xp: 15, recommended: false },
  { key: "fokus", label: "FOKUS", minutes: 25, xp: 30, recommended: true },
  { key: "marathon", label: "MARATHON", minutes: 45, xp: 60, recommended: false },
];

function TargetInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedBookId = searchParams.get("bookId");

  const [books, setBooks] = useState<UserBook[]>([]);
  const [openSession, setOpenSession] = useState<ReadingSession | null>(null);

  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [showBookPicker, setShowBookPicker] = useState(false);
  const [selectedMode, setSelectedMode] = useState("fokus");
  const [targetPages, setTargetPages] = useState(20);
  const [cameraConsent, setCameraConsent] = useState(false);

  // Memuat rak buku dan sesi yang masih terbuka.
  const loadShelf = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [shelfData, activeSession] = await Promise.all([
        getShelf(),
        getOpenSession(),
      ]);

      setBooks(shelfData);
      setOpenSession(activeSession);
    } catch (err) {
      console.error("Gagal memuat data target sesi:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Rak buku atau sesi aktif gagal dimuat. Periksa koneksi internet lalu coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShelf();
  }, [loadShelf]);

  // Hanya buku yang belum selesai dibaca yang dapat dipilih.
  const selectableBooks = useMemo(
    () => books.filter((book) => book.status !== "completed"),
    [books]
  );

  // Mengambil informasi buku dari sesi yang masih terbuka.
  const openSessionBook = useMemo(
    () =>
      openSession
        ? books.find((book) => book.id === openSession.user_book_id) ?? null
        : null,
    [books, openSession]
  );

  // Menentukan buku yang sedang dipilih.
  useEffect(() => {
    if (loading || error) return;

    const requested = requestedBookId
      ? selectableBooks.find((book) => book.id === requestedBookId)
      : undefined;

    setSelectedBookId((current) => {
      if (requested) return requested.id;

      if (
        current &&
        selectableBooks.some((book) => book.id === current)
      ) {
        return current;
      }

      return selectableBooks[0]?.id ?? null;
    });
  }, [error, loading, requestedBookId, selectableBooks]);

  const selectedBook =
    selectableBooks.find((book) => book.id === selectedBookId) ?? null;

  const activeMode =
    SESSION_MODES.find((mode) => mode.key === selectedMode) ??
    SESSION_MODES[1];

  const pageCount = selectedBook ? totalPages(selectedBook) : 0;
  const currentPage = selectedBook?.current_page ?? 0;

  const remainingPages = selectedBook
    ? Math.max(0, pageCount - currentPage)
    : 0;

  const pct =
    pageCount > 0
      ? Math.min(
        100,
        Math.max(0, Math.round((currentPage / pageCount) * 100))
      )
      : 0;

  const effectiveTargetPages = Math.min(
    Math.max(1, targetPages),
    Math.max(1, remainingPages)
  );

  const targetEndPage = selectedBook
    ? Math.min(pageCount, currentPage + effectiveTargetPages)
    : 0;

  // Menyesuaikan target halaman ketika buku yang dipilih berubah.
  useEffect(() => {
    if (remainingPages > 0) {
      setTargetPages((current) =>
        Math.min(Math.max(1, current), remainingPages)
      );
    }
  }, [remainingPages, selectedBookId]);

  // Membatalkan sesi yang masih terbuka.
  async function handleCancelOpenSession() {
    if (!openSession || cancelling) return;

    setCancelling(true);
    setCancelError(null);

    try {
      await cancelSession(openSession.id);

      setConfirmingCancel(false);
      await loadShelf();
    } catch (err) {
      setCancelError(
        err instanceof Error
          ? err.message
          : "Sesi gagal dibatalkan. Silakan coba lagi."
      );
    } finally {
      setCancelling(false);
    }
  }

  // Memulai sesi baru hanya jika tidak ada sesi yang masih terbuka.
  function handleStart() {
    if (!selectedBook || remainingPages <= 0 || openSession || !cameraConsent) return;

    const params = new URLSearchParams({
      bookId: selectedBook.id,
      targetMinutes: String(activeMode.minutes),
      targetPages: String(effectiveTargetPages),
    });

    router.push(`/session/cam?${params.toString()}`);
  }

  // Panel informasi sesi yang masih terbuka.
  const openSessionPanel = openSession ? (
    <section className="rounded-2xl p-4 bg-[#fff8e1] border-2 border-[#ffc800] text-[#755b00] space-y-3">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-[#ff9600] shrink-0 mt-0.5" />

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-display font-bold text-sm text-[#121c28]">
              Ada sesi membaca yang masih terbuka
            </h2>

            <span className="px-2 py-0.5 rounded-full bg-white border border-[#ffc800] text-[10px] font-display font-bold uppercase">
              {openSession.status === "paused" ? "Dijeda" : "Aktif"}
            </span>
          </div>

          <p className="text-xs font-bold text-[#121c28]">
            {openSessionBook
              ? openSessionBook.book.title
              : "Buku tidak ditemukan di rak"}
          </p>

          <p className="text-xs">
            Target waktu: {openSession.target_minutes} menit
            {" • "}
            Target halaman: {openSession.target_pages ?? "Belum ditentukan"}
          </p>
        </div>
      </div>

      {cancelError && (
        <p role="alert" className="text-xs font-semibold text-red-700">
          {cancelError}
        </p>
      )}

      {confirmingCancel ? (
        <div className="rounded-xl p-3 bg-white border border-[#ffb3ae] space-y-2">
          <p className="text-xs font-semibold text-[#93000a]">
            Yakin ingin membatalkan sesi ini?
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={cancelling}
              onClick={() => void handleCancelOpenSession()}
              className="rounded-xl px-3 py-1.5 bg-[#e11d48] text-white text-xs font-display font-bold disabled:opacity-60"
            >
              {cancelling ? "Membatalkan..." : "Ya, Batalkan"}
            </button>

            <button
              type="button"
              disabled={cancelling}
              onClick={() => {
                setConfirmingCancel(false);
                setCancelError(null);
              }}
              className="tactile-btn-secondary rounded-xl px-3 py-1.5 text-xs font-display font-bold disabled:opacity-60"
            >
              Kembali
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/session/cam?bookId=${encodeURIComponent(openSession.user_book_id)}`}
            className="tactile-btn-primary rounded-xl px-3.5 py-2 text-xs font-display font-bold"
          >
            Lanjutkan Sesi
          </Link>
          <button
            type="button"
            onClick={() => {
              setCancelError(null);
              setConfirmingCancel(true);
            }}
            className="tactile-btn-secondary rounded-xl px-3.5 py-2 text-xs font-display font-bold text-[#93000a]"
          >
            Batalkan Sesi
          </button>
        </div>
      )}
    </section>
  ) : null;

  // Tampilan loading.
  if (loading) {
    return (
      <AppShell>
        <div className="space-y-5 animate-pulse">
          <div className="h-8 w-72 rounded-lg bg-[#e2e8f0]" />
          <div className="tactile-card h-20 rounded-2xl bg-[#f1f5f9]" />
          <div className="tactile-card h-28 rounded-2xl bg-[#f1f5f9]" />

          <div className="grid grid-cols-3 gap-2.5">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl bg-[#e2e8f0]"
              />
            ))}
          </div>
        </div>
      </AppShell>
    );
  }

  // Tampilan error.
  if (error) {
    return (
      <AppShell>
        <div className="tactile-card rounded-2xl p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />

          <h1 className="font-display text-lg font-bold text-[#121c28]">
            Rak buku belum bisa dimuat
          </h1>

          <p className="text-sm text-[#6e7881]">{error}</p>

          <button
            type="button"
            onClick={() => void loadShelf()}
            className="inline-flex items-center justify-center gap-2 tactile-btn-primary rounded-xl px-4 py-2.5 text-sm font-display font-bold cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Coba Lagi
          </button>
        </div>
      </AppShell>
    );
  }

  // Tampilan ketika tidak ada buku yang bisa dipilih.
  if (!selectedBook || selectableBooks.length === 0) {
    return (
      <AppShell>
        <div className="space-y-5">
          <h1 className="font-display text-2xl font-bold text-[#121c28]">
            Siap Memulai Sesi Membaca?
          </h1>

          {openSessionPanel}

          <div className="tactile-card rounded-2xl p-6 text-center space-y-3">
            <BookOpen className="w-9 h-9 text-[#1cb0f6] mx-auto" />

            <h2 className="font-display text-lg font-bold text-[#121c28]">
              Belum ada buku yang bisa dibaca
            </h2>

            <p className="text-sm text-[#6e7881]">
              Tambahkan buku ke rak atau pilih buku yang belum selesai dibaca
              untuk memulai sesi.
            </p>

            <Link
              href="/library"
              className="inline-flex items-center justify-center gap-1 tactile-btn-primary rounded-xl px-4 py-2.5 text-sm font-display font-bold"
            >
              Buka Rak Buku
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="font-display text-2xl font-bold text-[#121c28]">
          Siap Memulai Sesi Membaca?
        </h1>

        {/* Panel sesi terbuka */}
        {openSessionPanel}

        {/* Mascot */}
        <div className="tactile-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#fff4cc] border-2 border-[#ffc800] flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6 text-[#ff9600]" />
          </div>

          <div>
            <p className="font-display text-[11px] font-bold uppercase tracking-wider text-[#1cb0f6]">
              Pip Si Teman Membaca
            </p>

            <p className="text-xs sm:text-sm text-[#3e4850] mt-0.5 leading-snug">
              “Pilih buku dan tentukan target fokusmu hari ini! Aku akan
              temani setiap halamannya!”
            </p>
          </div>
        </div>

        {/* Buku yang dipilih */}
        <div className="space-y-2">
          <div className="tactile-card rounded-2xl p-4 flex items-center gap-3.5">
            <BookCoverThumb
              title={selectedBook.book.title}
              coverUrl={selectedBook.book.cover_url}
            />

            <div className="flex-1 min-w-0">
              <h2 className="font-display font-bold text-base text-[#121c28] truncate">
                {selectedBook.book.title}
              </h2>

              <p className="text-xs text-[#6e7881] truncate">
                {selectedBook.book.author} • Hal. {currentPage} / {pageCount}
              </p>

              <div className="w-full h-2 bg-[#e2e8f0] rounded-full mt-2 overflow-hidden">
                <div
                  className="h-full bg-[#2ed573] rounded-full"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex justify-between text-[11px] font-semibold text-[#6e7881] mt-1">
                <span>Progres Membaca</span>
                <span className="text-[#121c28]">{pct}%</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowBookPicker((value) => !value)}
              className="text-xs font-display font-bold text-[#006590] hover:underline cursor-pointer"
            >
              {showBookPicker ? "Tutup Pilihan Buku" : "Ganti Buku"}
            </button>

            <Link
              href="/library"
              className="inline-flex items-center gap-0.5 text-xs font-display font-bold text-[#1cb0f6] hover:underline"
            >
              Lihat Rak Saya ({books.length})
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {showBookPicker && (
            <div className="tactile-card rounded-2xl p-3 space-y-2">
              {selectableBooks.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => {
                    setSelectedBookId(book.id);
                    setShowBookPicker(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 cursor-pointer ${book.id === selectedBookId
                      ? "bg-[#ebf8ff] text-[#006590]"
                      : "hover:bg-[#f7f9fc] text-[#3e4850]"
                    }`}
                >
                  <span className="min-w-0 truncate">
                    {book.book.title} — {book.book.author}
                  </span>

                  <span className="shrink-0">
                    Hal. {book.current_page}/{totalPages(book)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Target sesi */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#121c28] flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#1cb0f6]" />
              Tentukan Target Sesi
            </h2>

            <span className="text-[11px] font-display font-bold text-[#ff9600]">
              Pomodoro & Bonus XP
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {SESSION_MODES.map((mode) => {
              const active = mode.key === selectedMode;

              return (
                <button
                  key={mode.key}
                  type="button"
                  onClick={() => setSelectedMode(mode.key)}
                  className={`relative rounded-2xl p-3.5 text-center border-2 transition-all cursor-pointer ${active
                      ? "bg-[#ebf8ff] border-[#1cb0f6] shadow-[0_3px_0_0_#1899d6]"
                      : "bg-white border-[#e2e8f0] shadow-[0_3px_0_0_#cbd5e1] hover:bg-[#f8f9ff]"
                    }`}
                >
                  {mode.recommended && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#1cb0f6] text-white text-[9px] font-display font-bold tracking-wider uppercase whitespace-nowrap">
                      Rekomendasi
                    </span>
                  )}

                  <span className="block font-display text-[11px] font-bold text-[#6e7881] mt-1">
                    {mode.label}
                  </span>

                  <span className="block font-display text-lg font-bold text-[#121c28] mt-0.5">
                    {mode.minutes} Mnt
                  </span>

                  <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#fff8e1] text-[#b45309] text-[10px] font-display font-bold">
                    +{mode.xp} XP
                  </span>
                </button>
              );
            })}
          </div>

          {/* Target halaman */}
          <div className="tactile-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#f5effd] text-[#a55eea] flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>

              <div>
                <p className="font-display text-xs font-bold text-[#121c28]">
                  Target:
                </p>

                <p className="text-xs text-[#6e7881]">
                  Selesaikan hal. {currentPage} → {targetEndPage}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setTargetPages((pages) => Math.max(1, pages - 5))
                }
                disabled={effectiveTargetPages <= 1}
                className="w-8 h-8 rounded-full tactile-btn-secondary flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Kurangi target halaman"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <span className="font-display font-bold text-sm text-[#121c28] min-w-[54px] text-center">
                {effectiveTargetPages} Hal
              </span>

              <button
                type="button"
                onClick={() =>
                  setTargetPages((pages) =>
                    Math.min(remainingPages, pages + 5)
                  )
                }
                disabled={effectiveTargetPages >= remainingPages}
                className="w-8 h-8 rounded-full tactile-btn-primary flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Tambah target halaman"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[#6e7881] text-right">
            Sisa {remainingPages} halaman sampai buku selesai.
          </p>
        </section>

        {/* Persetujuan kamera */}
        <section className="space-y-2">
          <h3 className="font-display text-xs sm:text-sm font-bold text-[#121c28]">
            Verifikasi Kamera
          </h3>

          <div className="tactile-card rounded-2xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#ebf8ff] text-[#1cb0f6] flex items-center justify-center shrink-0">
                <Eye className="w-4 h-4" />
              </div>

              <div className="text-xs text-[#3e4850] leading-relaxed space-y-1">
                <p>
                  Setiap sesi memakai kamera untuk memastikan kamu benar-benar
                  membaca. Pastikan <strong>wajah dan bukumu</strong> terlihat.
                </p>
                <p>Gambar diproses saat sesi berjalan dan tidak disimpan.</p>
                <p>
                  Tidak ingin memakai kamera? Kamu tetap bisa{" "}
                  <Link href="/library" className="font-bold text-[#006590] underline">
                    memperbarui halaman di Rak Buku
                  </Link>
                  , tanpa XP dan streak.
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-bold text-[#121c28] cursor-pointer">
              <input
                type="checkbox"
                checked={cameraConsent}
                onChange={(e) => setCameraConsent(e.target.checked)}
                className="w-4 h-4 accent-[#1cb0f6] shrink-0"
              />
              Saya setuju kamera menyala selama sesi membaca.
            </label>
          </div>
        </section>

        {/* Tombol mulai sesi */}
        <button
          type="button"
          onClick={handleStart}
          disabled={remainingPages <= 0 || openSession !== null || !cameraConsent}
          className="w-full tactile-btn-primary rounded-xl py-3.5 px-4 font-display font-bold text-sm uppercase tracking-wider cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {openSession
            ? "Selesaikan Sesi Sebelumnya"
            : cameraConsent
              ? "Baca Sekarang"
              : "Setujui Kamera Dulu"}
        </button>
      </div>
    </AppShell>
  );
}

export default function TargetPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="p-6 text-sm text-[#6e7881]">
            Memuat target sesi...
          </div>
        </AppShell>
      }
    >
      <TargetInner />
    </Suspense>
  );
}
