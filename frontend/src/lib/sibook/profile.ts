import { createClient } from "@/lib/supabase/client";
import { rpc, unwrap } from "./db";
import type { AvatarItem, Badge, Profile, Settings, Stats } from "./types";

/** Profil pengguna yang sedang login, atau null jika belum login. */
export async function getMyProfile(): Promise<Profile | null> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  return unwrap<Profile>(supabase.from("profiles").select("*").eq("id", data.session.user.id).single());
}

export async function updateProfile(
  changes: Partial<
    Pick<Profile, "username" | "display_name" | "avatar_url" | "daily_target_minutes" | "favorite_categories">
  >
): Promise<Profile> {
  const profile = await getMyProfile();
  if (!profile) throw new Error("Kamu harus login dulu.");
  return unwrap<Profile>(
    createClient().from("profiles").update(changes).eq("id", profile.id).select("*").single()
  );
}

export async function signOut(): Promise<void> {
  const { error } = await createClient().auth.signOut();
  if (error) throw new Error(error.message);
}

/** XP, streak, tier liga, menit hari ini, dan tanda streak Senin sampai Minggu. */
export function getMyStats(): Promise<Stats> {
  return rpc<Stats>("get_my_stats");
}

export function getSettings(): Promise<Settings> {
  return unwrap<Settings>(createClient().from("app_settings").select("*").single());
}

export async function getBadges(): Promise<Badge[]> {
  type Row = Omit<Badge, "earned" | "earned_at"> & { user_badges: { earned_at: string }[] };
  const rows = await unwrap<Row[]>(
    createClient()
      .from("badges")
      .select("id, code, name, description, category, xp_reward, user_badges(earned_at)")
      .order("xp_reward")
  );
  return rows.map(({ user_badges, ...badge }) => ({
    ...badge,
    earned: user_badges.length > 0,
    earned_at: user_badges[0]?.earned_at,
  }));
}

export async function getAvatarItems(): Promise<AvatarItem[]> {
  type Row = Omit<AvatarItem, "unlocked" | "equipped"> & { user_avatar_items: { equipped: boolean }[] };
  const rows = await unwrap<Row[]>(
    createClient()
      .from("avatar_items")
      .select("id, code, name, slot, required_xp, image_url, user_avatar_items(equipped)")
      .order("required_xp")
  );
  return rows.map(({ user_avatar_items, ...item }) => ({
    ...item,
    unlocked: user_avatar_items.length > 0,
    equipped: user_avatar_items[0]?.equipped ?? false,
  }));
}

export function equipAvatarItem(itemId: string, equipped = true): Promise<void> {
  return rpc<void>("equip_avatar_item", { p_item_id: itemId, p_equipped: equipped });
}
