import { createClient } from "@/lib/supabase/client";
import { rpc, unwrap } from "./db";
import type { Book, BookStatus, Prediction, Recommendation, UserBook } from "./types";

const SHELF = "*, book:books(*)";

/** Jumlah halaman edisi milik pengguna, atau dari katalog. */
export function totalPages(item: UserBook): number {
  return item.total_pages ?? item.book.total_pages;
}

export async function getCategories(): Promise<string[]> {
  const rows = await unwrap<{ name: string }[]>(
    createClient().from("book_categories").select("name").order("sort_order")
  );
  return rows.map((row) => row.name);
}

export function searchCatalog(keyword = "", category?: string): Promise<Book[]> {
  let query = createClient().from("books").select("*").order("title").limit(50);
  const text = keyword.replace(/[%_\\,()"*]/g, " ").trim();
  if (text) query = query.or(`title.ilike.%${text}%,author.ilike.%${text}%`);
  if (category) query = query.eq("category", category);
  return unwrap<Book[]>(query);
}

/** Menambah buku baru ke katalog bersama. Cari dulu dengan searchCatalog supaya tidak dobel. */
export function addToCatalog(book: {
  title: string;
  author: string;
  total_pages: number;
  category: string;
  isbn?: string;
  cover_url?: string;
}): Promise<Book> {
  const isbn = book.isbn?.replace(/[\s-]/g, "").toUpperCase() || null;
  return unwrap<Book>(
    createClient()
      .from("books")
      .insert({ ...book, title: book.title.trim(), author: book.author.trim(), isbn })
      .select("*")
      .single()
  );
}

/** Isi rak pengguna beserta data bukunya. */
export function getShelf(): Promise<UserBook[]> {
  return unwrap<UserBook[]>(
    createClient().from("user_books").select(SHELF).order("created_at", { ascending: false })
  );
}

export function addToShelf(bookId: string, status: BookStatus = "want_to_read"): Promise<UserBook> {
  return unwrap<UserBook>(
    createClient().from("user_books").insert({ book_id: bookId, status }).select(SHELF).single()
  );
}

/** Mengubah status, halaman, jumlah halaman edisi, target, atau rating (1-5, khusus buku selesai). */
export function updateShelf(
  userBookId: string,
  changes: Partial<Pick<UserBook, "status" | "current_page" | "total_pages" | "target_minutes" | "rating">>
): Promise<UserBook> {
  return unwrap<UserBook>(
    createClient().from("user_books").update(changes).eq("id", userBookId).select(SHELF).single()
  );
}

/** Menghapus buku dari rak beserta sesi dan refleksinya. Minta konfirmasi dulu ke pengguna. */
export async function removeFromShelf(userBookId: string): Promise<void> {
  await unwrap(createClient().from("user_books").delete().eq("id", userBookId));
}

export function getRecommendations(limit = 3): Promise<Recommendation[]> {
  return rpc<Recommendation[]>("get_book_recommendations", { p_limit: limit });
}

/** Prediksi untuk satu buku, atau semua buku yang belum selesai. */
export function getPredictions(userBookId?: string): Promise<Prediction[]> {
  return rpc<Prediction[]>("get_reading_predictions", { p_user_book_id: userBookId ?? null });
}

/** Contoh: { byTarget: "sekitar 7 hari lagi", byHabit: "sekitar 10 hari lagi", note: "Berdasarkan ..." } */
export function describePrediction(p: Prediction) {
  const range = (min: number, max: number) => (min === max ? `${min}` : `${min}–${max}`);
  const note = {
    this_book: "Berdasarkan kecepatanmu di buku ini",
    other_books: "Berdasarkan buku lain yang kamu baca",
    general: `Perkiraan umum. Selesaikan ${p.sessions_needed} sesi supaya sesuai kecepatanmu.`,
  }[p.source];
  return {
    byTarget: `sekitar ${range(p.target_days_min, p.target_days_max)} hari lagi`,
    byHabit:
      p.habit_days_min === null || p.habit_days_max === null
        ? null
        : `sekitar ${range(p.habit_days_min, p.habit_days_max)} hari lagi`,
    note,
  };
}
