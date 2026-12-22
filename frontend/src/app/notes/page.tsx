"use client";

import { useState } from "react";
import { NotebookPen, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { INITIAL_REFLECTIONS, INITIAL_USER_BOOKS } from "@/lib/demo-data";
import { ReadingReflection, ReflectionMood } from "@/types/sibook";

const MOODS: ReflectionMood[] = [
  "inspired",
  "focused",
  "curious",
  "reflective",
  "challenged",
];

export default function NotesPage() {
  const [reflections, setReflections] =
    useState<ReadingReflection[]>(INITIAL_REFLECTIONS);
  const [bookId, setBookId] = useState(INITIAL_USER_BOOKS[0].id);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [mood, setMood] = useState<ReflectionMood>("inspired");
  const [pageRef, setPageRef] = useState("");

  function handleAddReflection(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    const book = INITIAL_USER_BOOKS.find((b) => b.id === bookId);
    const entry: ReadingReflection = {
      id: `ref-${Date.now()}`,
      user_book_id: bookId,
      book_title: book?.book.title ?? "Buku",
      session_id: null,
      title: title.trim() || null,
      content: content.trim(),
      mood,
      page_reference: pageRef ? Number(pageRef) : null,
      created_at: new Date().toISOString(),
    };
    setReflections((prev) => [entry, ...prev]);
    setTitle("");
    setContent("");
    setPageRef("");
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#121c28]">
            Catatan & Refleksi
          </h1>
          <p className="text-xs sm:text-sm text-[#6e7881] mt-0.5">
            Simpan poin penting dan kesan dari setiap sesi membaca.
          </p>
        </div>

        <form
          onSubmit={handleAddReflection}
          className="tactile-card rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 font-display font-bold text-sm text-[#121c28]">
            <Plus className="w-4 h-4 text-[#1cb0f6]" />
            Tulis Refleksi
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={bookId}
              onChange={(e) => setBookId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
            >
              {INITIAL_USER_BOOKS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.book.title}
                </option>
              ))}
            </select>

            <select
              value={mood}
              onChange={(e) => setMood(e.target.value as ReflectionMood)}
              className="px-3 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm capitalize focus:outline-none focus:border-[#1cb0f6]"
            >
              {MOODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <input
              type="number"
              min={0}
              value={pageRef}
              onChange={(e) => setPageRef(e.target.value)}
              placeholder="Halaman (opsional)"
              className="px-3 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
            />
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul singkat (opsional)"
            className="w-full px-3.5 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
          />

          <textarea
            required
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Tulis refleksi atau catatan singkatmu di sini..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] resize-none"
          />

          <button
            type="submit"
            className="tactile-btn-primary rounded-xl py-2.5 px-5 font-display font-bold text-sm cursor-pointer"
          >
            Simpan Refleksi
          </button>
        </form>

        <div className="space-y-3">
          {reflections.map((item) => (
            <article key={item.id} className="tactile-card rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#006590]">
                  <NotebookPen className="w-3.5 h-3.5 text-[#1cb0f6]" />
                  {item.book_title}
                  {item.page_reference !== null && (
                    <span className="text-[#6e7881]">
                      • Hal. {item.page_reference}
                    </span>
                  )}
                </span>
                {item.mood && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#f5effd] border border-[#a55eea] text-[#7e22ce] text-[11px] font-display font-bold capitalize">
                    {item.mood}
                  </span>
                )}
              </div>

              {item.title && (
                <h3 className="font-display font-bold text-sm sm:text-base text-[#121c28]">
                  {item.title}
                </h3>
              )}
              <p className="text-sm text-[#3e4850] leading-relaxed">
                {item.content}
              </p>
            </article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
