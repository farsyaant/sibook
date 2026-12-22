"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, ChevronRight, Eye, Minus, Plus, Sparkles, Target } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import { INITIAL_USER_BOOKS } from "@/lib/demo-data";

const SESSION_MODES = [
  { key: "santai", label: "SANTAI", minutes: 15, xp: 15, recommended: false },
  { key: "fokus", label: "FOKUS", minutes: 25, xp: 30, recommended: true },
  { key: "marathon", label: "MARATHON", minutes: 45, xp: 60, recommended: false },
];

function TargetInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialBookId = searchParams.get("bookId") ?? INITIAL_USER_BOOKS[0].id;

  const selectableBooks = INITIAL_USER_BOOKS.filter(
    (b) => b.status !== "completed"
  );
  const [selectedBookId, setSelectedBookId] = useState(initialBookId);
  const [showBookPicker, setShowBookPicker] = useState(false);
  const [selectedMode, setSelectedMode] = useState("fokus");
  const [targetPages, setTargetPages] = useState(20);
  const [cameraEnabled, setCameraEnabled] = useState(true);

  const selectedBook =
    INITIAL_USER_BOOKS.find((b) => b.id === selectedBookId) ??
    INITIAL_USER_BOOKS[0];
  const activeMode =
    SESSION_MODES.find((m) => m.key === selectedMode) ?? SESSION_MODES[1];
  const pct = Math.round(
    (selectedBook.current_page / selectedBook.book.total_pages) * 100
  );
  const targetEndPage = Math.min(
    selectedBook.book.total_pages,
    selectedBook.current_page + targetPages
  );

  function handleStart() {
    const params = new URLSearchParams({
      bookId: selectedBook.id,
      targetMinutes: String(activeMode.minutes),
      targetPages: String(targetPages),
      camera: cameraEnabled ? "1" : "0",
    });
    router.push(`/session/cam?${params.toString()}`);
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="font-display text-2xl font-bold text-[#121c28]">
          Siap Memulai Sesi Membaca?
        </h1>

        {/* Mascot Dialogue Bubble: Pip */}
        <div className="tactile-card rounded-2xl p-4 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#fff4cc] border-2 border-[#ffc800] flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6 text-[#ff9600]" />
          </div>
          <div>
            <p className="font-display text-[11px] font-bold uppercase tracking-wider text-[#1cb0f6]">
              Pip Si Teman Membaca
            </p>
            <p className="text-xs sm:text-sm text-[#3e4850] mt-0.5 leading-snug">
              “Pilih buku dan tentukan target fokusmu hari ini! Aku akan temani
              setiap halamannya!”
            </p>
          </div>
        </div>

        {/* Selected Book Card */}
        <div className="space-y-2">
          <div className="tactile-card rounded-2xl p-4 flex items-center gap-3.5">
            <BookCoverThumb title={selectedBook.book.title} />
            <div className="flex-1 min-w-0">
              <h2 className="font-display font-bold text-base text-[#121c28] truncate">
                {selectedBook.book.title}
              </h2>
              <p className="text-xs text-[#6e7881] truncate">
                {selectedBook.book.author} • Hal. {selectedBook.current_page} /{" "}
                {selectedBook.book.total_pages}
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
              onClick={() => setShowBookPicker((v) => !v)}
              className="text-xs font-display font-bold text-[#006590] hover:underline cursor-pointer"
            >
              {showBookPicker ? "Tutup Pilihan Buku" : "Ganti Buku"}
            </button>
            <Link
              href="/library"
              className="inline-flex items-center gap-0.5 text-xs font-display font-bold text-[#1cb0f6] hover:underline"
            >
              Lihat Rak Saya ({INITIAL_USER_BOOKS.length})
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
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer ${
                    book.id === selectedBookId
                      ? "bg-[#ebf8ff] text-[#006590]"
                      : "hover:bg-[#f7f9fc] text-[#3e4850]"
                  }`}
                >
                  <span>
                    {book.book.title} — {book.book.author}
                  </span>
                  <span>Hal. {book.current_page}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tentukan Target Sesi */}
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
            {SESSION_MODES.map((m) => {
              const active = m.key === selectedMode;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setSelectedMode(m.key)}
                  className={`relative rounded-2xl p-3.5 text-center border-2 transition-all cursor-pointer ${
                    active
                      ? "bg-[#ebf8ff] border-[#1cb0f6] shadow-[0_3px_0_0_#1899d6]"
                      : "bg-white border-[#e2e8f0] shadow-[0_3px_0_0_#cbd5e1] hover:bg-[#f8f9ff]"
                  }`}
                >
                  {m.recommended && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#1cb0f6] text-white text-[9px] font-display font-bold tracking-wider uppercase whitespace-nowrap">
                      Rekomendasi
                    </span>
                  )}
                  <span className="block font-display text-[11px] font-bold text-[#6e7881] mt-1">
                    {m.label}
                  </span>
                  <span className="block font-display text-lg font-bold text-[#121c28] mt-0.5">
                    {m.minutes} Mnt
                  </span>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#fff8e1] text-[#b45309] text-[10px] font-display font-bold">
                    +{m.xp} XP
                  </span>
                </button>
              );
            })}
          </div>

          {/* Page Target Stepper */}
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
                  Selesaikan hal. {selectedBook.current_page} → {targetEndPage}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTargetPages((p) => Math.max(1, p - 5))}
                className="w-8 h-8 rounded-full tactile-btn-secondary flex items-center justify-center cursor-pointer"
                aria-label="Kurangi target halaman"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-display font-bold text-sm text-[#121c28] min-w-[54px] text-center">
                {targetPages} Hal
              </span>
              <button
                type="button"
                onClick={() => setTargetPages((p) => Math.min(200, p + 5))}
                className="w-8 h-8 rounded-full tactile-btn-primary flex items-center justify-center cursor-pointer"
                aria-label="Tambah target halaman"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Fitur Pendukung AI & Kamera */}
        <section className="space-y-2">
          <h3 className="font-display text-xs sm:text-sm font-bold text-[#121c28]">
            Fitur Pendukung AI & Kamera (Opsional)
          </h3>
          <div className="tactile-card rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#ebf8ff] text-[#1cb0f6] flex items-center justify-center shrink-0">
                <Eye className="w-4 h-4" />
              </div>
              <div>
                <p className="font-display text-xs sm:text-sm font-bold text-[#121c28]">
                  Kamera CV Penjaga Fokus
                </p>
                <p className="text-[11px] text-[#6e7881]">
                  Deteksi otomatis mata membaca dan ingatkan saat terdistraksi
                  gadget.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={cameraEnabled}
              onClick={() => setCameraEnabled((v) => !v)}
              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                cameraEnabled ? "bg-[#1cb0f6]" : "bg-[#cbd5e1]"
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  cameraEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </section>

        {/* CTA */}
        <button
          type="button"
          onClick={handleStart}
          className="w-full tactile-btn-primary rounded-xl py-3.5 px-4 font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
        >
          Baca Sekarang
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
          <div className="p-6 text-sm text-[#6e7881]">Memuat target sesi...</div>
        </AppShell>
      }
    >
      <TargetInner />
    </Suspense>
  );
}
