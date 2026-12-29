
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Flame,
  LogOut,
  Shield,
  Zap,
  UserRound,
  Palette,
  Check,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { OwlMascot } from "@/components/MascotAndBook";
import {
  getMyProfile,
  getMyStats,
  updateProfile,
  getBadges,
  getAvatarItems,
  equipAvatarItem,
  getCategories,
  signOut,
  type Profile,
  type Stats,
  type Badge,
  type AvatarItem,
} from "@/lib/sibook";

const LEAGUE_LABELS: Record<string, string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
  platinum: "Platinum",
  diamond: "Diamond",
};

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [avatars, setAvatars] = useState<AvatarItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dailyTarget, setDailyTarget] = useState("30");
  const [favoriteCategories, setFavoriteCategories] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [equipping, setEquipping] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [
        profileData,
        statsData,
        badgeData,
        avatarData,
        categoryData,
      ] = await Promise.all([
        getMyProfile(),
        getMyStats(),
        getBadges(),
        getAvatarItems(),
        getCategories(),
      ]);

      setProfile(profileData);
      setStats(statsData);
      setBadges(badgeData);
      setAvatars(avatarData);
      setCategories(categoryData);

      if (profileData) {
        setUsername(profileData.username ?? "");
        setDisplayName(profileData.display_name ?? "");
        setDailyTarget(String(profileData.daily_target_minutes ?? 30));
        setFavoriteCategories(profileData.favorite_categories ?? []);
      }
    } catch (err) {
      console.error("Gagal memuat profil:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Profil gagal dimuat. Silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const target = Number(dailyTarget);
    const cleanUsername = username.trim().toLowerCase();
    const name = displayName.trim();

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setError("Username harus 3–20 karakter, hanya huruf kecil, angka, dan underscore (_).");
      return;
    }

    if (!name) {
      setError("Nama tampilan tidak boleh kosong.");
      return;
    }

    if (!Number.isInteger(target) || target < 5 || target > 240) {
      setError("Target harian harus antara 5 sampai 240 menit.");
      return;
    }

    if (favoriteCategories.length > 3) {
      setError("Maksimal pilih 3 kategori favorit.");
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const updated = await updateProfile({
        username: cleanUsername,
        display_name: name,
        daily_target_minutes: target,
        favorite_categories: favoriteCategories,
      });

      setProfile(updated);
      setUsername(updated.username ?? cleanUsername);
      setDisplayName(updated.display_name ?? "");
      setDailyTarget(String(updated.daily_target_minutes));

      setStats((previous) =>
        previous
          ? { ...previous, daily_target_minutes: target }
          : previous
      );

      setSuccess("Profil berhasil diperbarui!");
    } catch (err) {
      console.error("Gagal memperbarui profil:", err);
      const message = err instanceof Error ? err.message : "Profil gagal disimpan. Silakan coba lagi.";
      setError(
        /duplicate key|unique constraint|already exists/i.test(message)
          ? "Username sudah digunakan akun lain. Coba username yang berbeda."
          : message
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    try {
      await signOut();
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal keluar. Silakan coba lagi.");
    }
  }

  function toggleCategory(category: string) {
    setFavoriteCategories((previous) => {
      if (previous.includes(category)) {
        return previous.filter((item) => item !== category);
      }

      if (previous.length >= 3) {
        setError("Maksimal pilih 3 kategori favorit.");
        return previous;
      }

      setError(null);
      return [...previous, category];
    });

    setSuccess(null);
  }

  async function handleEquipAvatar(item: AvatarItem) {
    if (!item.unlocked) return;

    setEquipping(item.id);
    setError(null);
    setSuccess(null);

    try {
      await equipAvatarItem(item.id, !item.equipped);

      setAvatars((previous) =>
        previous.map((avatar) => {
          if (avatar.slot !== item.slot) return avatar;

          return {
            ...avatar,
            equipped: avatar.id === item.id ? !item.equipped : false,
          };
        })
      );

      setSuccess(
        item.equipped
          ? "Avatar berhasil dilepas."
          : "Avatar berhasil dipasang!"
      );
    } catch (err) {
      console.error("Gagal mengubah avatar:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Avatar gagal diperbarui."
      );
    } finally {
      setEquipping(null);
    }
  }

  const earnedBadges = badges.filter((badge) => badge.earned);

  if (loading) {
    return (
      <AppShell>
        <div className="tactile-card rounded-2xl p-8 text-center text-sm text-[#6e7881]">
          Memuat profil...
        </div>
      </AppShell>
    );
  }

  if (!profile) {
    return (
      <AppShell>
        <div className="tactile-card rounded-2xl p-8 text-center space-y-2">
          <UserRound className="w-8 h-8 mx-auto text-[#1cb0f6]" />
          <h2 className="font-display font-bold text-[#121c28]">
            Profil tidak tersedia
          </h2>
          <p className="text-sm text-[#6e7881]">
            Silakan login untuk melihat profil SiBook.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Profile Card */}
        <section className="tactile-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <OwlMascot className="w-16 h-16 shrink-0" />

            <div>
              <h1 className="font-display text-xl font-bold text-[#121c28]">
                {profile.display_name || profile.username}
              </h1>

              <p className="text-xs text-[#6e7881]">
                Anggota SiBook
              </p>

              <div className="flex flex-wrap gap-2 mt-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fff8e1] border border-[#ffc800] text-[#755b00] text-[11px] font-display font-bold">
                  <Flame className="w-3 h-3 text-[#ff9600] fill-[#ff9600]" />
                  {stats?.current_streak ?? 0} Hari Streak
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ebf8ff] border border-[#88ceff] text-[#006590] text-[11px] font-display font-bold">
                  <Zap className="w-3 h-3 text-[#1cb0f6] fill-[#1cb0f6]" />
                  {stats?.total_xp ?? 0} XP
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#f5effd] border border-[#a55eea] text-[#7e22ce] text-[11px] font-display font-bold capitalize">
                  <Shield className="w-3 h-3" />
                  Liga {LEAGUE_LABELS[stats?.league_tier ?? "bronze"]}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Profile Settings */}
        <section className="tactile-card rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-[#121c28] flex items-center gap-2">
            <UserRound className="w-4 h-4 text-[#1cb0f6]" />
            Pengaturan Profil
          </h2>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-display font-bold text-[#3e4850] mb-1.5">
                Username
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#6e7881]">@</span>
                <input
                  type="text"
                  minLength={3}
                  maxLength={20}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.toLowerCase().replace(/\s/g, ""));
                    setSuccess(null);
                  }}
                  className="w-full pl-8 pr-3.5 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
                  placeholder="username_kamu"
                  required
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#6e7881]">
                Username unik untuk ditemukan teman. Gunakan 3–20 karakter: huruf kecil, angka, atau underscore (_).
              </p>
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-[#3e4850] mb-1.5">
                Nama tampilan
              </label>

              <input
                type="text"
                maxLength={50}
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setSuccess(null);
                }}
                className="w-full px-3.5 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
                placeholder="Nama kamu"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-[#3e4850] mb-1.5">
                Target membaca harian (menit)
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={5}
                  max={240}
                  step={1}
                  value={dailyTarget}
                  onChange={(e) => {
                    setDailyTarget(e.target.value);
                    setSuccess(null);
                  }}
                  className="w-28 px-3 py-2 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm font-display font-bold text-center focus:outline-none focus:border-[#1cb0f6]"
                />
                <span className="text-xs text-[#6e7881]">
                  5–240 menit per hari
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="tactile-btn-primary px-4 py-2.5 rounded-xl text-sm font-display font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </form>
        </section>

        {/* Favorite Categories */}
        <section className="tactile-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#121c28] flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#1cb0f6]" />
              Kategori Favorit
            </h2>

            <span className="text-[11px] text-[#6e7881]">
              {favoriteCategories.length}/3 dipilih
            </span>
          </div>

          <p className="text-xs text-[#6e7881]">
            Pilih maksimal 3 kategori. Preferensi ini digunakan untuk
            menyesuaikan rekomendasi buku.
          </p>

          {categories.length === 0 ? (
            <p className="text-sm text-[#6e7881]">
              Belum ada kategori tersedia.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => {
                const selected = favoriteCategories.includes(category);

                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => toggleCategory(category)}
                    className={`px-3 py-1.5 rounded-full border text-xs font-display font-bold cursor-pointer transition-colors ${selected
                      ? "bg-[#ebf8ff] border-[#1cb0f6] text-[#006590]"
                      : "bg-[#f7f9fc] border-[#e2e8f0] text-[#6e7881]"
                      }`}
                  >
                    {selected && (
                      <Check className="w-3 h-3 inline mr-1" />
                    )}
                    {category}
                  </button>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-[#6e7881]">
            Jangan lupa klik Simpan Perubahan agar pilihan kategori tersimpan.
          </p>
        </section>

        {/* Badges */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#121c28] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#ff9600]" />
              Koleksi Badges
            </h2>

            <span className="text-[11px] text-[#6e7881]">
              {earnedBadges.length}/{badges.length} diperoleh
            </span>
          </div>

          {badges.length === 0 ? (
            <div className="tactile-card rounded-2xl p-5 text-center text-sm text-[#6e7881]">
              Belum ada badge tersedia.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {badges.map((badge) => (
                <div
                  key={badge.id}
                  className={`tactile-card rounded-2xl p-4 ${badge.earned ? "" : "opacity-65 bg-[#f8fafc]"
                    }`}
                >
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <span className="text-[11px] font-display font-bold uppercase tracking-wider text-[#1cb0f6]">
                      {badge.category}
                    </span>

                    <span className="px-2 py-0.5 rounded-full bg-[#fff8e1] text-[#b45309] text-[10px] font-display font-bold shrink-0">
                      +{badge.xp_reward} XP
                    </span>
                  </div>

                  <h3 className="font-display font-bold text-sm text-[#121c28]">
                    {badge.name}
                  </h3>

                  <p className="text-xs text-[#6e7881] mt-1">
                    {badge.description}
                  </p>

                  <p className="text-[11px] font-semibold text-[#6e7881] mt-2.5">
                    {badge.earned
                      ? `Diraih pada ${badge.earned_at
                        ? new Date(badge.earned_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })
                        : "tanggal tidak tersedia"
                      }`
                      : "Belum terbuka"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Avatar Collection */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#121c28] flex items-center gap-2">
            <UserRound className="w-4 h-4 text-[#1cb0f6]" />
            Koleksi Avatar
          </h2>

          {avatars.length === 0 ? (
            <div className="tactile-card rounded-2xl p-5 text-center text-sm text-[#6e7881]">
              Belum ada koleksi avatar tersedia.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {avatars.map((avatar) => (
                <div
                  key={avatar.id}
                  className={`tactile-card rounded-2xl p-3 text-center space-y-2 ${avatar.unlocked ? "" : "opacity-60"
                    }`}
                >
                  <div className="w-16 h-16 mx-auto rounded-xl bg-[#f7f9fc] border border-[#e2e8f0] flex items-center justify-center overflow-hidden">
                    {avatar.image_url ? (
                      <img
                        src={avatar.image_url}
                        alt={avatar.name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <UserRound className="w-8 h-8 text-[#9aa3ad]" />
                    )}
                  </div>

                  <h3 className="font-display font-bold text-xs text-[#121c28]">
                    {avatar.name}
                  </h3>

                  <p className="text-[10px] text-[#6e7881] capitalize">
                    {avatar.slot}
                  </p>

                  {avatar.unlocked ? (
                    <button
                      type="button"
                      disabled={equipping === avatar.id}
                      onClick={() => handleEquipAvatar(avatar)}
                      className={`w-full rounded-lg py-1.5 text-[11px] font-display font-bold cursor-pointer disabled:opacity-50 ${avatar.equipped
                        ? "bg-[#e0f7ed] text-[#087443]"
                        : "bg-[#ebf8ff] text-[#006590]"
                        }`}
                    >
                      {equipping === avatar.id
                        ? "Memproses..."
                        : avatar.equipped
                          ? "Terpasang"
                          : "Pakai Avatar"}
                    </button>
                  ) : (
                    <p className="text-[10px] text-[#9aa3ad]">
                      Butuh {avatar.required_xp} XP
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Feedback */}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {success}
          </div>
        )}

        <button
          type="button"
          onClick={loadProfile}
          className="text-xs text-[#006590] font-semibold underline cursor-pointer"
        >
          Muat ulang data profil
        </button>

        {/* Di laptop, tombol Keluar ada di sidebar. */}
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="md:hidden w-full tactile-btn-secondary flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-display font-bold cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Keluar
        </button>
      </div>
    </AppShell>
  );
}
