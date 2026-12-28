
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { NotebookPen, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  getShelf,
  getReflections,
  saveReflection,
  type Reflection,
  type ReflectionMood,
  type UserBook,
} from "@/lib/sibook";

const MOODS: ReflectionMood[] = [
  "inspired",
  "focused",
  "curious",
  "reflective",
  "challenged",
];

export default function NotesPage() {
  const [books, setBooks] = useState<UserBook[]>([]);
  const [reflections, setReflections] = useState<Reflection[]>([]);

  const [bookId, setBookId] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [mood, setMood] = useState<ReflectionMood>("inspired");
  const [pageRef, setPageRef] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadNotes() {
      try {
        const [shelfData, reflectionData] = await Promise.all([
          getShelf(),
          getReflections(),
        ]);

        if (cancelled) return;

        setBooks(shelfData);
        setReflections(reflectionData);

        if (shelfData.length > 0) {
          setBookId(shelfData[0].id);
        }
      } catch (err) {
        console.error("Gagal memuat catatan:", err);

        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Catatan gagal dimuat. Silakan coba lagi."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadNotes();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAddReflection(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!bookId || !content.trim()) return;

    const pageNumber = pageRef ? Number(pageRef) : undefined;

    if (
      pageNumber !== undefined &&
      (!Number.isInteger(pageNumber) || pageNumber < 1)
    ) {
      setError("Nomor halaman harus berupa bilangan bulat minimal 1.");
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const saved = await saveReflection({
        userBookId: bookId,
        content: content.trim(),
        title: title.trim() || undefined,
        mood,
        pageReference: pageNumber,
      });

      setReflections((previous) => [saved, ...previous]);

      setTitle("");
      setContent("");
      setPageRef("");
      setMood("inspired");

      setSuccess("Refleksi berhasil disimpan!");
    } catch (err) {
      console.error("Gagal menyimpan refleksi:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Refleksi gagal disimpan. Silakan coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div>
          <h1 className="font-display text-2xl font-bold text-[#121c28]">
            Catatan & Refleksi
          </h1>
          <p className="text-xs sm:text-sm text-[#6e7881] mt-0.5">
            Simpan poin penting dan kesan dari setiap sesi membaca.
          </p>
        </div>

        {/* Form */}
        <form
          onSubmit={handleAddReflection}
          className="tactile-card rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 font-display font-bold text-sm text-[#121c28]">
            <Plus className="w-4 h-4 text-[#1cb0f6]" />
            Tulis Refleksi
          </div>

          {loading ? (
            <p className="text-sm text-[#6e7881]">
              Memuat daftar buku...
            </p>
          ) : books.length === 0 ? (
            <div className="rounded-xl bg-[#f7f9fc] p-4 text-sm text-[#6e7881]">
              Rak bukumu masih kosong. Tambahkan buku terlebih dahulu sebelum
              menulis refleksi.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={bookId}
                  onChange={(e) => setBookId(e.target.value)}
                  required
                  className="px-3 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
                >
                  {books.map((book) => (
                    <option key={book.id} value={book.id}>
                      {book.book.title}
                    </option>
                  ))}
                </select>

                <select
                  value={mood}
                  onChange={(e) =>
                    setMood(e.target.value as ReflectionMood)
                  }
                  className="px-3 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm capitalize focus:outline-none focus:border-[#1cb0f6]"
                >
                  {MOODS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  min={1}
                  step={1}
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

              <p className="text-[11px] text-[#6e7881]">
                Catatan bebas ini tidak menambah streak membaca.
              </p>

              <button
                type="submit"
                disabled={saving || !bookId || !content.trim()}
                className="tactile-btn-primary rounded-xl py-2.5 px-5 font-display font-bold text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? "Menyimpan..." : "Simpan Refleksi"}
              </button>
            </>
          )}

          {error && (
            <p className="text-xs text-red-600">{error}</p>
          )}

          {success && (
            <p className="text-xs text-green-700">{success}</p>
          )}
        </form>

        {/* Reflection List */}
        <div className="space-y-3">
          <h2 className="font-display font-bold text-base text-[#121c28]">
            Riwayat Catatan
          </h2>

          {loading ? (
            <div className="tactile-card rounded-2xl p-5 text-center text-sm text-[#6e7881]">
              Memuat catatan...
            </div>
          ) : reflections.length === 0 ? (
            <div className="tactile-card rounded-2xl p-8 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#ebf8ff] flex items-center justify-center mx-auto">
                <NotebookPen className="w-6 h-6 text-[#1cb0f6]" />
              </div>
              <h3 className="font-display font-bold text-sm text-[#121c28]">
                Belum Ada Catatan
              </h3>
              <p className="text-xs text-[#6e7881]">
                Refleksi yang kamu simpan akan muncul di sini.
              </p>
            </div>
          ) : (
            reflections.map((item) => (
              <article
                key={item.id}
                className="tactile-card rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-[#006590] min-w-0">
                    <NotebookPen className="w-3.5 h-3.5 text-[#1cb0f6] shrink-0" />
                    <span className="truncate">{item.book_title}</span>

                    {item.page_reference !== null && (
                      <span className="text-[#6e7881] shrink-0">
                        • Hal. {item.page_reference}
                      </span>
                    )}
                  </span>

                  {item.mood && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f5effd] border border-[#a55eea] text-[#7e22ce] text-[11px] font-display font-bold capitalize shrink-0">
                      {item.mood}
                    </span>
                  )}
                </div>

                {item.title && (
                  <h3 className="font-display font-bold text-sm sm:text-base text-[#121c28]">
                    {item.title}
                  </h3>
                )}

                <p className="text-sm text-[#3e4850] leading-relaxed whitespace-pre-wrap">
                  {item.content}
                </p>

                <p className="text-[11px] text-[#9aa3ad]">
                  {new Date(item.created_at).toLocaleString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </article>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
