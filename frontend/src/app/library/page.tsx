"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  LogIn,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BookCoverThumb } from "@/components/MascotAndBook";
import {
  addToCatalog,
  addToShelf,
  describePrediction,
  getCategories,
  getMyProfile,
  getPredictions,
  getShelf,
  removeFromShelf,
  searchCatalog,
  totalPages,
  updateShelf,
  type Book,
  type BookStatus,
  type Prediction,
  type UserBook,
} from "@/lib/sibook";

type ShelfFilter = "all" | BookStatus;
type AddModalTab = "catalog" | "manual";

const FILTER_TABS: { key: ShelfFilter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "want_to_read", label: "Ingin Dibaca" },
  { key: "ongoing", label: "Sedang Dibaca" },
  { key: "completed", label: "Selesai" },
];

const STATUS_OPTIONS: { key: BookStatus; label: string }[] = [
  { key: "want_to_read", label: "Ingin Dibaca" },
  { key: "ongoing", label: "Sedang Dibaca" },
  { key: "completed", label: "Selesai" },
];

const STATUS_BADGE: Record<BookStatus, { label: string; className: string }> = {
  want_to_read: {
    label: "Ingin Dibaca",
    className: "bg-[#f1f5f9] border-[#cbd5e1] text-[#3e4850]",
  },
  ongoing: {
    label: "Sedang Dibaca",
    className: "bg-[#ebf8ff] border-[#88ceff] text-[#006590]",
  },
  completed: {
    label: "Selesai",
    className: "bg-[#eafaf1] border-[#2ed573] text-[#166534]",
  },
};

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Terjadi kesalahan. Silakan coba lagi.";
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeIsbn(value: string): string {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

function isValidIsbn(isbn: string): boolean {
  return /^([0-9]{9}[0-9X]|[0-9]{13})$/.test(isbn);
}

function BookCover({
  title,
  coverUrl,
  size = "md",
}: {
  title: string;
  coverUrl: string | null;
  size?: "sm" | "md";
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const dims = size === "sm" ? "w-11 h-14" : "w-14 h-20";

  if (!coverUrl || failedUrl === coverUrl) {
    return <BookCoverThumb title={title} size={size} />;
  }

  return (
    <div
      className={`${dims} rounded-lg border-2 border-[#e2e8f0] shadow-[0_2px_0_0_#cbd5e1] shrink-0 overflow-hidden bg-[#ebf8ff]`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={coverUrl}
        alt={`Sampul ${title}`}
        onError={() => setFailedUrl(coverUrl)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

function StarRating({
  value,
  disabled = false,
  size = "sm",
  onChange,
}: {
  value: number | null;
  disabled?: boolean;
  size?: "sm" | "md";
  onChange: (rating: number) => void;
}) {
  const iconSize = size === "sm" ? "w-3.5 h-3.5" : "w-5 h-5";

  return (
    <div className="inline-flex items-center gap-0.5" role="group" aria-label="Rating buku">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = (value ?? 0) >= star;
        return (
          <button
            key={star}
            type="button"
            disabled={disabled}
            onClick={() => onChange(star)}
            aria-label={`Beri rating ${star} dari 5`}
            aria-pressed={value === star}
            className={`p-0.5 rounded transition-transform cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              disabled ? "" : "hover:scale-110"
            }`}
          >
            <Star
              className={`${iconSize} ${
                filled
                  ? "text-[#ffc800] fill-[#ffc800]"
                  : "text-[#cbd5e1] fill-transparent hover:text-[#ffc800]"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

export default function LibraryPage() {
  const [authStatus, setAuthStatus] = useState<"loading" | "guest" | "authenticated">("loading");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [books, setBooks] = useState<UserBook[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [predictionError, setPredictionError] = useState<string | null>(null);

  const [filter, setFilter] = useState<ShelfFilter>("all");
  const [query, setQuery] = useState("");

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ratingBusyId, setRatingBusyId] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBook, setEditingBook] = useState<UserBook | null>(null);
  const [deletingBook, setDeletingBook] = useState<UserBook | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadReqIdRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showSuccess = useCallback((message: string) => {
    setActionError(null);
    setSuccessMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setSuccessMessage(null);
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const refreshPredictions = useCallback(async () => {
    try {
      const data = await getPredictions();
      setPredictions(data);
      setPredictionError(null);
    } catch (err) {
      setPredictionError(getErrorMessage(err));
    }
  }, []);

  const loadLibrary = useCallback(async () => {
    const reqId = ++loadReqIdRef.current;
    setLoading(true);
    setLoadError(null);

    try {
      const profile = await getMyProfile();
      if (reqId !== loadReqIdRef.current) return;

      if (!profile) {
        setAuthStatus("guest");
        setBooks([]);
        setPredictions([]);
        return;
      }

      setAuthStatus("authenticated");

      const [shelfData, categoryData, predictionResult] = await Promise.all([
        getShelf(),
        getCategories(),
        getPredictions()
          .then((data) => ({ ok: true as const, data }))
          .catch((err: unknown) => ({ ok: false as const, error: getErrorMessage(err) })),
      ]);

      if (reqId !== loadReqIdRef.current) return;

      setBooks(shelfData);
      setCategories(categoryData);
      if (predictionResult.ok) {
        setPredictions(predictionResult.data);
        setPredictionError(null);
      } else {
        setPredictions([]);
        setPredictionError(predictionResult.error);
      }
    } catch (err) {
      if (reqId !== loadReqIdRef.current) return;
      setLoadError(getErrorMessage(err));
    } finally {
      if (reqId === loadReqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const predictionMap = useMemo(() => {
    const map = new Map<string, Prediction>();
    for (const p of predictions) {
      map.set(p.user_book_id, p);
    }
    return map;
  }, [predictions]);

  const shelfBookIds = useMemo(() => {
    return new Set(books.map((item) => item.book_id));
  }, [books]);

  const counts = useMemo(() => {
    const c: Record<ShelfFilter, number> = {
      all: books.length,
      want_to_read: 0,
      ongoing: 0,
      completed: 0,
    };
    for (const b of books) {
      c[b.status] += 1;
    }
    return c;
  }, [books]);

  const filteredBooks = useMemo(() => {
    const needle = normalizeText(query);
    return books.filter((item) => {
      const matchesStatus = filter === "all" || item.status === filter;
      if (!matchesStatus) return false;
      if (!needle) return true;
      return (
        normalizeText(item.book.title).includes(needle) ||
        normalizeText(item.book.author).includes(needle) ||
        normalizeText(item.book.category).includes(needle)
      );
    });
  }, [books, filter, query]);

  async function handleQuickRating(item: UserBook, rating: number) {
    if (item.status !== "completed") return;
    setRatingBusyId(item.id);
    setActionError(null);
    try {
      const updated = await updateShelf(item.id, { rating });
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      showSuccess(`Rating "${updated.book.title}" disimpan (${rating}/5).`);
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setRatingBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingBook) return;
    setDeletingBusy(true);
    setDeleteError(null);
    try {
      await removeFromShelf(deletingBook.id);
      const removedTitle = deletingBook.book.title;
      setBooks((prev) => prev.filter((b) => b.id !== deletingBook.id));
      setPredictions((prev) => prev.filter((p) => p.user_book_id !== deletingBook.id));
      setDeletingBook(null);
      showSuccess(`"${removedTitle}" dihapus dari rak buku.`);
    } catch (err) {
      setDeleteError(getErrorMessage(err));
    } finally {
      setDeletingBusy(false);
    }
  }

  function handleBookAdded(added: UserBook, message: string) {
    setBooks((prev) => [added, ...prev.filter((b) => b.id !== added.id)]);
    setFilter(added.status);
    setShowAddModal(false);
    showSuccess(message);
    void refreshPredictions();
  }

  function handleBookUpdated(updated: UserBook) {
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setEditingBook(null);
    showSuccess(`Perubahan untuk "${updated.book.title}" berhasil disimpan.`);
    void refreshPredictions();
  }

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#121c28]">
              Koleksi Buku
            </h1>
            <p className="text-xs sm:text-sm text-[#6e7881] mt-0.5">
              {authStatus === "authenticated" && !loading && !loadError
                ? `${books.length} buku di rak pribadimu`
                : "Kelola buku bacaan dan progresmu"}
            </p>
          </div>
          {authStatus === "authenticated" && !loadError && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              aria-label="Tambah buku baru"
              className="h-11 px-3.5 rounded-2xl tactile-btn-primary flex items-center justify-center gap-1.5 font-display font-bold text-xs uppercase shrink-0 cursor-pointer"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
              <span className="hidden sm:inline">Tambah</span>
            </button>
          )}
        </div>

        {successMessage && (
          <div
            role="status"
            className="rounded-2xl p-3.5 bg-[#eafaf1] border-2 border-[#2ed573] text-[#166534] text-xs sm:text-sm font-semibold flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              aria-label="Tutup pesan sukses"
              className="text-[#166534]/70 hover:text-[#166534] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-2xl p-3.5 bg-[#ffdad6] border-2 border-[#ffb3ae] text-[#93000a] text-xs sm:text-sm font-semibold flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Tutup pesan error"
              className="text-[#93000a]/70 hover:text-[#93000a] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Memuat koleksi buku">
            <div className="h-11 rounded-2xl bg-white border-2 border-[#e2e8f0] animate-pulse" />
            <div className="flex gap-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-8 w-24 rounded-full bg-white border-2 border-[#e2e8f0] animate-pulse"
                />
              ))}
            </div>
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="tactile-card rounded-2xl p-4 flex items-center gap-3.5 animate-pulse"
              >
                <div className="w-14 h-20 rounded-lg bg-[#e2e8f0] shrink-0" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-2/3 rounded bg-[#e2e8f0]" />
                  <div className="h-3 w-1/3 rounded bg-[#e2e8f0]" />
                  <div className="h-2.5 w-full rounded-full bg-[#e2e8f0]" />
                  <div className="h-7 w-24 rounded-xl bg-[#e2e8f0] ml-auto" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="tactile-card rounded-2xl p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#ffdad6] border-2 border-[#ffb3ae] text-[#93000a] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-[#121c28]">
                Gagal Memuat Rak Buku
              </h2>
              <p className="text-xs sm:text-sm text-[#6e7881] mt-1">{loadError}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadLibrary()}
              className="tactile-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl font-display font-bold text-xs uppercase cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Coba Lagi
            </button>
          </div>
        ) : authStatus === "guest" ? (
          <div className="tactile-card rounded-2xl p-6 sm:p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#ebf8ff] border-2 border-[#88ceff] text-[#1cb0f6] flex items-center justify-center mx-auto">
              <LogIn className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display font-bold text-lg text-[#121c28]">
                Masuk untuk Mengakses Rak Bukumu
              </h2>
              <p className="text-xs sm:text-sm text-[#6e7881] max-w-sm mx-auto">
                Simpan koleksi buku, pantau progres halaman, beri rating, dan lihat estimasi selesai membacamu.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 tactile-btn-primary px-5 py-2.5 rounded-xl font-display font-bold text-sm uppercase tracking-wide"
            >
              Masuk / Daftar
            </Link>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6e7881] absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari judul, penulis, atau kategori di rak..."
                aria-label="Cari buku di rak"
                className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-white border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-3 top-3 text-[#6e7881] hover:text-[#121c28] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilter(tab.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-display font-bold border-2 whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? "bg-[#1cb0f6] border-[#1899d6] text-white shadow-[0_2px_0_0_#1899d6]"
                        : "bg-white border-[#e2e8f0] text-[#3e4850] hover:bg-[#f8f9ff]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                        active ? "bg-white/25 text-white" : "bg-[#f1f5f9] text-[#6e7881]"
                      }`}
                    >
                      {counts[tab.key]}
                    </span>
                  </button>
                );
              })}
            </div>

            {predictionError && books.some((b) => b.status !== "completed") && (
              <div className="rounded-2xl px-3.5 py-2.5 bg-[#fff8e1] border-2 border-[#ffc800] text-[#755b00] text-xs font-semibold flex items-center justify-between gap-2">
                <span>Estimasi selesai membaca belum bisa dimuat: {predictionError}</span>
                <button
                  type="button"
                  onClick={() => void refreshPredictions()}
                  className="underline font-display font-bold shrink-0 cursor-pointer"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {books.length === 0 ? (
              <div className="tactile-card rounded-2xl p-6 sm:p-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-[#ebf8ff] border-2 border-[#88ceff] text-[#1cb0f6] flex items-center justify-center mx-auto">
                  <BookOpen className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display font-bold text-base text-[#121c28]">
                    Rak Bukumu Masih Kosong
                  </h2>
                  <p className="text-xs sm:text-sm text-[#6e7881]">
                    Cari buku dari katalog SIBOOK atau tambahkan buku barumu untuk mulai membaca.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="tactile-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-display font-bold text-xs uppercase cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  Cari & Tambah Buku
                </button>
              </div>
            ) : filteredBooks.length === 0 ? (
              <div className="tactile-card rounded-2xl p-6 text-center space-y-3">
                <p className="text-sm text-[#6e7881]">
                  Tidak ada buku yang cocok dengan filter atau pencarian ini.
                </p>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setFilter("all");
                      setQuery("");
                    }}
                    className="tactile-btn-secondary px-3.5 py-2 rounded-xl text-xs font-display font-bold cursor-pointer"
                  >
                    Tampilkan Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className="tactile-btn-primary px-3.5 py-2 rounded-xl text-xs font-display font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Cari di Katalog
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredBooks.map((item) => {
                  const total = Math.max(1, totalPages(item));
                  const pct = Math.min(100, Math.round((item.current_page / total) * 100));
                  const badge = STATUS_BADGE[item.status];
                  const prediction =
                    item.status !== "completed" ? predictionMap.get(item.id) : undefined;
                  const predictionInfo = prediction ? describePrediction(prediction) : null;

                  return (
                    <article key={item.id} className="tactile-card rounded-2xl p-4 space-y-3">
                      <div className="flex items-start gap-3.5">
                        <BookCover title={item.book.title} coverUrl={item.book.cover_url} />

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap mb-1">
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[10px] font-display font-bold ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-[#f7f9fc] border border-[#e2e8f0] text-[#6e7881] text-[10px] font-semibold">
                                  {item.book.category}
                                </span>
                              </div>
                              <h3 className="font-display font-bold text-sm sm:text-base text-[#121c28] truncate">
                                {item.book.title}
                              </h3>
                              <p className="text-xs text-[#6e7881] truncate">
                                {item.book.author}
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-[#ebf8ff] text-[#006590] text-[11px] font-display font-bold shrink-0">
                              {pct}%
                            </span>
                          </div>

                          <div className="w-full h-2.5 bg-[#e2e8f0] rounded-full mt-2.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                item.status === "completed" ? "bg-[#2ed573]" : "bg-[#1cb0f6]"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-[#6e7881]">
                              Hal {item.current_page} / {total}
                              {item.total_pages !== null && (
                                <span className="text-[10px] text-[#006590] ml-1">(edisimu)</span>
                              )}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingBook(item)}
                                aria-label={`Atur buku ${item.book.title}`}
                                className="tactile-btn-secondary w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeletingBook(item);
                                }}
                                aria-label={`Hapus buku ${item.book.title}`}
                                className="tactile-btn-secondary w-8 h-8 rounded-xl flex items-center justify-center text-[#93000a] hover:bg-[#fff1f0] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              {item.status !== "completed" && (
                                <Link
                                  href={`/target?bookId=${item.id}`}
                                  className="tactile-btn-primary px-3 py-1 leading-none rounded-lg text-[11px] font-display font-bold uppercase inline-flex items-center gap-1 shadow-[0_2px_0_0_#1899d6]"
                                >
                                  Baca <Play className="w-2.5 h-2.5 fill-white" />
                                </Link>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {item.status === "completed" && (
                        <div className="pt-2.5 border-t border-[#e2e8f0] flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-display font-bold text-[#3e4850]">
                            {item.rating ? `Ratingmu: ${item.rating}/5` : "Beri rating buku ini:"}
                          </span>
                          <StarRating
                            value={item.rating}
                            disabled={ratingBusyId === item.id}
                            onChange={(rating) => void handleQuickRating(item, rating)}
                          />
                        </div>
                      )}

                      {predictionInfo && (
                        <div className="pt-2.5 border-t border-[#e2e8f0] flex items-start gap-2 text-xs text-[#3e4850]">
                          <Clock className="w-3.5 h-3.5 text-[#1cb0f6] shrink-0 mt-0.5" />
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-semibold text-[#121c28]">
                              Estimasi selesai: {predictionInfo.byTarget}
                              {predictionInfo.byHabit && (
                                <span className="text-[#6e7881] font-normal">
                                  {" "}
                                  • Kebiasaanmu: {predictionInfo.byHabit}
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#6e7881]">{predictionInfo.note}</p>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {showAddModal && (
        <AddBookModal
          categories={categories}
          shelfBookIds={shelfBookIds}
          onClose={() => setShowAddModal(false)}
          onAdded={handleBookAdded}
        />
      )}

      {editingBook && (
        <EditBookModal
          item={editingBook}
          onClose={() => setEditingBook(null)}
          onUpdated={handleBookUpdated}
        />
      )}

      {deletingBook && (
        <div
          className="fixed inset-0 z-50 bg-[#121c28]/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-book-title"
        >
          <div className="w-full max-w-sm tactile-card rounded-3xl p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="w-11 h-11 rounded-2xl bg-[#ffdad6] border-2 border-[#ffb3ae] text-[#93000a] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingBook(null)}
                aria-label="Tutup konfirmasi hapus"
                className="text-[#6e7881] hover:text-[#121c28] cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1">
              <h2 id="delete-book-title" className="font-display font-bold text-lg text-[#121c28]">
                Hapus dari Rak?
              </h2>
              <p className="text-xs sm:text-sm text-[#6e7881] leading-relaxed">
                Menghapus{" "}
                <span className="font-bold text-[#121c28]">{deletingBook.book.title}</span> juga
                akan menghapus semua sesi membaca dan refleksi yang terkait dengan buku ini.
              </p>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#ffdad6] border-2 border-[#ffb3ae] text-xs font-semibold text-[#93000a]"
              >
                {deleteError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingBook(null)}
                className="tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl py-2.5 px-4 bg-[#e11d48] text-white border-2 border-[#be123c] shadow-[0_4px_0_0_#be123c] font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  "Ya, Hapus"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function AddBookModal({
  categories,
  shelfBookIds,
  onClose,
  onAdded,
}: {
  categories: string[];
  shelfBookIds: Set<string>;
  onClose: () => void;
  onAdded: (added: UserBook, message: string) => void;
}) {
  const [tab, setTab] = useState<AddModalTab>("catalog");
  const [addStatus, setAddStatus] = useState<BookStatus>("want_to_read");

  const [keyword, setKeyword] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [results, setResults] = useState<Book[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addingBookId, setAddingBookId] = useState<string | null>(null);
  const searchReqIdRef = useRef(0);

  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newPages, setNewPages] = useState("");
  const [newCategory, setNewCategory] = useState(categories[0] ?? "");
  const [newIsbn, setNewIsbn] = useState("");
  const [newCoverUrl, setNewCoverUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!newCategory && categories.length > 0) {
      setNewCategory(categories[0]);
    }
  }, [categories, newCategory]);

  useEffect(() => {
    if (tab !== "catalog") return;

    const reqId = ++searchReqIdRef.current;
    setSearching(true);
    setSearchError(null);

    const timer = setTimeout(() => {
      searchCatalog(keyword, selectedCategory || undefined)
        .then((data) => {
          if (reqId !== searchReqIdRef.current) return;
          setResults(data);
        })
        .catch((err: unknown) => {
          if (reqId !== searchReqIdRef.current) return;
          setSearchError(getErrorMessage(err));
          setResults([]);
        })
        .finally(() => {
          if (reqId === searchReqIdRef.current) setSearching(false);
        });
    }, 280);

    return () => {
      clearTimeout(timer);
    };
  }, [keyword, selectedCategory, tab]);

  function openManualWithKeyword() {
    if (keyword.trim()) setNewTitle(keyword.trim());
    if (selectedCategory) setNewCategory(selectedCategory);
    setFormError(null);
    setTab("manual");
  }

  async function handleAddFromCatalog(book: Book) {
    if (shelfBookIds.has(book.id)) return;
    setAddingBookId(book.id);
    setSearchError(null);
    try {
      const added = await addToShelf(book.id, addStatus);
      onAdded(added, `"${added.book.title}" ditambahkan ke rak buku.`);
    } catch (err) {
      setSearchError(getErrorMessage(err));
    } finally {
      setAddingBookId(null);
    }
  }

  async function handleCreateAndAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = newTitle.trim();
    const trimmedAuthor = newAuthor.trim();
    const parsedPages = Number(newPages);
    const cleanedIsbn = newIsbn.trim() ? normalizeIsbn(newIsbn) : "";
    const trimmedCover = newCoverUrl.trim();

    if (!trimmedTitle) {
      setFormError("Judul buku wajib diisi.");
      return;
    }
    if (!trimmedAuthor) {
      setFormError("Penulis wajib diisi.");
      return;
    }
    if (!Number.isInteger(parsedPages) || parsedPages < 1 || parsedPages > 10000) {
      setFormError("Total halaman harus berupa angka bulat antara 1 sampai 10.000.");
      return;
    }
    if (!newCategory || !categories.includes(newCategory)) {
      setFormError("Pilih kategori buku yang tersedia.");
      return;
    }
    if (cleanedIsbn && !isValidIsbn(cleanedIsbn)) {
      setFormError("ISBN harus 10 digit (boleh berakhiran X) atau 13 digit angka.");
      return;
    }

    setSubmitting(true);
    try {
      const existingMatches = await searchCatalog(trimmedTitle);
      const exactMatch = existingMatches.find((book) => {
        if (cleanedIsbn && book.isbn && normalizeIsbn(book.isbn) === cleanedIsbn) {
          return true;
        }
        return (
          normalizeText(book.title) === normalizeText(trimmedTitle) &&
          normalizeText(book.author) === normalizeText(trimmedAuthor) &&
          book.total_pages === parsedPages
        );
      });

      if (exactMatch) {
        if (shelfBookIds.has(exactMatch.id)) {
          setFormError(`"${exactMatch.title}" sudah ada di rak bukumu.`);
          return;
        }
        const added = await addToShelf(exactMatch.id, addStatus);
        onAdded(
          added,
          `"${added.book.title}" sudah ada di katalog dan langsung ditambahkan ke rak.`
        );
        return;
      }

      const created = await addToCatalog({
        title: trimmedTitle,
        author: trimmedAuthor,
        total_pages: parsedPages,
        category: newCategory,
        isbn: cleanedIsbn || undefined,
        cover_url: trimmedCover || undefined,
      });
      const added = await addToShelf(created.id, addStatus);
      onAdded(added, `"${added.book.title}" ditambahkan ke katalog dan rak buku.`);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#121c28]/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-book-title"
    >
      <div className="w-full max-w-md max-h-[90vh] bg-white border-t-2 sm:border-2 border-[#e2e8f0] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col gap-4">
        <div className="w-10 h-1 bg-[#cbd5e1] rounded-full mx-auto sm:hidden shrink-0" />

        <div className="flex items-center justify-between shrink-0">
          <div>
            <h2 id="add-book-title" className="font-display font-bold text-lg text-[#121c28]">
              Tambah Buku ke Rak
            </h2>
            <p className="text-xs text-[#6e7881]">
              Cari di katalog dulu agar tidak ada buku ganda.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting || addingBookId !== null}
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-[#6e7881] hover:text-[#121c28] cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#f1f5f9] shrink-0">
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setTab("catalog");
            }}
            className={`py-2 px-3 rounded-xl text-xs font-display font-bold transition-colors cursor-pointer ${
              tab === "catalog"
                ? "bg-white text-[#006590] shadow-[0_2px_0_0_#cbd5e1]"
                : "text-[#6e7881] hover:text-[#121c28]"
            }`}
          >
            Cari Katalog
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchError(null);
              setTab("manual");
            }}
            className={`py-2 px-3 rounded-xl text-xs font-display font-bold transition-colors cursor-pointer ${
              tab === "manual"
                ? "bg-white text-[#006590] shadow-[0_2px_0_0_#cbd5e1]"
                : "text-[#6e7881] hover:text-[#121c28]"
            }`}
          >
            Buku Baru
          </button>
        </div>

        <div className="shrink-0">
          <p className="text-xs font-display font-bold text-[#121c28] mb-1.5">
            Masukkan ke Status
          </p>
          <div className="grid grid-cols-3 gap-2">
            {STATUS_OPTIONS.map((opt) => {
              const active = addStatus === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setAddStatus(opt.key)}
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

        {tab === "catalog" ? (
          <div className="flex flex-col gap-3 min-h-0 flex-1">
            <div className="space-y-2.5 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6e7881] absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Cari judul atau penulis di katalog..."
                  aria-label="Cari di katalog buku"
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
                />
                {keyword && (
                  <button
                    type="button"
                    onClick={() => setKeyword("")}
                    aria-label="Bersihkan kata kunci"
                    className="absolute right-3 top-3 text-[#6e7881] hover:text-[#121c28] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter kategori katalog"
                className="w-full px-3.5 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-xs font-semibold text-[#3e4850] focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
              >
                <option value="">Semua Kategori</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {searchError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#ffdad6] border-2 border-[#ffb3ae] text-xs font-semibold text-[#93000a] shrink-0"
              >
                {searchError}
              </div>
            )}

            <div className="overflow-y-auto space-y-2 pr-1 flex-1 min-h-[160px] max-h-[38vh]">
              {searching ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#6e7881]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1cb0f6]" />
                  Mencari di katalog...
                </div>
              ) : results.length === 0 ? (
                <div className="p-5 rounded-2xl bg-[#f7f9fc] border-2 border-dashed border-[#cbd5e1] text-center space-y-2.5">
                  <p className="text-xs text-[#6e7881]">Buku tidak ditemukan di katalog.</p>
                  <button
                    type="button"
                    onClick={openManualWithKeyword}
                    className="tactile-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-display font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambahkan sebagai Buku Baru
                  </button>
                </div>
              ) : (
                <>
                  {results.map((book) => {
                    const alreadyInShelf = shelfBookIds.has(book.id);
                    const isAdding = addingBookId === book.id;

                    return (
                      <div
                        key={book.id}
                        className="rounded-2xl p-3 bg-[#f7f9fc] border-2 border-[#e2e8f0] flex items-center gap-3"
                      >
                        <BookCover title={book.title} coverUrl={book.cover_url} size="sm" />
                        <div className="flex-1 min-w-0">
                          <h3 className="font-display font-bold text-xs sm:text-sm text-[#121c28] truncate">
                            {book.title}
                          </h3>
                          <p className="text-[11px] text-[#6e7881] truncate">{book.author}</p>
                          <p className="text-[10px] text-[#6e7881] mt-0.5 truncate">
                            {book.category} • {book.total_pages} hlm
                          </p>
                        </div>
                        {alreadyInShelf ? (
                          <span className="px-2.5 py-1.5 rounded-xl bg-[#eafaf1] border border-[#2ed573] text-[#166534] text-[10px] font-display font-bold inline-flex items-center gap-1 shrink-0">
                            <Check className="w-3 h-3" />
                            Di Rak
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={addingBookId !== null}
                            onClick={() => void handleAddFromCatalog(book)}
                            className="tactile-btn-primary px-3 py-1.5 rounded-xl text-[11px] font-display font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
                          >
                            {isAdding ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                Tambah
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={openManualWithKeyword}
                    className="w-full py-2.5 text-center text-xs font-display font-bold text-[#1cb0f6] hover:underline cursor-pointer"
                  >
                    Tidak menemukan bukumu? Tambah buku baru →
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleCreateAndAdd(e)}
            className="space-y-3 overflow-y-auto pr-1 flex-1"
          >
            {formError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#ffdad6] border-2 border-[#ffb3ae] text-xs font-semibold text-[#93000a]"
              >
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-display font-bold text-[#121c28] mb-1">
                Judul Buku *
              </label>
              <input
                type="text"
                required
                maxLength={300}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Contoh: Laut Bercerita"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-[#121c28] mb-1">
                Penulis *
              </label>
              <input
                type="text"
                required
                maxLength={200}
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
                placeholder="Contoh: Leila S. Chudori"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-display font-bold text-[#121c28] mb-1">
                  Kategori *
                </label>
                <select
                  required
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-xs font-semibold text-[#121c28] focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
                >
                  {categories.length === 0 ? (
                    <option value="">Memuat kategori...</option>
                  ) : (
                    categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-display font-bold text-[#121c28] mb-1">
                  Total Halaman *
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  required
                  value={newPages}
                  onChange={(e) => setNewPages(e.target.value)}
                  placeholder="320"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-display font-bold text-[#121c28] mb-1">
                  ISBN (opsional)
                </label>
                <input
                  type="text"
                  value={newIsbn}
                  onChange={(e) => setNewIsbn(e.target.value)}
                  placeholder="9786024246945"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-xs focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-display font-bold text-[#121c28] mb-1">
                  URL Sampul (opsional)
                </label>
                <input
                  type="url"
                  value={newCoverUrl}
                  onChange={(e) => setNewCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-xs focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || categories.length === 0}
                className="tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Simpan Buku"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function EditBookModal({
  item,
  onClose,
  onUpdated,
}: {
  item: UserBook;
  onClose: () => void;
  onUpdated: (updated: UserBook) => void;
}) {
  const [status, setStatus] = useState<BookStatus>(item.status);
  const [currentPage, setCurrentPage] = useState(String(item.current_page));
  const [editionPages, setEditionPages] = useState(
    item.total_pages !== null ? String(item.total_pages) : ""
  );
  const [rating, setRating] = useState<number | null>(item.rating);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveTotal = editionPages.trim()
    ? Number(editionPages)
    : item.book.total_pages;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedEdition = editionPages.trim() ? Number(editionPages) : null;
    if (
      parsedEdition !== null &&
      (!Number.isInteger(parsedEdition) || parsedEdition < 1 || parsedEdition > 10000)
    ) {
      setError("Jumlah halaman edisimu harus angka bulat antara 1 sampai 10.000.");
      return;
    }

    const maxPages = parsedEdition ?? item.book.total_pages;
    const parsedPage = status === "completed" ? maxPages : Number(currentPage);

    if (!Number.isInteger(parsedPage) || parsedPage < 0 || parsedPage > maxPages) {
      setError(`Halaman terakhir harus angka bulat antara 0 sampai ${maxPages}.`);
      return;
    }

    const changes: Parameters<typeof updateShelf>[1] = {
      status,
      current_page: parsedPage,
      total_pages: parsedEdition,
    };

    if (status === "completed" && rating !== null) {
      changes.rating = rating;
    }

    setSaving(true);
    try {
      const updated = await updateShelf(item.id, changes);
      onUpdated(updated);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#121c28]/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-book-title"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md bg-white border-t-2 sm:border-2 border-[#e2e8f0] rounded-t-3xl sm:rounded-3xl p-6 space-y-4 shadow-xl"
      >
        <div className="w-10 h-1 bg-[#cbd5e1] rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BookCover title={item.book.title} coverUrl={item.book.cover_url} size="sm" />
            <div className="min-w-0">
              <h2
                id="edit-book-title"
                className="font-display font-bold text-base text-[#121c28] truncate"
              >
                {item.book.title}
              </h2>
              <p className="text-xs text-[#6e7881] truncate">
                {item.book.author} • {item.book.category}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Tutup modal edit"
            className="text-[#6e7881] hover:text-[#121c28] cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#ffdad6] border-2 border-[#ffb3ae] text-xs font-semibold text-[#93000a]"
          >
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-display font-bold text-[#121c28] mb-2">
            Status Baca
          </label>
          <div className="grid grid-cols-3 gap-2">
            {STATUS_OPTIONS.map((opt) => {
              const active = status === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setStatus(opt.key);
                    if (opt.key === "completed") {
                      const nextMax =
                        editionPages.trim() && Number.isInteger(Number(editionPages))
                          ? Number(editionPages)
                          : item.book.total_pages;
                      setCurrentPage(String(nextMax));
                    }
                  }}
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

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-display font-bold text-[#121c28] mb-1">
              Halaman Terakhir
            </label>
            <input
              type="number"
              min={0}
              max={Number.isFinite(effectiveTotal) && effectiveTotal > 0 ? effectiveTotal : undefined}
              step={1}
              required
              disabled={status === "completed"}
              value={
                status === "completed" && Number.isFinite(effectiveTotal) && effectiveTotal > 0
                  ? String(effectiveTotal)
                  : currentPage
              }
              onChange={(e) => setCurrentPage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white disabled:opacity-65"
            />
          </div>

          <div>
            <label className="block text-xs font-display font-bold text-[#121c28] mb-1">
              Total Edisimu (opsional)
            </label>
            <input
              type="number"
              min={1}
              max={10000}
              step={1}
              value={editionPages}
              onChange={(e) => setEditionPages(e.target.value)}
              placeholder={`Katalog: ${item.book.total_pages}`}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
            />
          </div>
        </div>

        {status === "completed" && (
          <div className="p-3.5 rounded-2xl bg-[#f7f9fc] border-2 border-[#e2e8f0] flex items-center justify-between gap-2">
            <div>
              <p className="font-display text-xs font-bold text-[#121c28]">
                Rating Buku (1–5)
              </p>
              <p className="text-[11px] text-[#6e7881]">
                {rating ? `Pilihanmu: ${rating} bintang` : "Belum diberi rating"}
              </p>
            </div>
            <StarRating value={rating} size="md" disabled={saving} onChange={setRating} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              "Simpan Perubahan"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
