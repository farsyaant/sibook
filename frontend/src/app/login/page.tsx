"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, AtSign, Eye, EyeOff, Lock } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!isSupabaseConfigured()) {
      setError("Konfigurasi Supabase di frontend/.env.local belum lengkap.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) {
          setError(signInError.message);
        } else {
          router.push("/");
          router.refresh();
        }
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: displayName.trim() || email.split("@")[0],
            },
          },
        });
        if (signUpError) {
          setError(signUpError.message);
        } else if (data.session) {
          router.push("/");
          router.refresh();
        } else {
          setMessage(
            "Pendaftaran berhasil. Silakan periksa email Anda untuk verifikasi sebelum masuk."
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan autentikasi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center p-4">
      <div className="w-full max-w-md tactile-card rounded-3xl p-6 sm:p-8">
        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="font-display text-2xl font-bold text-[#121c28]">
            {mode === "login" ? "Masuk ke SiBook" : "Daftar Akun SiBook"}
          </h1>
          <p className="text-xs sm:text-sm text-[#6e7881] mt-1.5 leading-relaxed">
            Lanjutkan target baca harianmu dan kumpulkan XP hari ini.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="block text-xs font-display font-bold text-[#3e4850] mb-1.5">
                Nama Panggilan
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Mis. Alex"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-display font-bold text-[#3e4850] mb-1.5">
              Email
            </label>
            <div className="relative">
              <AtSign className="w-4 h-4 text-[#6e7881] absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="budi@contoh.id"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-display font-bold text-[#3e4850]">
                Kata Sandi
              </label>
              {mode === "login" && (
                <button
                  type="button"
                  onClick={() =>
                    setMessage(
                      "Fitur reset kata sandi dapat diakses setelah email terverifikasi."
                    )
                  }
                  className="text-xs font-display font-bold text-[#1cb0f6] hover:underline cursor-pointer"
                >
                  Lupa Kata Sandi?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6e7881] absolute left-3.5 top-3" />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#f7f9fc] border-2 border-[#e2e8f0] text-sm focus:outline-none focus:border-[#1cb0f6] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password"
                className="absolute right-3 top-2.5 text-[#6e7881] hover:text-[#121c28] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {mode === "login" && (
            <label className="flex items-center gap-2 text-xs text-[#3e4850] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded accent-[#1cb0f6]"
              />
              Ingat saya di perangkat ini
            </label>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-[#ffdad6] border-2 border-[#ffb3ae] text-xs font-semibold text-[#93000a]">
              {error}
            </div>
          )}

          {message && (
            <div className="p-3 rounded-xl bg-[#eafaf1] border-2 border-[#2ed573] text-xs font-semibold text-[#166534]">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full tactile-btn-primary rounded-xl py-3 px-4 font-display font-bold text-sm uppercase tracking-wider cursor-pointer disabled:opacity-60"
          >
            {loading
              ? "Memproses..."
              : mode === "login"
                ? "Masuk Sekarang"
                : "Daftar Gratis"}
          </button>
        </form>

        {/* Footer Switch */}
        <div className="mt-6 text-center text-xs space-y-2">
          <p className="text-[#6e7881]">
            {mode === "login"
              ? "Belum punya akun SiBook?"
              : "Sudah punya akun SiBook?"}
          </p>
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === "login" ? "register" : "login"));
              setError(null);
              setMessage(null);
            }}
            className="inline-flex items-center gap-1 font-display font-bold text-[#1cb0f6] hover:underline cursor-pointer"
          >
            {mode === "login"
              ? "Daftar Akun Baru Gratis"
              : "Masuk ke Akun yang Ada"}{" "}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <div className="pt-2">
            <Link
              href="/"
              className="text-[11px] text-[#6e7881] hover:text-[#121c28] underline"
            >
              Lanjut Mode Preview
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
