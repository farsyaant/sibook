"use client";

import { useState } from "react";
import Link from "next/link";
import { Play, Plus, Search, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import { INITIAL_USER_BOOKS } from "@/lib/demo-data";
import { BookStatus, UserBook } from "@/types/sibook";

const FILTER_TABS: { key: BookStatus; label: string }[] = [
  { key: "want_to_read", label: "Want to Read" },
  { key: "ongoing", label: "Ongoing" },
  { key: "completed", label: "Completed" },
];

const MODAL_STATUS_OPTIONS: { key: BookStatus; label: string }[] = [
  { key: "want_to_read", label: "Ingin Dibaca" },
  { key: "ongoing", label: "Sedang Dibaca" },
  { key: "completed", label: "Selesai" },
];

export default function LibraryPage() {
  const [books, setBooks] = useState<UserBook[]>(INITIAL_USER_BOOKS);
  const [filter, setFilter] = useState<"all" | BookStatus>("ongoing");
  const [query, setQuery] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newPages, setNewPages] = useState("379");
  const [newStatus, setNewStatus] = useState<BookStatus>("ongoing");

  const filtered = books.filter((item) => {
    const matchesStatus = filter === "all" || item.status === filter;
    const matchesQuery =
      item.book.title.toLowerCase().includes(query.toLowerCase()) ||
      item.book.author.toLowerCase().includes(query.toLowerCase());
    return matchesStatus && matchesQuery;
  });

  function handleTabClick(key: BookStatus) {
    setFilter((prev) => (prev === key ? "all" : key));
  }

  function handleAddBook(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const totalPages = Math.max(1, Number(newPages) || 200);
    const entry: UserBook = {
      id: `ub-${Date.now()}`,
      user_id: "demo-user",
      book_id: `b-${Date.now()}`,
      status: newStatus,
      current_page: newStatus === "completed" ? totalPages : 0,
      target_minutes: 25,
      book: {
        id: `b-${Date.now()}`,
        title: newTitle.trim(),
        author: newAuthor.trim() || "Unknown",
        isbn: null,
        cover_url: null,
        total_pages: totalPages,
        category: "General",
      },
    };
    setBooks((prev) => [entry, ...prev]);
    setFilter(newStatus);
    setNewTitle("");
    setNewAuthor("");
    setNewPages("379");
    setShowAddModal(false);
  }

  return (
    <AppShell>
      <div className="space-y-4">
        {/* Header matching Screenshot */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#121c28]">
              Koleksi Buku
            </h1>
            <p className="text-xs sm:text-sm text-[#6e7881] mt-0.5">
              {books.length} buku di rak pribadimu
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            aria-label="Tambah buku baru"
            className="w-11 h-11 rounded-2xl tactile-btn-primary flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#6e7881] absolute left-3.5 top-3.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul atau penulis..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
          />
        </div>

        {/* Filter Pills matching Screenshot */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabClick(tab.key)}
                className={`px-4 py-1.5 rounded-full text-xs font-display font-bold border-2 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "bg-[#1cb0f6] border-[#1899d6] text-white shadow-[0_2px_0_0_#1899d6]"
                    : "bg-white border-[#e2e8f0] text-[#3e4850] hover:bg-[#f8f9ff]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Books List matching Screenshot */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="tactile-card rounded-2xl p-6 text-center text-sm text-[#6e7881]">
              Tidak ada buku di kategori ini.
            </div>
          ) : (
            filtered.map((item) => {
              const pct = Math.min(
                100,
                Math.round((item.current_page / item.book.total_pages) * 100)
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
                        className={`h-full rounded-full ${
                          item.status === "completed"
                            ? "bg-[#2ed573]"
                            : "bg-[#1cb0f6]"
                        }`}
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
            })
          )}
        </div>
      </div>

      {/* Tambah Buku Baru Bottom-Sheet Modal (matching Screenshot) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#121c28]/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <form
            onSubmit={handleAddBook}
            className="w-full max-w-md bg-white border-t-2 sm:border-2 border-[#e2e8f0] rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-xl"
          >
            {/* Mobile drag handle */}
            <div className="w-10 h-1 bg-[#cbd5e1] rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#121c28]">
                Tambah Buku Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Tutup modal"
                className="text-[#6e7881] hover:text-[#121c28] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-[#121c28] mb-1.5">
                Judul Buku
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Contoh: Laut Bercerita"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-[#121c28] mb-1.5">
                Penulis
              </label>
              <input
                type="text"
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
                placeholder="Contoh: Leila S. Chudori"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-[#121c28] mb-1.5">
                Total Halaman
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={1}
                  required
                  value={newPages}
                  onChange={(e) => setNewPages(e.target.value)}
                  className="w-full pl-3.5 pr-20 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
                />
                <span className="absolute right-3.5 top-2.5 text-xs font-semibold text-[#6e7881]">
                  Halaman
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-[#121c28] mb-2">
                Status Baca
              </label>
              <div className="grid grid-cols-3 gap-2">
                {MODAL_STATUS_OPTIONS.map((opt) => {
                  const active = newStatus === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setNewStatus(opt.key)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-display font-bold border-2 transition-colors cursor-pointer ${
                        active
                          ? "bg-[#ebf8ff] border-[#1cb0f6] text-[#006590]"
                          : "bg-white border-[#e2e8f0] text-[#3e4850]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm cursor-pointer"
              >
                Simpan Buku
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
