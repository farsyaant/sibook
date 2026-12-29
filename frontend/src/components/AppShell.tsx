
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpen,
  Flame,
  Home,
  Library,
  LogOut,
  NotebookPen,
  Timer,
  User,
  Users,
  Zap,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getMyStats } from "@/lib/sibook";

const DESKTOP_NAV_ITEMS = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/library", label: "Rak Buku", icon: Library },
  { href: "/target", label: "Sesi Baca", icon: Timer },
  { href: "/community", label: "Komunitas", icon: Users },
  { href: "/notes", label: "Catatan", icon: NotebookPen },
  { href: "/profile", label: "Profil", icon: User },
];

const MOBILE_NAV_ITEMS = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/library", label: "Rak Buku", icon: Library },
  { href: "/target", label: "Sesi Baca", icon: Timer },
  { href: "/community", label: "Komunitas", icon: Users },
  { href: "/notes", label: "Catatan", icon: NotebookPen },
];

export function AppShell({
  children,
  hideChrome = false,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  hideChrome?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [totalXp, setTotalXp] = useState(0);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    let cancelled = false;
    const supabase = createClient();

    async function loadUser() {
      try {
        const { data } = await supabase.auth.getUser();

        if (!cancelled) {
          setUserEmail(data.user?.email ?? null);
        }
      } catch (error) {
        console.error("Gagal memuat pengguna:", error);
      }
    }

    async function loadStats() {
      try {
        const stats = await getMyStats();

        if (!cancelled) {
          setCurrentStreak(stats.current_streak);
          setTotalXp(stats.total_xp);
        }
      } catch (error) {
        console.error("Gagal memuat statistik header:", error);
      }
    }

    loadUser();
    loadStats();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSignOut() {
    if (!isSupabaseConfigured()) return;

    const supabase = createClient();
    await supabase.auth.signOut();

    setUserEmail(null);
    setCurrentStreak(0);
    setTotalXp(0);

    router.push("/login");
    router.refresh();
  }

  if (hideChrome) {
    return (
      <div className="min-h-screen bg-[#f7f9fc] text-[#121c28]">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f9fc] text-[#121c28] flex flex-col md:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 bg-white border-r-2 border-[#e2e8f0] px-4 py-6 justify-between">
        <div>
          <Link href="/" className="flex items-center gap-2.5 px-3 mb-7">
            <div className="w-9 h-9 rounded-xl bg-[#1cb0f6] border-2 border-[#1899d6] shadow-[0_3px_0_0_#1899d6] text-white flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>

            <span className="font-display font-bold text-xl tracking-tight text-[#121c28]">
              SiBook
            </span>
          </Link>

          <nav className="space-y-1.5">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const Icon = item.icon;

              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-display text-sm font-bold transition-colors ${active
                      ? "bg-[#ebf8ff] text-[#006590] border-2 border-[#1cb0f6]"
                      : "text-[#6e7881] hover:bg-[#f7f9fc] hover:text-[#121c28] border-2 border-transparent"
                    }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t-2 border-[#e2e8f0] pt-4 space-y-3">
          {userEmail ? (
            <div className="px-2 space-y-2">
              <p
                className="text-xs text-[#6e7881] truncate"
                title={userEmail}
              >
                {userEmail}
              </p>

              <button
                onClick={handleSignOut}
                className="w-full tactile-btn-secondary flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-display font-bold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="w-full tactile-btn-primary flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-display font-bold uppercase tracking-wide"
            >
              Masuk / Daftar
            </Link>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 md:pl-60 pb-24 md:pb-10">
        {/* Top App Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b-2 border-[#e2e8f0] px-4 sm:px-6 py-3">
          <div className="max-w-md md:max-w-3xl mx-auto flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2 md:hidden">
              <BookOpen className="w-6 h-6 text-[#1cb0f6]" />

              <span className="font-display font-bold text-lg text-[#121c28]">
                SiBook
              </span>
            </Link>

            <div className="hidden md:block text-sm font-display font-bold text-[#6e7881]">
              Tactile Reading Companion
            </div>

            <div className="flex items-center gap-2">
              {/* Streak */}
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fff8e1] border-2 border-[#ffc800] text-xs font-display font-bold text-[#755b00]">
                <Flame className="w-3.5 h-3.5 text-[#ff9600] fill-[#ff9600]" />
                <span>{currentStreak} Hari</span>
              </div>

              {/* XP */}
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ebf8ff] border-2 border-[#88ceff] text-xs font-display font-bold text-[#006590]">
                <Zap className="w-3.5 h-3.5 text-[#1cb0f6] fill-[#1cb0f6]" />
                <span>{totalXp.toLocaleString("id-ID")} XP</span>
              </div>

              {/* Profile */}
              <Link
                href="/profile"
                aria-label="Profil"
                className="w-8 h-8 rounded-full bg-[#006590] text-white flex items-center justify-center border-2 border-[#004c6e] hover:brightness-110 transition"
              >
                <User className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </header>

        <main className="max-w-md md:max-w-3xl mx-auto px-4 sm:px-6 py-5">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t-2 border-[#e2e8f0] grid grid-cols-5 py-1.5 px-2">
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;

          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-display font-bold ${active ? "text-[#1cb0f6]" : "text-[#6e7881]"
                }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
