import { createClient } from "@/lib/supabase/client";
import { rpc, unwrap } from "./db";
import type { ChallengeMetric, ChallengeRow, FriendActivity, FriendRank, Friendship, LeagueRow } from "./types";

/** Grup liga minggu ini. Kosong jika pengguna belum mendapat XP sesi minggu ini. */
export function getLeague(): Promise<LeagueRow[]> {
  return rpc<LeagueRow[]>("get_league_leaderboard");
}

export function getFriendRanking(): Promise<FriendRank[]> {
  return rpc<FriendRank[]>("get_friend_leaderboard");
}

/** Teman dan undangan. `incoming` = undangan yang menunggu jawaban pengguna. */
export function getFriendships(): Promise<Friendship[]> {
  return rpc<Friendship[]>("get_friendships");
}

export function sendFriendRequest(username: string): Promise<Friendship["status"]> {
  return rpc<Friendship["status"]>("send_friend_request", { p_username: username });
}

export function respondFriendRequest(friendshipId: string, accept: boolean): Promise<void> {
  return rpc<void>("respond_friend_request", { p_friendship_id: friendshipId, p_accept: accept });
}

/** Menghapus teman atau membatalkan undangan. */
export async function removeFriend(friendshipId: string): Promise<void> {
  await unwrap(createClient().from("friendships").delete().eq("id", friendshipId));
}

export function getFriendFeed(limit = 20): Promise<FriendActivity[]> {
  return rpc<FriendActivity[]>("get_friend_feed", { p_limit: limit });
}

/** Mengembalikan true jika cheer diberikan, false jika dibatalkan. */
export function toggleCheer(sessionId: string): Promise<boolean> {
  return rpc<boolean>("toggle_cheer", { p_session_id: sessionId });
}

export function getChallenges(): Promise<ChallengeRow[]> {
  return rpc<ChallengeRow[]>("get_challenges");
}

/** Tanggal ditulis YYYY-MM-DD. Mengembalikan id tantangan. */
export function createChallenge(challenge: {
  title: string;
  metric: ChallengeMetric;
  target: number;
  startsOn: string;
  endsOn: string;
}): Promise<string> {
  return rpc<string>("create_challenge", {
    p_title: challenge.title,
    p_metric: challenge.metric,
    p_target_value: challenge.target,
    p_starts_on: challenge.startsOn,
    p_ends_on: challenge.endsOn,
  });
}

export function joinChallenge(challengeId: string): Promise<void> {
  return rpc<void>("join_challenge", { p_challenge_id: challengeId });
}
