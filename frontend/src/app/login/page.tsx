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

  function handleOAuthNotice(provider: string) {
    setError(
      `Login dengan ${provider} belum diaktifkan di Supabase Auth. Gunakan email & kata sandi terlebih dahulu.`
    );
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

        {/* OAuth Buttons */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => handleOAuthNotice("Google")}
            className="w-full tactile-btn-secondary rounded-xl py-2.5 px-4 flex items-center justify-center gap-2.5 text-sm font-display font-bold cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.6 2.6 12 2.6 6.8 2.6 2.6 6.8 2.6 12s4.2 9.4 9.4 9.4c5.4 0 9-3.8 9-9.1 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            Lanjutkan dengan Google
          </button>

          <button
            type="button"
            onClick={() => handleOAuthNotice("Apple")}
            className="w-full tactile-btn-dark rounded-xl py-2.5 px-4 flex items-center justify-center gap-2.5 text-sm font-display font-bold cursor-pointer"
          >
            <svg
              className="w-4 h-4 fill-current"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
            </svg>
            Lanjutkan dengan Apple
          </button>
        </div>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-[2px] flex-1 bg-[#e2e8f0]" />
          <span className="text-[11px] font-display font-bold tracking-wider text-[#6e7881] uppercase">
            Atau Masuk Dengan Email
          </span>
          <div className="h-[2px] flex-1 bg-[#e2e8f0]" />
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
              Email atau Nama Pengguna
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
