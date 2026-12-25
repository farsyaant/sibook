import { createClient } from "@/lib/supabase/client";

type Result<T> = { data: T | null; error: { message: string; code?: string } | null };

const MESSAGES: Record<string, string> = {
  "23503": "Data yang dipilih tidak ditemukan.",
  "23505": "Data ini sudah ada.",
  "23514": "Isian tidak sesuai aturan.",
  "42501": "Kamu harus login dulu.",
  PGRST116: "Data tidak ditemukan.",
  PGRST301: "Sesi login berakhir. Silakan masuk lagi.",
  PGRST303: "Sesi login berakhir. Silakan masuk lagi.",
};

/** Mengembalikan data, atau melempar Error dengan pesan yang siap ditampilkan. */
export async function unwrap<T>(query: PromiseLike<Result<T>>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(MESSAGES[error.code ?? ""] ?? error.message);
  return data as T;
}

export function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  return unwrap<T>(createClient().rpc(name, args));
}
