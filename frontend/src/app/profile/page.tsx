"use client";

import { useState } from "react";
import { Award, Flame, Shield, Zap } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { OwlMascot } from "@/components/MascotAndBook";
import { INITIAL_BADGES } from "@/lib/demo-data";

export default function ProfilePage() {
  const [dailyTarget, setDailyTarget] = useState(30);
  const [saved, setSaved] = useState(false);

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Profile Card */}
        <section className="tactile-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <OwlMascot className="w-16 h-16 shrink-0" />
            <div>
              <h1 className="font-display text-xl font-bold text-[#121c28]">
                Alex
              </h1>
              <p className="text-xs text-[#6e7881]">
                Liga Safir • Bergabung Desember 2026
              </p>
              <div className="flex flex-wrap gap-2 mt-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fff8e1] border border-[#ffc800] text-[#755b00] text-[11px] font-display font-bold">
                  <Flame className="w-3 h-3 text-[#ff9600] fill-[#ff9600]" />5
                  Hari Streak
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ebf8ff] border border-[#88ceff] text-[#006590] text-[11px] font-display font-bold">
                  <Zap className="w-3 h-3 text-[#1cb0f6] fill-[#1cb0f6]" />
                  620 XP
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#f5effd] border border-[#a55eea] text-[#7e22ce] text-[11px] font-display font-bold">
                  <Shield className="w-3 h-3" /> Liga Safir
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-display font-bold text-[#3e4850]">
              Target (mnt):
            </label>
            <input
              type="number"
              min={5}
              max={240}
              value={dailyTarget}
              onChange={(e) => {
                setDailyTarget(Number(e.target.value) || 20);
                setSaved(false);
              }}
              className="w-20 px-2.5 py-1.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm font-display font-bold text-center"
            />
            <button
              type="button"
              onClick={() => setSaved(true)}
              className="tactile-btn-primary px-3.5 py-1.5 rounded-xl text-xs font-display font-bold cursor-pointer"
            >
              {saved ? "Tersimpan" : "Simpan"}
            </button>
          </div>
        </section>

        {/* Badges */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#121c28] flex items-center gap-2">
            <Award className="w-4 h-4 text-[#ff9600]" />
            Koleksi Badges
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {INITIAL_BADGES.map((badge) => (
              <div
                key={badge.id}
                className={`tactile-card rounded-2xl p-4 ${
                  badge.earned ? "" : "opacity-65 bg-[#f8fafc]"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-display font-bold uppercase tracking-wider text-[#1cb0f6]">
                    {badge.category}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#fff8e1] text-[#b45309] text-[10px] font-display font-bold">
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
                    ? `Diraih pada ${badge.earned_at}`
                    : "Belum terbuka"}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
