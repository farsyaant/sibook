"use client";

import { useState } from "react";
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
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb, OwlMascot } from "@/components/MascotAndBook";
import { INITIAL_USER_BOOKS, LEADERBOARD_SAPPHIRE } from "@/lib/demo-data";

const WEEK_DAYS = [
  { label: "SEN", done: true },
  { label: "SEL", done: true },
  { label: "RAB", done: true },
  { label: "KAM", done: true },
  { label: "JUM", done: true },
  { label: "SAB", done: false },
  { label: "MIN", done: false },
];

export default function HomePage() {
  const router = useRouter();
  const [showBookModal, setShowBookModal] = useState(false);

  const ongoingBooks = INITIAL_USER_BOOKS.filter(
    (b) => b.status === "ongoing"
  );
  const selectableBooks = INITIAL_USER_BOOKS.filter(
    (b) => b.status !== "completed"
  );

  function handleSelectBook(bookId: string) {
    setShowBookModal(false);
    router.push(`/target?bookId=${bookId}`);
  }

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Hero Greeting Card with Larger Mascot */}
        <section className="tactile-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1">
              <h1 className="font-display text-2xl font-bold text-[#121c28] leading-snug">
                Halo, Alex!
                <br />
                Waktunya Membaca Hari Ini ✨
              </h1>
            </div>
            <OwlMascot className="w-24 h-24 sm:w-28 sm:h-28 shrink-0" />
          </div>

          <p className="text-sm text-[#3e4850] mt-2 leading-relaxed">
            Setiap halaman yang kamu baca hari ini menjaga nyala api kebiasaan
            baikmu. Yuk lanjutkan petualanganmu!
          </p>

          <button
            type="button"
            onClick={() => setShowBookModal(true)}
            className="mt-4 w-full tactile-btn-primary rounded-xl py-3 px-4 flex items-center justify-center gap-2 font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
          >
            Mulai Sesi Baca
            <Play className="w-4 h-4 fill-white" />
          </button>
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
              Lihat Rak Saya ({INITIAL_USER_BOOKS.length})
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {ongoingBooks.map((item) => {
              const pct = Math.round(
                (item.current_page / item.book.total_pages) * 100
              );
              return (
                <div
                  key={item.id}
                  className="tactile-card rounded-2xl p-4 flex items-center gap-3.5"
                >
                  <BookCoverThumb title={item.book.title} />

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

                    <div className="w-full h-2.5 bg-[#e2e8f0] rounded-full mt-2.5 overflow-hidden">
                      <div
                        className="h-full bg-[#1cb0f6] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#6e7881]">
                        Hal {item.current_page} / {item.book.total_pages}
                      </span>
                      <Link
                        href={`/target?bookId=${item.id}`}
                        className="tactile-btn-primary px-3.5 py-1.5 rounded-xl text-xs font-display font-bold uppercase inline-flex items-center gap-1"
                      >
                        Baca <Play className="w-3 h-3 fill-white" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Target Harian & Streak */}
        <section className="tactile-card rounded-2xl p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#121c28]">
                Target Harian: 20 / 30 Menit
              </h2>
              <Target className="w-5 h-5 text-[#1cb0f6]" />
            </div>
            <div className="w-full h-3 bg-[#e2e8f0] rounded-full overflow-hidden">
              <div className="h-full bg-[#1cb0f6] rounded-full w-[67%]" />
            </div>
          </div>

          <div className="pt-2 border-t-2 border-[#f1f5f9]">
            <p className="font-display text-sm font-bold text-[#121c28] flex items-center gap-1.5 mb-3">
              <Flame className="w-4 h-4 text-[#ff9600] fill-[#ff9600]" />5 Hari
              Beruntun!
            </p>
            <div className="grid grid-cols-7 gap-2 text-center">
              {WEEK_DAYS.map((day, idx) => (
                <div
                  key={day.label}
                  className="flex flex-col items-center gap-1.5"
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center border-2 font-display text-xs font-bold ${
                      day.done
                        ? "bg-[#ff9600] border-[#e07800] text-white"
                        : idx === 5
                          ? "bg-[#f1f5f9] border-[#cbd5e1] text-[#6e7881]"
                          : "bg-white border-[#e2e8f0] text-[#6e7881]"
                    }`}
                  >
                    {day.done ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : (
                      day.label[0]
                    )}
                  </div>
                  <span className="text-[10px] font-display font-bold text-[#6e7881]">
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Liga Safir */}
        <section className="tactile-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#121c28] flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-[#1cb0f6]" />
              Liga Safir
            </h2>
            <Link
              href="/community"
              className="text-xs font-display font-bold text-[#1cb0f6] hover:underline"
            >
              Lihat Teman & Peringkat →
            </Link>
          </div>

          <div className="space-y-2">
            {LEADERBOARD_SAPPHIRE.map((row) => (
              <div
                key={row.rank}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm ${
                  row.isSelf
                    ? "bg-[#ebf8ff] border-2 border-[#88ceff] font-bold text-[#121c28]"
                    : "bg-[#f7f9fc] text-[#3e4850]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-display font-bold text-xs text-[#6e7881] w-5">
                    #{row.rank}
                  </span>
                  <span className="font-semibold">{row.name}</span>
                </div>
                <span className="font-display font-bold text-xs text-[#006590]">
                  {row.xp} XP
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Pop-up Pilih Buku Sebelum Overview Sesi Baca */}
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
              {selectableBooks.map((item) => {
                const pct = Math.round(
                  (item.current_page / item.book.total_pages) * 100
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectBook(item.id)}
                    className="w-full text-left tactile-card rounded-2xl p-3.5 flex items-center gap-3 hover:border-[#1cb0f6] hover:bg-[#f0f6ff] transition-colors cursor-pointer"
                  >
                    <BookCoverThumb title={item.book.title} size="sm" />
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
                        {item.book.author} • Hal {item.current_page}/
                        {item.book.total_pages}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#1cb0f6] shrink-0" />
                  </button>
                );
              })}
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
