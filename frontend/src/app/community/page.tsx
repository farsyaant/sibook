"use client";

import { useState } from "react";
import { Flame, ThumbsUp, Trophy, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  INITIAL_FRIEND_ACTIVITIES,
  WEEKLY_FRIEND_RANKING,
} from "@/lib/demo-data";

const AVATAR_TONES = {
  blue: "bg-[#c8e6ff] text-[#006590]",
  sky: "bg-[#1cb0f6] text-white",
  purple: "bg-[#f5effd] text-[#a55eea]",
  green: "bg-[#eafaf1] text-[#2ed573]",
};

export default function CommunityPage() {
  const [activities, setActivities] = useState(INITIAL_FRIEND_ACTIVITIES);
  const [showInviteMsg, setShowInviteMsg] = useState(false);

  function toggleCheer(id: string) {
    setActivities((prev) =>
      prev.map((act) =>
        act.id === id ? { ...act, cheered: !act.cheered } : act
      )
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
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
            onClick={() => setShowInviteMsg((v) => !v)}
            className="tactile-btn-secondary px-3 py-2 rounded-xl text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#1cb0f6]" />
            Tambah Teman
          </button>
        </div>

        {showInviteMsg && (
          <div className="tactile-card rounded-2xl p-4 bg-[#ebf8ff] border-[#88ceff] text-xs text-[#004c6e]">
            Fitur pencarian & undangan teman akan terhubung ke tabel{" "}
            <span className="font-bold">friendships</span> di Supabase pada
            tahap integrasi backend.
          </div>
        )}

        {/* Peringkat Mingguan matching Screenshot */}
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

          <div className="space-y-2.5">
            {WEEKLY_FRIEND_RANKING.map((friend) => (
              <div
                key={friend.rank}
                className={`flex items-center justify-between p-3 rounded-2xl border-2 transition-colors ${
                  friend.isSelf
                    ? "bg-[#ebf8ff]/60 border-[#1cb0f6]"
                    : "bg-white border-[#e2e8f0]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-display text-xs font-bold ${
                      friend.rank === 1
                        ? "bg-[#ffc800] text-[#755b00]"
                        : friend.rank === 2
                          ? "bg-[#1cb0f6] text-white"
                          : "bg-[#e2e8f0] text-[#3e4850]"
                    }`}
                  >
                    {friend.rank}
                  </span>

                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-display text-xs font-bold ${
                      AVATAR_TONES[friend.tone]
                    }`}
                  >
                    {friend.initials}
                  </div>

                  <div>
                    <p className="font-display font-bold text-sm text-[#121c28]">
                      {friend.name}
                    </p>
                    <p className="text-[11px] font-semibold text-[#ff9600] flex items-center gap-1">
                      <Flame className="w-3 h-3 fill-[#ff9600]" />
                      {friend.streak} Hari
                    </p>
                  </div>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-display font-bold border ${
                    friend.rank === 1
                      ? "bg-[#fff8e1] border-[#ffc800] text-[#755b00]"
                      : friend.isSelf
                        ? "bg-white border-[#88ceff] text-[#006590]"
                        : "bg-[#f7f9fc] border-[#e2e8f0] text-[#3e4850]"
                  }`}
                >
                  {friend.xp} XP
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Aktivitas Teman Terbaru matching Screenshot */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#121c28]">
            Aktivitas Teman Terbaru
          </h2>

          <div className="space-y-3">
            {activities.map((act) => (
              <div
                key={act.id}
                className="tactile-card rounded-2xl p-4 flex items-start gap-3.5"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-display text-xs font-bold shrink-0 ${
                    AVATAR_TONES[act.tone]
                  }`}
                >
                  {act.initials}
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  {act.type === "session" ? (
                    <p className="text-sm text-[#121c28] leading-snug">
                      <span className="font-display font-bold">{act.name}</span>{" "}
                      baru saja menyelesaikan sesi baca{" "}
                      <span className="font-display font-bold text-[#006590]">
                        &apos;{act.bookTitle}&apos;
                      </span>
                    </p>
                  ) : (
                    <p className="text-sm text-[#121c28] leading-snug">
                      <span className="font-display font-bold">{act.name}</span>{" "}
                      mencapai{" "}
                      <span className="font-display font-bold text-[#e07800]">
                        Streak {act.streakDays} Hari!
                      </span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold ${
                        act.type === "streak"
                          ? "bg-[#fff8e1] text-[#755b00]"
                          : "bg-[#f1f5f9] text-[#3e4850]"
                      }`}
                    >
                      {act.type === "streak" && (
                        <Flame className="w-3 h-3 text-[#ff9600] fill-[#ff9600]" />
                      )}
                      {act.meta}
                    </span>
                    <span className="text-[#6e7881]">• {act.timeAgo}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCheer(act.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-display font-bold cursor-pointer ${
                      act.cheered
                        ? "tactile-btn-primary"
                        : "tactile-btn-secondary"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    {act.cheered ? "Semangat Terkirim!" : "Beri Semangat"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
