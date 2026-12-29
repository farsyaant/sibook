"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Camera, Sun } from "lucide-react";
import { WarningBadge } from "@/components/SessionEffects";
import { playWarningSound, stopAllSounds } from "@/lib/sound";

export default function WarningPage() {
  useEffect(() => {
    playWarningSound();
    return () => stopAllSounds();
  }, []);

  return (
    <div className="min-h-screen bg-[#121c28]/85 flex items-center justify-center p-4">
      <div className="w-full max-w-sm tactile-card rounded-3xl p-6 text-center space-y-4">
        <WarningBadge />

        <div>
          <h1 className="font-display font-bold text-lg text-[#121c28]">
            Membaca Tidak Terdeteksi
          </h1>
          <p className="text-xs sm:text-sm text-[#6e7881] mt-1.5 leading-relaxed">
            Kamera tidak mendeteksi buku atau aktivitas membacamu. Pastikan buku
            berada di dalam frame dan pencahayaan cukup.
          </p>
        </div>

        <div className="bg-[#f0f6ff] border-2 border-[#dfe9fa] rounded-2xl p-3.5 text-left space-y-2 text-xs text-[#3e4850]">
          <div className="flex items-center gap-2 font-semibold">
            <Camera className="w-4 h-4 text-[#1cb0f6] shrink-0" />
            <span>Arahkan kamera ke halaman buku</span>
          </div>
          <div className="flex items-center gap-2 font-semibold">
            <Sun className="w-4 h-4 text-[#ff9600] shrink-0" />
            <span>Aktifkan Ring Light jika ruangan redup</span>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <Link
            href="/session/cam"
            className="block w-full tactile-btn-primary rounded-xl py-2.5 px-4 font-display font-bold text-sm"
          >
            Lanjutkan Membaca
          </Link>
          <Link
            href="/session/done"
            className="block w-full tactile-btn-secondary rounded-xl py-2.5 px-4 font-display font-bold text-sm"
          >
            Jeda & Akhiri Sesi
          </Link>
        </div>
      </div>
    </div>
  );
}
