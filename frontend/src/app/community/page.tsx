
"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Flame,
  ThumbsUp,
  Trophy,
  UserPlus,
  Check,
  X,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  getFriendRanking,
  getFriendFeed,
  getFriendships,
  sendFriendRequest,
  respondFriendRequest,
  toggleCheer,
} from "@/lib/sibook";
import type {
  FriendRank,
  FriendActivity,
  Friendship,
} from "@/lib/sibook";

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function getAvatarTone(index: number) {
  const tones = [
    "bg-[#c8e6ff] text-[#006590]",
    "bg-[#1cb0f6] text-white",
    "bg-[#f5effd] text-[#a55eea]",
    "bg-[#eafaf1] text-[#2ed573]",
  ];

  return tones[index % tones.length];
}

function formatTimeAgo(dateString: string) {
  const timestamp = new Date(dateString).getTime();

  if (Number.isNaN(timestamp)) return "Baru saja";

  const diff = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;

  return new Date(dateString).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

export default function CommunityPage() {
  const [ranking, setRanking] = useState<FriendRank[]>([]);
  const [activities, setActivities] = useState<FriendActivity[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showInvite, setShowInvite] = useState(false);
  const [username, setUsername] = useState("");
  const [sending, setSending] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadCommunity = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [rankingData, activityData, friendshipData] = await Promise.all([
        getFriendRanking(),
        getFriendFeed(20),
        getFriendships(),
      ]);

      setRanking(rankingData);
      setActivities(activityData);
      setFriendships(friendshipData);
    } catch (err) {
      console.error("Gagal memuat komunitas:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Data komunitas gagal dimuat."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCommunity();
  }, [loadCommunity]);

  async function handleSendRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanUsername = username.trim().replace(/^@/, "");

    if (!cleanUsername) {
      setActionError("Masukkan username teman terlebih dahulu.");
      return;
    }

    setSending(true);
    setActionError(null);
    setActionMessage(null);

    try {
      const result = await sendFriendRequest(cleanUsername);

      setUsername("");

      setActionMessage(
        result === "accepted"
          ? "Kalian sudah berteman!"
          : "Undangan pertemanan berhasil dikirim."
      );

      await loadCommunity();
    } catch (err) {
      console.error("Gagal mengirim undangan:", err);

      setActionError(
        err instanceof Error
          ? err.message
          : "Undangan gagal dikirim. Periksa username teman."
      );
    } finally {
      setSending(false);
    }
  }

  async function handleRespondRequest(
    friendshipId: string,
    accept: boolean
  ) {
    setRespondingId(friendshipId);
    setActionError(null);
    setActionMessage(null);

    try {
      await respondFriendRequest(friendshipId, accept);

      setActionMessage(
        accept
          ? "Undangan pertemanan diterima!"
          : "Undangan pertemanan ditolak."
      );

      await loadCommunity();
    } catch (err) {
      console.error("Gagal merespons undangan:", err);

      setActionError(
        err instanceof Error
          ? err.message
          : "Undangan gagal diproses."
      );
    } finally {
      setRespondingId(null);
    }
  }

  async function handleCheer(sessionId: string) {
    setActionError(null);

    try {
      const result = await toggleCheer(sessionId);

      setActivities((previous) =>
        previous.map((activity) =>
          activity.session_id === sessionId
            ? {
              ...activity,
              cheered: result,
              cheer_count: Math.max(
                0,
                activity.cheer_count + (result ? 1 : -1)
              ),
            }
            : activity
        )
      );
    } catch (err) {
      console.error("Gagal mengirim semangat:", err);

      setActionError(
        err instanceof Error
          ? err.message
          : "Semangat gagal dikirim."
      );
    }
  }

  const incomingRequests = friendships.filter(
    (friendship) =>
      friendship.status === "pending" && friendship.incoming
  );

  const acceptedFriends = friendships.filter(
    (friendship) => friendship.status === "accepted"
  );

  if (loading) {
    return (
      <AppShell>
        <div className="tactile-card rounded-2xl p-8 text-center text-sm text-[#6e7881]">
          Memuat komunitas SiBook...
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell>
        <div className="tactile-card rounded-2xl p-6 text-center space-y-3">
          <Trophy className="w-8 h-8 mx-auto text-[#1cb0f6]" />

          <h2 className="font-display font-bold text-lg text-[#121c28]">
            Komunitas gagal dimuat
          </h2>

          <p className="text-sm text-[#6e7881]">{error}</p>

          <button
            type="button"
            onClick={loadCommunity}
            className="tactile-btn-primary rounded-xl px-5 py-2.5 text-sm font-display font-bold cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#121c28]">
              Komunitas & Teman
            </h1>

            <p className="text-xs sm:text-sm text-[#6e7881]">
              Saling menyemangati dan jaga streak membaca bersama teman.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowInvite((previous) => !previous);
              setActionError(null);
              setActionMessage(null);
            }}
            className="tactile-btn-secondary px-3 py-2 rounded-xl text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <UserPlus className="w-4 h-4 text-[#1cb0f6]" />
            Tambah Teman
          </button>
        </div>

        {/* Invite Form */}
        {showInvite && (
          <section className="tactile-card rounded-2xl p-4 space-y-3">
            <h2 className="font-display font-bold text-sm text-[#121c28]">
              Tambahkan Teman
            </h2>

            <form
              onSubmit={handleSendRequest}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Masukkan username teman..."
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6]"
              />

              <button
                type="submit"
                disabled={sending}
                className="tactile-btn-primary px-4 py-2.5 rounded-xl text-xs font-display font-bold cursor-pointer disabled:opacity-50"
              >
                {sending ? "Mengirim..." : "Kirim Undangan"}
              </button>
            </form>

            <p className="text-[11px] text-[#6e7881]">
              Masukkan username SiBook temanmu, bukan nama tampilan.
            </p>
          </section>
        )}

        {/* Messages */}
        {actionMessage && (
          <div className="rounded-xl border border-[#86efac] bg-[#f0fdf4] p-3 text-sm text-[#15803d]">
            {actionMessage}
          </div>
        )}

        {actionError && (
          <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3 text-sm text-[#b91c1c]">
            {actionError}
          </div>
        )}

        {/* Friend Requests */}
        {incomingRequests.length > 0 && (
          <section className="tactile-card rounded-2xl p-4 space-y-3">
            <h2 className="font-display text-base font-bold text-[#121c28]">
              Undangan Pertemanan ({incomingRequests.length})
            </h2>

            {incomingRequests.map((friend) => (
              <div
                key={friend.friendship_id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#f7f9fc]"
              >
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-[#121c28] truncate">
                    {friend.display_name}
                  </p>

                  <p className="text-xs text-[#6e7881]">
                    @{friend.username}
                  </p>
                </div>

                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={respondingId === friend.friendship_id}
                    onClick={() =>
                      handleRespondRequest(friend.friendship_id, true)
                    }
                    aria-label="Terima undangan"
                    className="w-9 h-9 rounded-xl bg-[#eafaf1] text-[#15803d] flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    disabled={respondingId === friend.friendship_id}
                    onClick={() =>
                      handleRespondRequest(friend.friendship_id, false)
                    }
                    aria-label="Tolak undangan"
                    className="w-9 h-9 rounded-xl bg-[#fef2f2] text-[#dc2626] flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Friend Summary */}
        <section className="grid grid-cols-2 gap-3">
          <div className="tactile-card rounded-2xl p-4">
            <p className="text-xs text-[#6e7881]">Teman</p>
            <p className="font-display font-bold text-2xl text-[#121c28] mt-1">
              {acceptedFriends.length}
            </p>
          </div>

          <div className="tactile-card rounded-2xl p-4">
            <p className="text-xs text-[#6e7881]">Aktivitas terbaru</p>
            <p className="font-display font-bold text-2xl text-[#121c28] mt-1">
              {activities.length}
            </p>
          </div>
        </section>

        {/* Weekly Ranking */}
        <section className="tactile-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#121c28] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#ffc800]" />
              Peringkat Mingguan
            </h2>

            <span className="px-2.5 py-0.5 rounded-full bg-[#ebf8ff] text-[#006590] text-[11px] font-display font-bold">
              Minggu Ini
            </span>
          </div>

          {ranking.length === 0 ? (
            <div className="rounded-xl bg-[#f7f9fc] p-5 text-center space-y-2">
              <Trophy className="w-8 h-8 text-[#9aa3ad] mx-auto" />

              <p className="text-sm font-display font-bold text-[#3e4850]">
                Belum Ada Peringkat
              </p>

              <p className="text-xs text-[#6e7881]">
                Tambahkan teman dan kumpulkan XP dari sesi membaca untuk
                melihat peringkat mingguan.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {ranking.map((friend, index) => (
                <div
                  key={friend.user_id}
                  className={`flex items-center justify-between gap-2 p-3 rounded-2xl border-2 transition-colors ${friend.is_self
                      ? "bg-[#ebf8ff]/60 border-[#1cb0f6]"
                      : "bg-white border-[#e2e8f0]"
                    }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-display text-xs font-bold shrink-0 ${friend.rank === 1
                          ? "bg-[#ffc800] text-[#755b00]"
                          : friend.rank === 2
                            ? "bg-[#1cb0f6] text-white"
                            : "bg-[#e2e8f0] text-[#3e4850]"
                        }`}
                    >
                      {friend.rank}
                    </span>

                    {friend.avatar_url ? (
                      <img
                        src={friend.avatar_url}
                        alt={friend.display_name}
                        className="w-9 h-9 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center font-display text-xs font-bold shrink-0 ${getAvatarTone(index)}`}
                      >
                        {getInitials(friend.display_name)}
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#121c28] truncate">
                        {friend.display_name}
                        {friend.is_self ? " (Kamu)" : ""}
                      </p>

                      <p className="text-[11px] font-semibold text-[#ff9600] flex items-center gap-1">
                        <Flame className="w-3 h-3 fill-[#ff9600]" />
                        {friend.streak} Hari
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-display font-bold border shrink-0 ${friend.rank === 1
                        ? "bg-[#fff8e1] border-[#ffc800] text-[#755b00]"
                        : friend.is_self
                          ? "bg-white border-[#88ceff] text-[#006590]"
                          : "bg-[#f7f9fc] border-[#e2e8f0] text-[#3e4850]"
                      }`}
                  >
                    {friend.weekly_xp.toLocaleString("id-ID")} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Friend Activities */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#121c28]">
              Aktivitas Teman Terbaru
            </h2>

            <button
              type="button"
              onClick={loadCommunity}
              className="text-[#1cb0f6] hover:opacity-70 cursor-pointer"
              aria-label="Muat ulang aktivitas"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {activities.length === 0 ? (
            <div className="tactile-card rounded-2xl p-6 text-center space-y-2">
              <Flame className="w-8 h-8 text-[#ff9600] mx-auto" />

              <p className="font-display font-bold text-sm text-[#121c28]">
                Belum Ada Aktivitas Teman
              </p>

              <p className="text-xs text-[#6e7881]">
                Aktivitas membaca temanmu akan muncul di sini setelah kalian
                terhubung.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activities.map((activity, index) => (
                <article
                  key={activity.session_id}
                  className="tactile-card rounded-2xl p-4 flex items-start gap-3.5"
                >
                  {activity.avatar_url ? (
                    <img
                      src={activity.avatar_url}
                      alt={activity.display_name}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-display text-xs font-bold shrink-0 ${getAvatarTone(index)}`}
                    >
                      {getInitials(activity.display_name)}
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-sm text-[#121c28] leading-snug">
                      <span className="font-display font-bold">
                        {activity.display_name}
                      </span>{" "}
                      baru saja menyelesaikan sesi baca{" "}
                      <span className="font-display font-bold text-[#006590]">
                        &apos;{activity.book_title}&apos;
                      </span>
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold bg-[#f1f5f9] text-[#3e4850]">
                        {activity.minutes} menit • {activity.pages} halaman
                      </span>

                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold bg-[#fff8e1] text-[#755b00]">
                        <Flame className="w-3 h-3 text-[#ff9600] fill-[#ff9600]" />
                        {activity.streak} Hari
                      </span>

                      <span className="text-[#6e7881]">
                        • {formatTimeAgo(activity.ended_at)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCheer(activity.session_id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-display font-bold cursor-pointer ${activity.cheered
                          ? "tactile-btn-primary"
                          : "tactile-btn-secondary"
                        }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />

                      {activity.cheered
                        ? "Semangat Terkirim!"
                        : "Beri Semangat"}

                      <span className="opacity-75">
                        ({activity.cheer_count})
                      </span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
