"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Check,
  Clock,
  Flame,
  GraduationCap,
  NotebookPen,
  ScanEye,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import { INITIAL_USER_BOOKS } from "@/lib/demo-data";

const STREAK_DAYS = [
  { label: "Sen", done: true },
  { label: "Sel", done: true },
  { label: "Rab", done: true },
  { label: "Kam", done: true },
  { label: "Jum", done: true },
  { label: "Sab", done: true },
  { label: "Min", done: false },
];

function DoneInner() {
  const searchParams = useSearchParams();
  const bookId = searchParams.get("bookId") ?? INITIAL_USER_BOOKS[0].id;
  const durationMin = Number(searchParams.get("durationMin") ?? "20");
  const pagesDelta = Number(searchParams.get("pagesDelta") ?? "14");
  const focusPct = Number(searchParams.get("focusPct") ?? "98");

  const book =
    INITIAL_USER_BOOKS.find((b) => b.id === bookId) ?? INITIAL_USER_BOOKS[0];

  const [showNoteModal, setShowNoteModal] = useState(false);
  const [reflectionText, setReflectionText] = useState("");
  const [savedReflection, setSavedReflection] = useState<string | null>(null);

  const endPage = Math.min(
    book.book.total_pages,
    Number(searchParams.get("endPage") ?? book.current_page + pagesDelta)
  );
  const progressPct = Math.min(
    100,
    Math.round((endPage / book.book.total_pages) * 100)
  );
  const pace = (pagesDelta / Math.max(1, durationMin)).toFixed(1);

  function handleSaveReflection(e: React.FormEvent) {
    e.preventDefault();
    if (!reflectionText.trim()) return;
    setSavedReflection(reflectionText.trim());
    setReflectionText("");
    setShowNoteModal(false);
  }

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

          {/* Success Hero */}
          <div className="text-center space-y-2 py-2">
            <div className="relative w-20 h-20 flex items-center justify-center mx-auto">
              <div className="w-16 h-16 rounded-full bg-[#ebf8ff] border-4 border-[#c8e6ff] flex items-center justify-center animate-check-pulse">
                <div className="w-11 h-11 rounded-full bg-[#1cb0f6] text-white flex items-center justify-center">
                  <Check className="w-6 h-6 stroke-[3]" />
                </div>
              </div>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#121c28]">
              Sesi Membaca Selesai!
            </h2>
            <p className="text-xs sm:text-sm text-[#6e7881]">
              Target membaca harianmu hari ini telah tercapai.
            </p>
          </div>

          {/* 3 Metric Cards */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="tactile-card rounded-2xl p-3 text-center">
              <Clock className="w-5 h-5 text-[#1cb0f6] mx-auto mb-1" />
              <p className="text-[11px] text-[#6e7881]">Durasi</p>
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
              <ScanEye className="w-5 h-5 text-[#2ed573] mx-auto mb-1" />
              <p className="text-[11px] text-[#6e7881]">Fokus AI CV</p>
              <p className="font-display font-bold text-sm text-[#121c28]">
                {focusPct}%
              </p>
            </div>
          </div>

          {/* Swift Reader Insight (matching Figma right card) */}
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
              Kamu membaca {pagesDelta} halaman dalam {durationMin} menit
              (kecepatan ~{pace} hal/menit), menunjukkan ritme membaca yang
              cepat dan efisien.
            </p>
          </div>

          {/* Streak 6 Hari Berturut-turut (matching Figma right card) */}
          <div className="tactile-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#ffefc2] text-[#ff9600] flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5 fill-[#ff9600]" />
              </div>
              <span className="font-display font-bold text-base text-[#121c28]">
                Streak 6 Hari Berturut-turut
              </span>
            </div>
            <div className="border-t border-[#e2e8f0]" />
            <div className="grid grid-cols-7 gap-2 text-center pt-1">
              {STREAK_DAYS.map((d) => (
                <div key={d.label} className="flex flex-col items-center gap-1.5">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center border-2 text-xs font-bold ${
                      d.done
                        ? "bg-[#1cb0f6] border-[#1cb0f6] text-white"
                        : "bg-[#f1f5f9] border-[#e2e8f0] text-[#6e7881]"
                    }`}
                  >
                    {d.done ? <Check className="w-4 h-4 stroke-[3]" /> : "–"}
                  </div>
                  <span className="text-[11px] font-display font-bold text-[#3e4850]">
                    {d.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Book Progress + Tambah Catatan */}
          <div className="tactile-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <BookCoverThumb title={book.book.title} size="sm" />
              <div className="flex-1 min-w-0">
                <span className="inline-block px-2 py-0.5 rounded-full bg-[#ebf8ff] text-[#006590] text-[10px] font-display font-bold mb-1">
                  Sedang Dibaca
                </span>
                <h3 className="font-display font-bold text-sm text-[#121c28] truncate">
                  {book.book.title}
                </h3>
                <p className="text-xs text-[#6e7881]">{book.book.author}</p>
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

            {savedReflection && (
              <div className="p-3 rounded-xl bg-[#eafaf1] border-2 border-[#2ed573] text-xs text-[#166534]">
                <span className="font-bold block mb-0.5">
                  Refleksi tersimpan:
                </span>
                “{savedReflection}”
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowNoteModal(true)}
              className="w-full tactile-btn-secondary rounded-xl py-2.5 px-4 flex items-center justify-center gap-2 text-xs font-display font-bold cursor-pointer"
            >
              <NotebookPen className="w-4 h-4 text-[#1cb0f6]" />+ Tambah Catatan
            </button>
          </div>

          {/* Kembali ke Beranda */}
          <Link
            href="/"
            className="block w-full text-center tactile-btn-primary rounded-2xl py-3.5 px-4 font-display font-bold text-sm"
          >
            Kembali ke Beranda
          </Link>
        </div>

        {/* Tulis Refleksi Modal (Screenshot: Catatan) */}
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
                <span className="font-bold">{book.book.title}</span> ini?
              </p>

              <textarea
                required
                rows={4}
                value={reflectionText}
                onChange={(e) => setReflectionText(e.target.value)}
                placeholder="Tulis refleksi atau catatan singkatmu di sini..."
                className="w-full p-3.5 rounded-2xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white resize-none"
              />

              <button
                type="submit"
                className="w-full tactile-btn-primary rounded-xl py-3 px-4 font-display font-bold text-sm cursor-pointer"
              >
                Selesai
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
