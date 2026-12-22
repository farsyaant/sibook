export type BookStatus = "want_to_read" | "ongoing" | "completed";
export type CvState = "READING" | "UNCERTAIN" | "ABSENT";
export type SessionStatus = "active" | "paused" | "completed" | "cancelled";
export type ReflectionMood =
  | "inspired"
  | "focused"
  | "curious"
  | "reflective"
  | "challenged";

export interface Profile {
  id: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  daily_target_minutes: number;
  total_xp: number;
  current_streak: number;
  longest_streak: number;
  last_read_date: string | null;
  league_tier: "bronze" | "silver" | "gold" | "platinum" | "diamond";
}

export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string | null;
  cover_url: string | null;
  total_pages: number;
  category: string | null;
}

export interface UserBook {
  id: string;
  user_id: string;
  book_id: string;
  status: BookStatus;
  current_page: number;
  target_minutes: number | null;
  book: Book;
}

export interface ReadingSessionSummary {
  id: string;
  user_book_id: string;
  book_title: string;
  status: SessionStatus;
  target_minutes: number;
  started_at: string;
  ended_at: string | null;
  elapsed_s: number;
  active_s: number;
  reading_s: number;
  uncertain_s: number;
  absent_s: number;
  paused_s: number;
  gap_s: number;
  start_page: number;
  end_page: number | null;
  xp_earned: number;
}

export interface ReadingReflection {
  id: string;
  user_book_id: string;
  book_title: string;
  session_id: string | null;
  title: string | null;
  content: string;
  mood: ReflectionMood | null;
  page_reference: number | null;
  created_at: string;
}

export interface Badge {
  id: string;
  code: string;
  name: string;
  description: string;
  category: "streak" | "session" | "book" | "reflection" | "xp";
  xp_reward: number;
  earned: boolean;
  earned_at?: string;
}
