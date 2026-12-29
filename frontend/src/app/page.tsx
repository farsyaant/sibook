
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  Flame,
  Play,
  Target,
  Trophy,
  X,
  BookOpen,
  Sparkles,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb, OwlMascot } from "@/components/MascotAndBook";
import {
  getMyProfile,
  getMyStats,
  getShelf,
  totalPages,
  getLeague,
  getRecommendations,
  addToShelf,
  type Profile,
  type Stats,
  type UserBook,
  type LeagueRow,
  type Recommendation,
} from "@/lib/sibook";

const LEAGUE_LABELS: Record<string, string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
  platinum: "Platinum",
  diamond: "Diamond",
};

export default function HomePage() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [books, setBooks] = useState<UserBook[]>([]);
  const [league, setLeague] = useState<LeagueRow[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showBookModal, setShowBookModal] = useState(false);
  const [addingBook, setAddingBook] = useState<string | null>(null);
  const [addedBooks, setAddedBooks] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [
        profileData,
        statsData,
        shelfData,
        leagueData,
        recommendationData,
      ] = await Promise.all([
        getMyProfile(),
        getMyStats(),
        getShelf(),
        getLeague(),
        getRecommendations(3),
      ]);

      setProfile(profileData);
      setStats(statsData);
      setBooks(shelfData);
      setLeague(leagueData);
      setRecommendations(recommendationData);
    } catch (err) {
      console.error("Gagal memuat dashboard:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Dashboard gagal dimuat. Silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const ongoingBooks = books.filter((book) => book.status === "ongoing");

  const selectableBooks = books.filter(
    (book) => book.status !== "completed"
  );

  const dailyTarget = stats?.daily_target_minutes ?? 0;
  const minutesToday = stats?.minutes_today ?? 0;

  const dailyProgress =
    dailyTarget > 0
      ? Math.min(100, Math.round((minutesToday / dailyTarget) * 100))
      : 0;

  const leagueName = LEAGUE_LABELS[stats?.league_tier ?? "bronze"];

  function handleSelectBook(bookId: string) {
    setShowBookModal(false);
    router.push(`/target?bookId=${encodeURIComponent(bookId)}`);
  }

  async function handleAddRecommendation(item: Recommendation) {
    setAddingBook(item.book_id);
    setActionError(null);

    try {
      await addToShelf(item.book_id, "want_to_read");

      setAddedBooks((previous) => [...previous, item.book_id]);

      const updatedShelf = await getShelf();
      setBooks(updatedShelf);
    } catch (err) {
      console.error("Gagal menambahkan rekomendasi:", err);
      setActionError(
        err instanceof Error
          ? err.message
          : "Buku gagal ditambahkan ke rak."
      );
    } finally {
      setAddingBook(null);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="space-y-4">
          <div className="tactile-card rounded-2xl p-8 text-center text-sm text-[#6e7881]">
            Memuat dashboard SiBook...
          </div>
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell>
        <div className="tactile-card rounded-2xl p-6 text-center space-y-3">
          <BookOpen className="w-8 h-8 mx-auto text-[#1cb0f6]" />
          <h2 className="font-display font-bold text-lg text-[#121c28]">
            Dashboard gagal dimuat
          </h2>
          <p className="text-sm text-[#6e7881]">{error}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="tactile-btn-primary rounded-xl px-5 py-2.5 text-sm font-display font-bold cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Hero Greeting */}
        <section className="tactile-card rounded-3xl px-6 py-5 sm:px-8 sm:py-6">
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
            {/* Mascot Avatar with Floating Badge */}
            <div className="relative shrink-0">
              <OwlMascot className="w-32 h-32 sm:w-36 sm:h-36" />

              <span className="absolute top-1 -left-2 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border-2 border-[#e2e8f0] shadow-[0_2px_0_0_#cbd5e1] text-[11px] font-display font-bold text-[#006590] whitespace-nowrap">
                {ongoingBooks.length > 0
                  ? `Hal. ${ongoingBooks[0].current_page} menunggu! 📖`
                  : "Ayo mulai baca! 📖"}
              </span>
            </div>

            {/* Greeting Text */}
            <div className="flex-1 text-center sm:text-left">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#121c28] leading-[1.2]">
                Halo, {profile?.display_name || profile?.username || "Pembaca"}!{" "}
                Waktunya Membaca
                <br />
                Hari Ini ✨
              </h1>
              <p className="text-xs sm:text-sm text-[#3e4850] leading-relaxed mt-2.5">
                Konsistensi {dailyTarget > 0 ? dailyTarget : 15} menit sehari
                akan menyelesaikan{" "}
                <span className="font-bold text-[#006590]">20+ buku</span> tahun
                ini! Jadikan bab hari ini bagian dari petualanganmu.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowBookModal(true)}
            disabled={selectableBooks.length === 0}
            className="mt-5 w-full tactile-btn-primary rounded-xl py-2.5 px-4 flex items-center justify-center gap-2 font-display font-bold text-xs sm:text-sm uppercase tracking-wider cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Mulai Sesi Baca Sekarang
            <Play className="w-3.5 h-3.5" />
          </button>

          {selectableBooks.length === 0 && (
            <p className="text-xs text-[#6e7881] text-center mt-2">
              Tambahkan buku ke rak untuk memulai sesi membaca.
            </p>
          )}
        </section>

        {/* Sedang Dibaca */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#121c28]">
              Sedang Dibaca
            </h2>

            <Link
              href="/library"
              className="inline-flex items-center gap-0.5 text-xs font-display font-bold text-[#1cb0f6] hover:underline"
            >
              Lihat Rak Saya ({books.length})
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {ongoingBooks.length === 0 ? (
              <div className="tactile-card rounded-2xl p-5 text-center space-y-2">
                <BookOpen className="w-8 h-8 mx-auto text-[#1cb0f6]" />
                <h3 className="font-display font-bold text-sm text-[#121c28]">
                  Belum Ada Buku yang Sedang Dibaca
                </h3>
                <p className="text-xs text-[#6e7881]">
                  Pilih buku dari rakmu untuk memulai perjalanan membaca.
                </p>
                <Link
                  href="/library"
                  className="inline-block text-xs font-display font-bold text-[#1cb0f6] hover:underline"
                >
                  Buka Rak Buku →
                </Link>
              </div>
            ) : (
              ongoingBooks.map((item) => {
                const pages = totalPages(item);
                const pct =
                  pages > 0
                    ? Math.min(
                      100,
                      Math.round((item.current_page / pages) * 100)
                    )
                    : 0;

                return (
                  <div
                    key={item.id}
                    className="tactile-card rounded-2xl p-4 flex items-center gap-3.5"
                  >
                    <BookCoverThumb
                      title={item.book.title}
                      coverUrl={item.book.cover_url}
                      size="lg"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-sm sm:text-base text-[#121c28] truncate">
                            {item.book.title}
                          </h3>
                          <p className="text-xs text-[#6e7881]">
                            {item.book.author}
                          </p>
                        </div>

                        <span className="px-2 py-0.5 rounded-full bg-[#ebf8ff] text-[#006590] text-[11px] font-display font-bold shrink-0">
                          {pct}%
                        </span>
                      </div>

                      <div className="w-full h-2.5 bg-[#e2e8f0] rounded-full mt-1.5 overflow-hidden">
                        <div
                          className="h-full bg-[#1cb0f6] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#6e7881]">
                          Hal {item.current_page} / {pages}
                        </span>

                        <Link
                          href={`/target?bookId=${item.id}`}
                          className="tactile-btn-primary px-3.5 py-1.5 leading-none rounded-xl text-xs font-display font-bold uppercase inline-flex items-center gap-1"
                        >
                          Baca <Play className="w-3 h-3 fill-white" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Target Harian & Streak */}
        <section className="tactile-card rounded-2xl p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#121c28]">
                Target Harian: {minutesToday} / {dailyTarget} Menit
              </h2>

              <Target className="w-5 h-5 text-[#1cb0f6]" />
            </div>

            <div className="w-full h-3 bg-[#e2e8f0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1cb0f6] rounded-full transition-all"
                style={{ width: `${dailyProgress}%` }}
              />
            </div>

            <p className="text-[11px] text-[#6e7881] mt-1.5">
              {dailyTarget > 0
                ? dailyProgress >= 100
                  ? "Target membaca harian tercapai! 🎉"
                  : `Tersisa ${Math.max(0, dailyTarget - minutesToday)} menit lagi untuk mencapai target.`
                : "Target harian belum tersedia."}
            </p>
          </div>

          <div className="pt-2 border-t-2 border-[#f1f5f9]">
            <p className="font-display text-sm font-bold text-[#121c28] flex items-center gap-1.5 mb-3">
              <Flame className="w-4 h-4 text-[#ff9600] fill-[#ff9600]" />
              {stats?.current_streak ?? 0} Hari Beruntun!
            </p>

            <div className="grid grid-cols-7 gap-2 text-center">
              {(stats?.week ?? []).map((day, idx) => {
                const date = new Date(`${day.date}T12:00:00`);
                const label = date
                  .toLocaleDateString("id-ID", { weekday: "short" })
                  .replace(".", "")
                  .toUpperCase();

                const isToday =
                  date.toDateString() === new Date().toDateString();

                return (
                  <div
                    key={day.date}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center border-2 font-display text-xs font-bold ${day.done
                          ? "bg-[#ff9600] border-[#e07800] text-white"
                          : isToday
                            ? "bg-[#ebf8ff] border-[#1cb0f6] text-[#006590]"
                            : "bg-white border-[#e2e8f0] text-[#6e7881]"
                        }`}
                    >
                      {day.done ? (
                        <Check className="w-4 h-4 stroke-[3]" />
                      ) : (
                        label[0]
                      )}
                    </div>

                    <span className="text-[10px] font-display font-bold text-[#6e7881]">
                      {label || DAY_LABELS_FALLBACK[idx]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Liga */}
        <section className="tactile-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#121c28] flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-[#1cb0f6]" />
              Liga {leagueName}
            </h2>

            <Link
              href="/community"
              className="text-xs font-display font-bold text-[#1cb0f6] hover:underline"
            >
              Lihat Teman & Peringkat →
            </Link>
          </div>

          {league.length === 0 ? (
            <div className="rounded-xl bg-[#f7f9fc] p-4 text-center">
              <Trophy className="w-7 h-7 text-[#9aa3ad] mx-auto mb-2" />
              <p className="text-xs font-semibold text-[#3e4850]">
                Belum ada peringkat minggu ini.
              </p>
              <p className="text-[11px] text-[#6e7881] mt-1">
                Selesaikan sesi membaca untuk mulai mengumpulkan XP liga.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {league.slice(0, 10).map((row) => (
                <div
                  key={row.user_id}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm ${row.is_self
                      ? "bg-[#ebf8ff] border-2 border-[#88ceff] font-bold text-[#121c28]"
                      : "bg-[#f7f9fc] text-[#3e4850]"
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-display font-bold text-xs text-[#6e7881] w-5 shrink-0">
                      #{row.rank}
                    </span>

                    <span className="font-semibold truncate">
                      {row.display_name}
                      {row.is_self ? " (Kamu)" : ""}
                    </span>
                  </div>

                  <span className="font-display font-bold text-xs text-[#006590] shrink-0">
                    {row.weekly_xp.toLocaleString("id-ID")} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Rekomendasi Buku */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#121c28] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#ff9600]" />
              Rekomendasi Buku
            </h2>

            <Link
              href="/library"
              className="text-xs font-display font-bold text-[#1cb0f6] hover:underline"
            >
              Jelajahi Buku →
            </Link>
          </div>

          {recommendations.length === 0 ? (
            <div className="tactile-card rounded-2xl p-5 text-center space-y-2">
              <BookOpen className="w-8 h-8 mx-auto text-[#1cb0f6]" />
              <p className="text-sm font-display font-bold text-[#121c28]">
                Belum Ada Rekomendasi
              </p>
              <p className="text-xs text-[#6e7881]">
                Tambahkan beberapa buku dan preferensi kategori untuk
                mendapatkan rekomendasi.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {recommendations.map((item) => {
                const alreadyAdded =
                  books.some((book) => book.book_id === item.book_id) ||
                  addedBooks.includes(item.book_id);

                return (
                  <article
                    key={item.book_id}
                    className="tactile-card rounded-2xl p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start gap-3">
                      <BookCoverThumb
                        title={item.title}
                        coverUrl={item.cover_url}
                      />

                      <div className="flex-1 min-w-0 space-y-1">
                        <h3 className="font-display font-bold text-sm text-[#121c28] leading-snug line-clamp-2">
                          {item.title}
                        </h3>

                        <p className="text-xs text-[#6e7881] truncate">
                          {item.author}
                        </p>

                        <span className="inline-block text-[10px] font-bold text-[#006590] bg-[#ebf8ff] rounded-full px-2 py-0.5">
                          {item.category}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#3e4850] leading-relaxed">
                      {item.reason}
                    </p>

                    <button
                      type="button"
                      disabled={alreadyAdded || addingBook === item.book_id}
                      onClick={() => handleAddRecommendation(item)}
                      className="mt-auto w-full tactile-btn-primary rounded-xl py-2 px-3 text-xs font-display font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {addingBook === item.book_id ? (
                        "Menambahkan..."
                      ) : alreadyAdded ? (
                        <>
                          <Check className="w-3 h-3" />
                          Sudah di Rak
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          Tambah ke Rak
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {actionError && (
            <p className="text-xs text-red-600">{actionError}</p>
          )}
        </section>
      </div>

      {/* Modal Pilih Buku */}
      {showBookModal && (
        <div className="fixed inset-0 z-50 bg-[#121c28]/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-md bg-white border-t-2 sm:border-2 border-[#e2e8f0] rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-xl">
            <div className="w-10 h-1 bg-[#cbd5e1] rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-[#121c28]">
                  Pilih Buku untuk Dibaca
                </h2>

                <p className="text-xs text-[#6e7881]">
                  Pilih buku terlebih dahulu sebelum mengatur target sesi.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowBookModal(false)}
                aria-label="Tutup pilihan buku"
                className="text-[#6e7881] hover:text-[#121c28] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
              {selectableBooks.length === 0 ? (
                <div className="text-center py-6 space-y-2">
                  <BookOpen className="w-8 h-8 mx-auto text-[#9aa3ad]" />
                  <p className="text-sm font-semibold text-[#3e4850]">
                    Belum ada buku yang bisa dipilih.
                  </p>
                  <Link
                    href="/library"
                    className="inline-block text-xs font-display font-bold text-[#1cb0f6] hover:underline"
                  >
                    Tambah Buku di Rak →
                  </Link>
                </div>
              ) : (
                selectableBooks.map((item) => {
                  const pages = totalPages(item);
                  const pct =
                    pages > 0
                      ? Math.min(
                        100,
                        Math.round((item.current_page / pages) * 100)
                      )
                      : 0;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectBook(item.id)}
                      className="w-full text-left tactile-card rounded-2xl p-3.5 flex items-center gap-3 hover:border-[#1cb0f6] hover:bg-[#f0f6ff] transition-colors cursor-pointer"
                    >
                      <BookCoverThumb
                        title={item.book.title}
                        coverUrl={item.book.cover_url}
                        size="sm"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-sm text-[#121c28] truncate">
                            {item.book.title}
                          </h3>

                          <span className="px-2 py-0.5 rounded-full bg-[#ebf8ff] text-[#006590] text-[10px] font-display font-bold shrink-0">
                            {pct}%
                          </span>
                        </div>

                        <p className="text-xs text-[#6e7881] truncate">
                          {item.book.author} • Hal {item.current_page}/{pages}
                        </p>
                      </div>

                      <ChevronRight className="w-4 h-4 text-[#1cb0f6] shrink-0" />
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t-2 border-[#f1f5f9]">
              <Link
                href="/library"
                className="text-xs font-display font-bold text-[#1cb0f6] hover:underline"
              >
                + Tambah Buku di Rak
              </Link>

              <button
                type="button"
                onClick={() => setShowBookModal(false)}
                className="tactile-btn-secondary px-4 py-2 rounded-xl text-xs font-display font-bold cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

const DAY_LABELS_FALLBACK = ["S", "S", "R", "K", "J", "S", "M"];
