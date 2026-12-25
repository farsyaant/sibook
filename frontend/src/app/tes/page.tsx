"use client";

// Halaman tes untuk src/lib/sibook. Hapus folder ini setelah semua halaman tersambung.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  addToShelf,
  cancelSession,
  countWords,
  describePrediction,
  getLeague,
  getMyProfile,
  getMyStats,
  getOpenSession,
  getPredictions,
  getRecommendations,
  getShelf,
  saveReflection,
  searchCatalog,
  totalPages,
  updateShelf,
  useReadingSession,
  type Book,
  type LeagueRow,
  type Prediction,
  type Profile,
  type ReadingSession,
  type Recommendation,
  type SessionProgress,
  type Stats,
  type UserBook,
} from "@/lib/sibook";

const CARD = "tactile-card rounded-2xl p-4 space-y-3";
const PRIMARY = "tactile-btn-primary rounded-xl px-3 py-1.5 font-bold cursor-pointer disabled:opacity-50";
const BUTTON = "tactile-btn-secondary rounded-xl px-3 py-1.5 font-bold cursor-pointer disabled:opacity-50";
const FIELD = "border-2 border-[#e2e8f0] rounded-xl px-3 py-1.5 bg-white";

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export default function TestPage() {
  const [profile, setProfile] = useState<Profile | null>();
  const [stats, setStats] = useState<Stats>();
  const [shelf, setShelf] = useState<UserBook[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [league, setLeague] = useState<LeagueRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const me = await getMyProfile();
      setProfile(me);
      if (!me) return;
      const [s, b, p, r, l] = await Promise.all([
        getMyStats(),
        getShelf(),
        getPredictions(),
        getRecommendations(),
        getLeague(),
      ]);
      setStats(s);
      setShelf(b);
      setPredictions(p);
      setRecommendations(r);
      setLeague(l);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan.");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = (action: () => Promise<unknown>) => async () => {
    try {
      await action();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Terjadi kesalahan.");
    }
  };

  if (profile === undefined && !error) return <p className="p-6">Memuat...</p>;
  if (!profile)
    return (
      <p className="p-6">
        {error ?? "Kamu belum login."} <Link href="/login" className="underline">Masuk</Link>
      </p>
    );

  return (
    <main className="max-w-3xl mx-auto p-4 space-y-4 text-sm">
      <h1 className="text-xl font-bold">Tes penghubung SIBOOK</h1>
      {error && <p role="alert" className="text-red-700 font-bold">{error}</p>}

      {stats && (
        <section className={CARD}>
          <h2 className="font-bold">{profile.display_name}</h2>
          <p>
            {stats.total_xp} XP, streak {stats.current_streak} hari, liga {stats.league_tier}, hari ini{" "}
            {stats.minutes_today}/{stats.daily_target_minutes} menit
          </p>
          <p>
            {league.length
              ? league.map((row) => `${row.rank}. ${row.display_name} (${row.weekly_xp} XP)`).join(", ")
              : "Belum masuk liga minggu ini."}
          </p>
        </section>
      )}

      <SessionCard shelf={shelf} onChange={refresh} />

      <section className={CARD}>
        <h2 className="font-bold">Rak</h2>
        {shelf.length === 0 && <p>Rak masih kosong. Tambahkan buku dari katalog di bawah.</p>}
        {shelf.map((item) => {
          const prediction = predictions.find((p) => p.user_book_id === item.id);
          const info = prediction && describePrediction(prediction);
          return (
            <div key={item.id} className="border-t border-[#e2e8f0] pt-2 space-y-1">
              <p>
                <b>{item.book.title}</b> ({item.status}), halaman {item.current_page}/{totalPages(item)}
              </p>
              {info && (
                <p>
                  Sesuai target: {info.byTarget}.{info.byHabit && ` Sesuai kebiasaan: ${info.byHabit}.`} {info.note}
                </p>
              )}
              {item.status === "completed" ? (
                <p>
                  Rating:{" "}
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button
                      key={rating}
                      className={rating === item.rating ? PRIMARY : BUTTON}
                      onClick={run(() => updateShelf(item.id, { rating }))}
                    >
                      {rating}
                    </button>
                  ))}
                </p>
              ) : (
                <button className={BUTTON} onClick={run(() => updateShelf(item.id, { status: "completed" }))}>
                  Tandai selesai
                </button>
              )}
            </div>
          );
        })}
      </section>

      <section className={CARD}>
        <h2 className="font-bold">Rekomendasi</h2>
        {recommendations.map((book) => (
          <p key={book.book_id}>
            <b>{book.title}</b> ({book.author}). {book.reason}.{" "}
            <button className={BUTTON} onClick={run(() => addToShelf(book.book_id))}>
              Tambah ke rak
            </button>
          </p>
        ))}
      </section>

      <Catalog owned={shelf} onAdd={(book) => run(() => addToShelf(book.id))()} onError={setError} />
    </main>
  );
}

