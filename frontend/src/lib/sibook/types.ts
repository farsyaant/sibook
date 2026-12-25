// Bentuk data dari Supabase. Memperluas @/types/sibook supaya komponen yang sudah ada tetap bisa dipakai.
import type {
  Badge as BaseBadge,
  Book as BaseBook,
  Profile as BaseProfile,
  ReadingReflection,
  UserBook as BaseUserBook,
} from "@/types/sibook";

export type { BookStatus, CvState, ReflectionMood } from "@/types/sibook";
export type LeagueTier = BaseProfile["league_tier"];
export type SessionStatus = "active" | "paused" | "completed" | "failed" | "cancelled";

export interface Profile extends BaseProfile {
  username: string;
  timezone: string;
  favorite_categories: string[];
}

export interface Book extends BaseBook {
  category: string;
  description: string | null;
  is_curated: boolean;
}

export interface UserBook extends BaseUserBook {
  total_pages: number | null; // hanya diisi jika edisi pengguna berbeda; pakai totalPages()
  rating: number | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  book: Book;
}

export interface Recommendation {
  book_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  total_pages: number;
  category: string;
  score: number;
  reason: string;
}

export interface Prediction {
  user_book_id: string;
  source: "this_book" | "other_books" | "general";
  sessions_needed: number;
  remaining_pages: number;
  pages_per_minute: number | null;
  minutes_min: number;
  minutes_max: number;
  target_minutes_per_day: number;
  target_days_min: number;
  target_days_max: number;
  habit_minutes_per_day: number | null;
  habit_days_min: number | null;
  habit_days_max: number | null;
}

export interface ReadingSession {
  id: string;
  user_book_id: string;
  status: SessionStatus;
  target_minutes: number;
  target_pages: number | null;
  started_at: string;
  paused_at: string | null;
  ended_at: string | null;
  start_page: number;
  end_page: number | null;
  elapsed_s: number;
  active_s: number;
  paused_s: number;
  reading_s: number | null;
  uncertain_s: number | null;
  absent_s: number | null;
  gap_s: number | null;
  warning_count: number;
  passed: boolean;
  xp_earned: number;
}

export interface SessionProgress {
  active_s: number;
  target_s: number;
  time_ok: boolean;
  reading_s: number;
  required_reading_s: number;
  reading_ok: boolean;
  warning_count: number;
  max_warnings: number;
  passed: boolean;
}

export interface Settings {
  min_reading_ratio: number;
  max_warnings: number;
  warn_uncertain_s: number;
  warn_absent_s: number;
  reflection_min_words: number;
  reflection_window_hours: number;
}

export type Reflection = ReadingReflection;

export interface Stats {
  total_xp: number;
  weekly_xp: number;
  current_streak: number;
  longest_streak: number;
  league_tier: LeagueTier;
  daily_target_minutes: number;
  minutes_today: number;
  week: { date: string; done: boolean }[]; // Senin sampai Minggu
}

export interface Badge extends BaseBadge {
  earned_at?: string;
}

export interface AvatarItem {
  id: string;
  code: string;
  name: string;
  slot: "skin" | "hat" | "accessory" | "background";
  required_xp: number;
  image_url: string | null;
  unlocked: boolean;
  equipped: boolean;
}

export interface LeagueRow {
  rank: number;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  weekly_xp: number;
  tier: LeagueTier;
  zone: "promote" | "stay" | "demote";
  is_self: boolean;
}

export interface FriendRank {
  rank: number;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  weekly_xp: number;
  streak: number;
  shared_streak: number | null;
  is_self: boolean;
}

export interface Friendship {
  friendship_id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  status: "pending" | "accepted";
  incoming: boolean;
}

export interface FriendActivity {
  session_id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  book_title: string;
  pages: number;
  minutes: number;
  streak: number;
  ended_at: string;
  cheer_count: number;
  cheered: boolean;
}

export type ChallengeMetric = "minutes" | "pages" | "sessions";

/** Satu baris per peserta. Tantangan teman yang belum diikuti tampil tanpa peserta. */
export interface ChallengeRow {
  challenge_id: string;
  title: string;
  metric: ChallengeMetric;
  target_value: number;
  starts_on: string;
  ends_on: string;
  joined: boolean;
  participant_id: string | null;
  participant_name: string | null;
  progress: number | null;
  completed: boolean | null;
}
