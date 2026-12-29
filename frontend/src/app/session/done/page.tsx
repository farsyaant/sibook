"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Check,
  Clock,
  Flame,
  GraduationCap,
  NotebookPen,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import {
  getSession,
  getShelf,
  getMyStats,
  getSettings,
  getReflections,
  saveReflection,
  countWords,
  totalPages,
} from "@/lib/sibook";

const DAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function DoneInner() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("sessionId");

  const [session, setSession] = useState<Awaited<
    ReturnType<typeof getSession>
  > | null>(null);
  const [book, setBook] = useState<
    Awaited<ReturnType<typeof getShelf>>[number] | null
  >(null);
  const [stats, setStats] = useState<Awaited<
    ReturnType<typeof getMyStats>
  > | null>(null);
  const [settings, setSettings] = useState<Awaited<
    ReturnType<typeof getSettings>
  > | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showNoteModal, setShowNoteModal] = useState(false);
  const [reflectionText, setReflectionText] = useState("");
  const [savedReflection, setSavedReflection] = useState<string | null>(null);
  const [savingReflection, setSavingReflection] = useState(false);
  const [reflectionError, setReflectionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadSessionData() {
      if (!sessionId) {
        setError("ID sesi tidak ditemukan. Silakan kembali ke halaman utama.");
        setLoading(false);
        return;
      }

      try {
        const [sessionData, shelfData, statsData, settingsData] =
          await Promise.all([
            getSession(sessionId),
            getShelf(),
            getMyStats(),
            getSettings(),
          ]);

        if (cancelled) return;

        setSession(sessionData);
        setStats(statsData);
        setSettings(settingsData);

        const matchingBook =
          shelfData.find((item) => item.id === sessionData.user_book_id) ?? null;

        setBook(matchingBook);

        const reflections = await getReflections(sessionData.user_book_id);

        if (cancelled) return;

        const existingReflection = reflections.find(
          (reflection) => reflection.session_id === sessionData.id
        );

        if (existingReflection) {
          setSavedReflection(existingReflection.content);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Gagal memuat ringkasan sesi:", err);
          setError(
            "Ringkasan sesi gagal dimuat. Periksa koneksi dan coba buka halaman ini kembali."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadSessionData();

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  async function handleSaveReflection(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!session || !settings || !reflectionText.trim()) return;

    const words = countWords(reflectionText);

    if (words < settings.reflection_min_words) {
      setReflectionError(
        `Refleksi minimal ${settings.reflection_min_words} kata. Saat ini baru ${words} kata.`
      );
      return;
    }

    if (savedReflection) {
      setReflectionError("Refleksi untuk sesi ini sudah pernah disimpan.");
      return;
    }

    setSavingReflection(true);
    setReflectionError(null);

    try {
      await saveReflection({
        userBookId: session.user_book_id,
        sessionId: session.id,
        content: reflectionText.trim(),
        pageReference: session.end_page ?? undefined,
      });

      setSavedReflection(reflectionText.trim());
      setReflectionText("");
      setShowNoteModal(false);

      // Perbarui streak dan statistik setelah refleksi berhasil disimpan.
      const updatedStats = await getMyStats();
      setStats(updatedStats);
    } catch (err) {
      console.error("Gagal menyimpan refleksi:", err);
      setReflectionError(
        "Refleksi gagal disimpan. Coba lagi. Jika refleksi sudah tersimpan, muat ulang halaman."
      );
    } finally {
      setSavingReflection(false);
    }
  }

  if (loading) {
    return (
      <AppShell hideChrome>
        <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center text-sm text-[#6e7881]">
          Memuat ringkasan sesi...
        </div>
      </AppShell>
    );
  }

  if (error || !session) {
    return (
      <AppShell hideChrome>
        <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center px-4">
          <div className="tactile-card rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#fff1f0] text-[#e05252] flex items-center justify-center mx-auto">
              <X className="w-6 h-6" />
            </div>
            <h1 className="font-display font-bold text-lg text-[#121c28]">
              Ringkasan Tidak Tersedia
            </h1>
            <p className="text-sm text-[#6e7881]">{error}</p>
            <Link
              href="/"
              className="block w-full text-center tactile-btn-primary rounded-xl py-3 px-4 font-display font-bold text-sm"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const isPassed = session.status === "completed" && session.passed;
  const isFailed = session.status === "failed";
  const isCompleted = session.status === "completed";

  const durationMin = Math.round(session.active_s / 60);
  const pagesDelta =
    session.end_page === null
      ? 0
      : Math.max(0, session.end_page - session.start_page);

  const currentPage =
    book?.current_page ?? session.end_page ?? session.start_page;
  const bookTotalPages = book ? totalPages(book) : 0;

  const progressPct =
    bookTotalPages > 0
      ? Math.min(100, Math.round((currentPage / bookTotalPages) * 100))
      : 0;

  const wordCount = countWords(reflectionText);

  const reflectionDeadline = session.ended_at
    ? new Date(session.ended_at).getTime() +
    (settings?.reflection_window_hours ?? 24) * 60 * 60 * 1000
    : 0;

  const withinReflectionWindow =
    reflectionDeadline > 0 && Date.now() <= reflectionDeadline;

  const canAddReflection =
    isPassed &&
    !savedReflection &&
    withinReflectionWindow &&
    !!settings;

  const statusTitle = isPassed
    ? "Sesi Membaca Selesai!"
    : isFailed
      ? "Sesi Belum Berhasil"
      : "Target Sesi Belum Tercapai";

  const statusDescription = isPassed
    ? "Bagus! Kamu berhasil menyelesaikan target sesi membaca."
    : isFailed
      ? "Sesi berhenti karena peringatan melebihi batas. Sesi ini tidak mendapat XP dan streak, tetapi kamu boleh mencoba lagi hari ini."
      : "Sesi sudah berakhir, tetapi target membaca belum terpenuhi.";

  return (
    <AppShell hideChrome>
      <div className="min-h-screen bg-[#f7f9fc] py-5 px-4">
        <div className="max-w-md mx-auto space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="w-9" />
            <h1 className="font-display font-bold text-base text-[#121c28]">
              Ringkasan Sesi
            </h1>
            <Link
              href="/"
              aria-label="Tutup"
              className="w-9 h-9 rounded-xl tactile-btn-secondary flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </Link>
          </div>

          {/* Session Result Hero */}
          <div className="text-center space-y-2 py-2">
            <div className="relative w-20 h-20 flex items-center justify-center mx-auto">
              <div
                className={`w-16 h-16 rounded-full border-4 flex items-center justify-center ${isPassed
                    ? "bg-[#ebf8ff] border-[#c8e6ff]"
                    : "bg-[#fff4e5] border-[#ffe0b2]"
                  }`}
              >
                <div
                  className={`w-11 h-11 rounded-full text-white flex items-center justify-center ${isPassed ? "bg-[#1cb0f6]" : "bg-[#f59e0b]"
                    }`}
                >
                  {isPassed ? (
                    <Check className="w-6 h-6 stroke-[3]" />
                  ) : (
                    <X className="w-6 h-6 stroke-[3]" />
                  )}
                </div>
              </div>
            </div>

            <h2 className="font-display text-2xl font-bold text-[#121c28]">
              {statusTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#6e7881]">
              {statusDescription}
            </p>
          </div>

          {/* 3 Metric Cards */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="tactile-card rounded-2xl p-3 text-center">
              <Clock className="w-5 h-5 text-[#1cb0f6] mx-auto mb-1" />
              <p className="text-[11px] text-[#6e7881]">Durasi Aktif</p>
              <p className="font-display font-bold text-sm text-[#121c28]">
                {durationMin} Menit
              </p>
            </div>

            <div className="tactile-card rounded-2xl p-3 text-center">
              <BookOpen className="w-5 h-5 text-[#1cb0f6] mx-auto mb-1" />
              <p className="text-[11px] text-[#6e7881]">Halaman</p>
              <p className="font-display font-bold text-sm text-[#121c28]">
                +{pagesDelta} Hal
              </p>
            </div>

            <div className="tactile-card rounded-2xl p-3 text-center">
              <GraduationCap className="w-5 h-5 text-[#2ed573] mx-auto mb-1" />
              <p className="text-[11px] text-[#6e7881]">XP Diperoleh</p>
              <p className="font-display font-bold text-sm text-[#121c28]">
                +{session.xp_earned} XP
              </p>
            </div>
          </div>

          {/* Swift Reader Insight */}
          <div className="tactile-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#ebf8ff] text-[#1cb0f6] flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <span className="font-display font-bold text-base text-[#121c28]">
                Swift Reader
              </span>
            </div>

            <div className="border-t border-[#e2e8f0]" />

            <p className="text-xs sm:text-sm text-[#3e4850] leading-relaxed">
              {isPassed
                ? `Sistem mencatat aktivitas membaca selama ${durationMin} menit dengan progres ${pagesDelta} halaman pada sesi ini.`
                : `Kamu telah menjalani sesi selama ${durationMin} menit. Terus latih konsistensi membaca untuk sesi berikutnya.`}
            </p>
          </div>

          {/* Reading Streak */}
          {stats && (
            <div className="tactile-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#ffefc2] text-[#ff9600] flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5 fill-[#ff9600]" />
                </div>
                <span className="font-display font-bold text-base text-[#121c28]">
                  Streak {stats.current_streak} Hari Berturut-turut
                </span>
              </div>

              <div className="border-t border-[#e2e8f0]" />

              <div className="grid grid-cols-7 gap-2 text-center pt-1">
                {DAY_LABELS.map((label, index) => {
                  const day = stats.week?.[index];
                  const done = day?.done ?? false;

                  return (
                    <div
                      key={label}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center border-2 text-xs font-bold ${done
                            ? "bg-[#1cb0f6] border-[#1cb0f6] text-white"
                            : "bg-[#f1f5f9] border-[#e2e8f0] text-[#6e7881]"
                          }`}
                      >
                        {done ? (
                          <Check className="w-4 h-4 stroke-[3]" />
                        ) : (
                          "–"
                        )}
                      </div>
                      <span className="text-[11px] font-display font-bold text-[#3e4850]">
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Book Progress + Reflection */}
          <div className="tactile-card rounded-2xl p-4 space-y-3">
            {book ? (
              <div className="flex items-center gap-3">
                <BookCoverThumb
                  title={book.book.title}
                  coverUrl={book.book.cover_url}
                  size="sm"
                />

                <div className="flex-1 min-w-0">
                  <span className="inline-block px-2 py-0.5 rounded-full bg-[#ebf8ff] text-[#006590] text-[10px] font-display font-bold mb-1">
                    Sedang Dibaca
                  </span>

                  <h3 className="font-display font-bold text-sm text-[#121c28] truncate">
                    {book.book.title}
                  </h3>

                  <p className="text-xs text-[#6e7881]">
                    {book.book.author}
                  </p>

                  <div className="flex items-center gap-2 mt-2">
                    <div className="flex-1 h-2 bg-[#e2e8f0] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1cb0f6] rounded-full"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    <span className="text-[11px] font-display font-bold text-[#121c28]">
                      {progressPct}%
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#6e7881]">
                Data buku tidak ditemukan di rak. Ringkasan sesi tetap tersimpan.
              </p>
            )}

            {savedReflection && (
              <div className="p-3 rounded-xl bg-[#eafaf1] border-2 border-[#2ed573] text-xs text-[#166534]">
                <span className="font-bold block mb-0.5">
                  Refleksi tersimpan:
                </span>
                “{savedReflection}”
              </div>
            )}

            {canAddReflection && (
              <button
                type="button"
                onClick={() => {
                  setReflectionError(null);
                  setShowNoteModal(true);
                }}
                className="w-full tactile-btn-secondary rounded-xl py-2.5 px-4 flex items-center justify-center gap-2 text-xs font-display font-bold cursor-pointer"
              >
                <NotebookPen className="w-4 h-4 text-[#1cb0f6]" />
                + Tambah Catatan
              </button>
            )}

            {isPassed && !savedReflection && !withinReflectionWindow && (
              <p className="text-xs text-[#6e7881]">
                Batas waktu untuk menambahkan refleksi sesi ini telah berakhir.
              </p>
            )}

            {isPassed && savedReflection && (
              <p className="text-xs text-[#6e7881]">
                Refleksi untuk sesi ini sudah disimpan.
              </p>
            )}

            {!isPassed && (
              <p className="text-xs text-[#6e7881]">
                Refleksi tersedia setelah sesi berhasil memenuhi target.
              </p>
            )}
          </div>

          {/* Back to Home */}
          <Link
            href="/"
            className="block w-full text-center tactile-btn-primary rounded-2xl py-3.5 px-4 font-display font-bold text-sm"
          >
            Kembali ke Beranda
          </Link>
        </div>

        {/* Reflection Modal */}
        {showNoteModal && (
          <div className="fixed inset-0 z-50 bg-[#121c28]/65 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveReflection}
              className="w-full max-w-sm tactile-card rounded-3xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg text-[#121c28]">
                  Tulis Refleksi
                </h3>

                <button
                  type="button"
                  onClick={() => setShowNoteModal(false)}
                  aria-label="Tutup modal refleksi"
                  className="text-[#6e7881] hover:text-[#121c28] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs sm:text-sm text-[#3e4850]">
                Apa poin penting atau kesanmu dari sesi membaca{" "}
                <span className="font-bold">
                  {book?.book.title ?? "buku ini"}
                </span>{" "}
                ini?
              </p>

              <textarea
                required
                rows={4}
                value={reflectionText}
                onChange={(e) => {
                  setReflectionText(e.target.value);
                  setReflectionError(null);
                }}
                placeholder="Tulis refleksi atau catatan singkatmu di sini..."
                className="w-full p-3.5 rounded-2xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white resize-none"
              />

              <div className="flex items-center justify-between text-[11px] text-[#6e7881]">
                <span>
                  Minimal {settings?.reflection_min_words ?? 10} kata
                </span>
                <span
                  className={
                    wordCount >= (settings?.reflection_min_words ?? 10)
                      ? "text-[#16a34a] font-bold"
                      : ""
                  }
                >
                  {wordCount} kata
                </span>
              </div>

              {reflectionError && (
                <p className="text-xs text-[#dc2626]">{reflectionError}</p>
              )}

              <button
                type="submit"
                disabled={savingReflection}
                className="w-full tactile-btn-primary rounded-xl py-3 px-4 font-display font-bold text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingReflection ? "Menyimpan..." : "Simpan Refleksi"}
              </button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function DonePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center text-sm text-[#6e7881]">
          Memuat ringkasan sesi...
        </div>
      }
    >
      <DoneInner />
    </Suspense>
  );
}