function Catalog({
  owned,
  onAdd,
  onError,
}: {
  owned: UserBook[];
  onAdd: (book: Book) => void;
  onError: (message: string) => void;
}) {
  const [keyword, setKeyword] = useState("");
  const [books, setBooks] = useState<Book[]>([]);
  return (
    <section className={CARD}>
      <h2 className="font-bold">Katalog</h2>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          searchCatalog(keyword).then(setBooks, (e: Error) => onError(e.message));
        }}
      >
        <input
          aria-label="Judul atau penulis"
          placeholder="Judul atau penulis"
          className={`${FIELD} flex-1`}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <button className={PRIMARY}>Cari</button>
      </form>
      {books.map((book) => (
        <p key={book.id}>
          <b>{book.title}</b> ({book.author}, {book.total_pages} hlm, {book.category}){" "}
          <button className={BUTTON} disabled={owned.some((o) => o.book_id === book.id)} onClick={() => onAdd(book)}>
            Tambah ke rak
          </button>
        </p>
      ))}
    </section>
  );
}

function SessionCard({ shelf, onChange }: { shelf: UserBook[]; onChange: () => Promise<void> }) {
  const sesi = useReadingSession();
  const [open, setOpen] = useState<ReadingSession | null>(null);
  const [bookId, setBookId] = useState("");
  const [minutes, setMinutes] = useState(15);
  const [progress, setProgress] = useState<SessionProgress | null>(null);
  const [endPage, setEndPage] = useState("");
  const [reflection, setReflection] = useState("");
  const [saved, setSaved] = useState(false);
  const [reflectionError, setReflectionError] = useState<string | null>(null);

  const books = shelf.filter((item) => item.status !== "completed");
  const { phase, session } = sesi;
  const current = shelf.find((item) => item.id === session?.user_book_id);
  const ended = phase === "completed" || phase === "failed";

  useEffect(() => {
    getOpenSession().then(setOpen, () => undefined);
  }, []);

  useEffect(() => {
    if (ended) void onChange();
  }, [ended, onChange]);

  async function askFinish() {
    const result = await sesi.checkProgress();
    setProgress(result);
    if (result && session) setEndPage(String(session.start_page));
  }

  async function sendReflection() {
    if (!session) return;
    try {
      await saveReflection({ userBookId: session.user_book_id, sessionId: session.id, content: reflection });
      setSaved(true);
      setReflectionError(null);
      await onChange();
    } catch (e) {
      setReflectionError(e instanceof Error ? e.message : "Refleksi gagal disimpan.");
    }
  }

  return (
    <section className={CARD}>
      <h2 className="font-bold">Sesi membaca</h2>
      <video
        ref={sesi.videoRef}
        autoPlay
        playsInline
        muted
        className={`w-full max-w-md rounded-xl bg-slate-800 -scale-x-100 ${
          ["idle", "finishing", "completed", "failed"].includes(phase) ? "hidden" : ""
        }`}
      />
      {sesi.error && <p role="alert" className="text-red-700 font-bold">{sesi.error}</p>}

      {phase === "idle" && open && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Ada sesi yang belum diakhiri.</span>
          <button className={PRIMARY} onClick={() => sesi.reopen(open)}>Lanjutkan sesi</button>
          <button
            className={BUTTON}
            onClick={async () => {
              await cancelSession(open.id).catch(() => undefined);
              setOpen(await getOpenSession());
            }}
          >
            Batalkan sesi
          </button>
        </div>
      )}

      {((phase === "idle" && !open) || ended) && (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Buku" className={FIELD} value={bookId} onChange={(e) => setBookId(e.target.value)}>
            <option value="">Pilih buku</option>
            {books.map((item) => (
              <option key={item.id} value={item.id}>{item.book.title}</option>
            ))}
          </select>
          <select
            aria-label="Durasi"
            className={FIELD}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
          >
            {[15, 25, 45].map((m) => (
              <option key={m} value={m}>{m} menit</option>
            ))}
          </select>
          <button
            className={PRIMARY}
            disabled={!bookId}
            onClick={() => {
              setProgress(null);
              setReflection("");
              setSaved(false);
              setReflectionError(null);
              void sesi.start(bookId, minutes);
            }}
          >
            Mulai sesi
          </button>
        </div>
      )}

      {phase === "connecting" && <p>Menyalakan kamera dan model...</p>}

      {session && phase !== "connecting" && (
        <p data-testid="status">
          <b>{phase}</b> {phase === "reading" && sesi.state}. Waktu {clock(sesi.activeS)}/{session.target_minutes}:00,
          READING {clock(sesi.readingS)}, UNCERTAIN {clock(sesi.uncertainS)}, ABSENT {clock(sesi.absentS)}, peringatan{" "}
          {sesi.warningCount}/{sesi.maxWarnings}
        </p>
      )}

      {phase === "warning" && (
        <p role="alert" className="font-bold">
          Reading Not Detected.{" "}
          {sesi.warningCause === "absent" ? "Kamu tidak terlihat di depan kamera." : "Aktivitas membaca tidak terdeteksi."}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {phase === "reading" && <button className={BUTTON} onClick={sesi.pause}>Jeda</button>}
        {["paused", "warning", "disconnected"].includes(phase) && (
          <button
            className={PRIMARY}
            onClick={() => {
              setProgress(null);
              void sesi.resume();
            }}
          >
            Lanjut membaca
          </button>
        )}
        {["reading", "paused", "warning", "disconnected"].includes(phase) && (
          <button className={BUTTON} onClick={askFinish}>Selesai</button>
        )}
        {["paused", "disconnected", "finishing"].includes(phase) && (
          <button
            className={BUTTON}
            onClick={async () => {
              await sesi.cancel();
              setProgress(null);
              setOpen(null);
            }}
          >
            Batalkan sesi
          </button>
        )}
      </div>

      {progress && session && !["reading", "connecting", "completed", "failed"].includes(phase) && (
        <form
          className="space-y-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await sesi.finish(Number(endPage))) {
              setProgress(null);
              setOpen(null);
            }
          }}
        >
          <p>
            {progress.passed
              ? "Syarat sesi terpenuhi."
              : `Belum cukup: waktu ${clock(progress.active_s)} dari ${clock(progress.target_s)}, membaca ${clock(
                  progress.reading_s
                )} dari ${clock(progress.required_reading_s)}. Lanjut membaca, atau akhiri tanpa XP dan streak.`}
          </p>
          <label className="flex items-center gap-2">
            Halaman terakhir
            <input
              type="number"
              required
              min={session.start_page}
              max={current && totalPages(current)}
              className={`${FIELD} w-24`}
              value={endPage}
              onChange={(e) => setEndPage(e.target.value)}
            />
          </label>
          <button className={PRIMARY}>{progress.passed ? "Simpan sesi" : "Akhiri tanpa XP dan streak"}</button>
        </form>
      )}

      {phase === "failed" && <p>Sesi gagal karena peringatan melewati batas. Kamu bisa mencoba lagi hari ini.</p>}
      {phase === "completed" && session && (
        <div className="space-y-2">
          <p data-testid="hasil">
            {session.passed ? `Sesi lolos. +${session.xp_earned} XP.` : "Sesi tersimpan tanpa XP dan streak."}
          </p>
          {saved ? (
            <p>Refleksi tersimpan.</p>
          ) : (
            <>
              <textarea
                aria-label="Refleksi"
                placeholder="Tulis refleksi minimal 10 kata"
                className={`${FIELD} w-full`}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
              />
              {reflectionError && <p role="alert" className="text-red-700 font-bold">{reflectionError}</p>}
              <button className={PRIMARY} disabled={countWords(reflection) < 10} onClick={sendReflection}>
                Simpan refleksi ({countWords(reflection)} kata)
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
