import { createClient } from "@/lib/supabase/client";
import { rpc, unwrap } from "./db";
import type { ReadingSession, Reflection, ReflectionMood, SessionProgress } from "./types";

// Untuk menjalankan sesi di halaman, pakai useReadingSession. Function di bagian ini dipanggil olehnya.
export const startSession = (userBookId: string, targetMinutes: number, targetPages?: number) =>
  rpc<ReadingSession>("start_session", {
    p_user_book_id: userBookId,
    p_target_minutes: targetMinutes,
    p_target_pages: targetPages ?? null,
  });
export const pauseSession = (id: string) => rpc<ReadingSession>("pause_session", { p_session_id: id });
export const resumeSession = (id: string) => rpc<ReadingSession>("resume_session", { p_session_id: id });
export const cancelSession = (id: string) => rpc<void>("cancel_session", { p_session_id: id });
export const recordWarning = (id: string) => rpc<ReadingSession>("record_warning", { p_session_id: id });
export const getSessionProgress = (id: string, readingS: number) =>
  rpc<SessionProgress>("get_session_progress", { p_session_id: id, p_reading_s: readingS });
export const finishSession = (
  id: string,
  endPage: number,
  camera: { readingS: number; uncertainS: number; absentS: number; gapS: number }
) =>
  rpc<ReadingSession>("finish_session", {
    p_session_id: id,
    p_end_page: endPage,
    p_reading_s: camera.readingS,
    p_uncertain_s: camera.uncertainS,
    p_absent_s: camera.absentS,
    p_gap_s: camera.gapS,
  });

/** Sesi yang belum diakhiri, misalnya karena halaman tertutup. */
export function getOpenSession(): Promise<ReadingSession | null> {
  return unwrap<ReadingSession | null>(
    createClient().from("reading_sessions").select("*").in("status", ["active", "paused"]).maybeSingle()
  );
}

export function getSession(id: string): Promise<ReadingSession> {
  return unwrap<ReadingSession>(createClient().from("reading_sessions").select("*").eq("id", id).single());
}

export function getSessionHistory(limit = 20): Promise<ReadingSession[]> {
  return unwrap<ReadingSession[]>(
    createClient()
      .from("reading_sessions")
      .select("*")
      .in("status", ["completed", "failed"])
      .order("ended_at", { ascending: false })
      .limit(limit)
  );
}

// ---------- Refleksi dan catatan ----------

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Dengan sessionId = refleksi sesi. Streak bertambah jika sesinya lolos, isinya minimal 10 kata,
 * dan disimpan paling lambat 24 jam setelah sesi. Tanpa sessionId = catatan bebas.
 */
export async function saveReflection(reflection: {
  userBookId: string;
  sessionId?: string;
  content: string;
  title?: string;
  mood?: ReflectionMood;
  pageReference?: number;
}): Promise<Reflection> {
  const row = await unwrap<ReflectionRow>(
    createClient()
      .from("reflections")
      .insert({
        user_book_id: reflection.userBookId,
        session_id: reflection.sessionId ?? null,
        content: reflection.content.trim(),
        title: reflection.title?.trim() || null,
        mood: reflection.mood ?? null,
        page_reference: reflection.pageReference ?? null,
      })
      .select(REFLECTION)
      .single()
  );
  return toReflection(row);
}

export async function getReflections(userBookId?: string): Promise<Reflection[]> {
  let query = createClient().from("reflections").select(REFLECTION).order("created_at", { ascending: false });
  if (userBookId) query = query.eq("user_book_id", userBookId);
  return (await unwrap<ReflectionRow[]>(query as unknown as PromiseLike<ReflectionResult>)).map(toReflection);
}

export async function updateReflection(
  id: string,
  changes: Partial<Pick<Reflection, "title" | "content" | "mood" | "page_reference">>
): Promise<void> {
  await unwrap(createClient().from("reflections").update(changes).eq("id", id));
}

export async function deleteReflection(id: string): Promise<void> {
  await unwrap(createClient().from("reflections").delete().eq("id", id));
}

const REFLECTION =
  "id, user_book_id, session_id, title, content, mood, page_reference, created_at, user_book:user_books(book:books(title))";
type ReflectionRow = Omit<Reflection, "book_title"> & { user_book: { book: { title: string } } };
type ReflectionResult = { data: ReflectionRow[] | null; error: { message: string; code?: string } | null };

function toReflection({ user_book, ...row }: ReflectionRow): Reflection {
  return { ...row, book_title: user_book.book.title };
}
