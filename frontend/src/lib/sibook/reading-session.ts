// Menjalankan satu sesi baca: kamera, WebSocket ke API kamera, dan status sesi di Supabase.
// Halaman React memakainya lewat useReadingSession.
import { createClient } from "@/lib/supabase/client";
import { getSettings } from "./profile";
import {
  cancelSession,
  finishSession,
  getSessionProgress,
  pauseSession,
  getSession,
  recordWarning,
  resumeSession,
  startSession,
} from "./sessions";
import type { CvState, ReadingSession, SessionProgress } from "./types";

const API_URL = process.env.NEXT_PUBLIC_CV_API_URL ?? "ws://localhost:8000";
const FRAME_INTERVAL_MS = 100;
const FRAME_WIDTH = 640;
const RENDER_INTERVAL_MS = 500;
const READY_TIMEOUT_MS = 30_000;
const SUMMARY_TIMEOUT_MS = 5000;

export type Phase =
  | "idle" // belum ada sesi
  | "connecting" // menyalakan kamera dan menunggu model
  | "reading"
  | "paused"
  | "warning" // Reading Not Detected; tunggu pengguna menekan lanjut
  | "disconnected" // kamera atau server terputus; panggil resume() untuk menyambung
  | "finishing"
  | "completed" // cek session.passed dan session.xp_earned
  | "failed"; // melewati batas peringatan

export interface Durations {
  readingS: number;
  uncertainS: number;
  absentS: number;
  gapS: number;
}

export interface SessionSnapshot extends Durations {
  phase: Phase;
  session: ReadingSession | null;
  state: CvState;
  activeS: number; // tanpa jeda
  warningCount: number;
  maxWarnings: number;
  warningCause: "not_reading" | "absent" | null;
  error: string | null;
}

interface ServerMessage {
  type: "ready" | "status" | "warning" | "summary" | "error";
  message?: string;
  state?: CvState;
  cause?: "not_reading" | "absent";
  reading_s: number;
  uncertain_s: number;
  absent_s: number;
  gap_s: number;
}

const ZERO: Durations = { readingS: 0, uncertainS: 0, absentS: 0, gapS: 0 };
const IDLE: SessionSnapshot = {
  ...ZERO,
  phase: "idle",
  session: null,
  state: "UNCERTAIN",
  activeS: 0,
  warningCount: 0,
  maxWarnings: 3,
  warningCause: null,
  error: null,
};

const sum = (d: Durations) => d.readingS + d.uncertainS + d.absentS + d.gapS;
const add = (a: Durations, b: Durations): Durations => ({
  readingS: a.readingS + b.readingS,
  uncertainS: a.uncertainS + b.uncertainS,
  absentS: a.absentS + b.absentS,
  gapS: a.gapS + b.gapS,
});
const fromServer = (m: ServerMessage): Durations => ({
  readingS: m.reading_s,
  uncertainS: m.uncertain_s,
  absentS: m.absent_s,
  gapS: m.gap_s,
});
const text = (error: unknown) => (error instanceof Error ? error.message : "Terjadi kesalahan.");

export class ReadingSessionController {
  private snapshot = IDLE;
  private listeners = new Set<() => void>();
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private socket: WebSocket | null = null;
  private stopFrames: (() => void) | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private accessToken: string | null = null;
  private stopAuth: (() => void) | null = null;

  // Durasi kamera = base (sebelum server dimulai ulang) + server (koneksi sekarang).
  private base = ZERO;
  private server = ZERO;
  private summary: Durations | null = null;
  private onSummary: (() => void) | null = null;

  private activeBefore = 0;
  private runningSince: number | null = null;
  private pendingWarning = false;
  private busy = false;
  private visit = 0; // bertambah saat halaman ditinggalkan, supaya proses yang tertunda berhenti
  private lastRender = 0;

  // ---------- Untuk React ----------

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;
  getServerSnapshot = () => IDLE;

  /** Dipasang ke <video ref={...} autoPlay playsInline muted />. */
  attachVideo = (element: HTMLVideoElement | null) => {
    this.video = element;
    if (element) element.srcObject = this.stream;
  };

  // ---------- Aksi ----------

  start = (userBookId: string, targetMinutes: number, targetPages?: number) =>
    this.exclusive(async () => {
      if (!["idle", "completed", "failed"].includes(this.snapshot.phase)) return;
      this.reset();
      this.set({ phase: "connecting" });
      const { visit } = this;
      let session: ReadingSession | null = null;
      try {
        await this.openCamera();
        const settings = await getSettings();
        session = await startSession(userBookId, targetMinutes, targetPages);
        session = await pauseSession(session.id); // waktu memuat model tidak dihitung
        if (visit !== this.visit) throw new Error("Halaman ditinggalkan.");
        this.set({ session, maxWarnings: settings.max_warnings });
        await this.openSocket();
        await this.run();
      } catch (error) {
        this.reset();
        if (session) await cancelSession(session.id).catch(() => undefined);
        this.set({ error: text(error) });
      }
    });

  /** Melanjutkan sesi dari getOpenSession(), misalnya setelah halaman dimuat ulang. */
  reopen = (session: ReadingSession) =>
    this.exclusive(async () => {
      if (this.snapshot.phase !== "idle") return;
      if (session.status === "active") {
        // Jeda otomatis saat halaman ditutup mungkin belum sampai ke database.
        await new Promise((resolve) => setTimeout(resolve, 1500));
        session = await getSession(session.id).catch(() => session);
      }
      if (session.status !== "paused") {
        this.set({ error: "Sesi ini tidak ditutup dengan benar. Batalkan, lalu mulai sesi baru." });
        return;
      }
      this.reset();
      this.load(session.id);
      this.set({ phase: "connecting", session, warningCount: session.warning_count, ...this.durations() });
      try {
        const [settings, progress] = await Promise.all([
          getSettings(),
          getSessionProgress(session.id, this.durations().readingS),
        ]);
        this.activeBefore = progress.active_s;
        this.set({ maxWarnings: settings.max_warnings });
        await this.connect();
      } catch (error) {
        await this.disconnect(text(error));
      }
    });

  pause = () =>
    this.exclusive(async () => {
      if (this.snapshot.phase !== "reading") return;
      await this.hold();
    });

  /** Melanjutkan setelah jeda, peringatan, atau koneksi terputus. */
  resume = () =>
    this.exclusive(async () => {
      if (!["paused", "warning", "disconnected"].includes(this.snapshot.phase)) return;
      if (this.pendingWarning && !(await this.saveWarning())) return;
      try {
        if (this.snapshot.phase === "disconnected") await this.connect();
        else await this.run();
      } catch (error) {
        await this.disconnect(text(error));
      }
    });

  /**
   * Dipanggil saat tombol selesai ditekan. Sesi dijeda dan syarat lolos dicek.
   * Jika passed = false, tawarkan resume() atau finish() tanpa XP dan streak.
   */
  checkProgress = () =>
    this.exclusive(async (): Promise<SessionProgress | null> => {
      if (this.snapshot.phase === "reading" && !(await this.hold())) return null;
      const { session, phase } = this.snapshot;
      if (!session || !["paused", "warning", "disconnected"].includes(phase)) return null;
      if (this.pendingWarning && !(await this.saveWarning())) return null;
      try {
        return await getSessionProgress(session.id, this.durations().readingS);
      } catch (error) {
        this.set({ error: text(error) });
        return null;
      }
    });

  /** Mengakhiri sesi. Jika null, lihat `error`, lalu panggil finish() lagi. */
  finish = (endPage: number) =>
    this.exclusive(async (): Promise<ReadingSession | null> => {
      if (this.snapshot.phase === "reading" && !(await this.hold())) return null;
      const { session, phase } = this.snapshot;
      if (!session || !["paused", "warning", "disconnected", "finishing"].includes(phase)) return null;
      if (this.pendingWarning && !(await this.saveWarning())) return null;
      if (!Number.isInteger(endPage) || endPage < session.start_page) {
        this.set({ error: `Halaman akhir minimal ${session.start_page}.` });
        return null;
      }
      this.set({ phase: "finishing", error: null });
      await this.closeCamera();
      try {
        const result = await finishSession(session.id, endPage, this.durations());
        this.end("completed", result);
        return result;
      } catch (error) {
        this.set({ error: text(error) }); // kamera sudah ditutup; finish() boleh dicoba lagi
        return null;
      }
    });

  /** Membatalkan sesi tanpa menyimpan hasil. */
  cancel = () =>
    this.exclusive(async () => {
      const { session, phase } = this.snapshot;
      if (!session || ["completed", "failed"].includes(phase)) return;
      try {
        await cancelSession(session.id);
        this.forget(session.id);
        this.reset();
      } catch (error) {
        this.set({ error: text(error) });
      }
    });

  /** Dipanggil saat halaman ditinggalkan. Sesi dijeda dan bisa dilanjutkan dengan reopen(). */
  dispose = () => {
    const { session, phase } = this.snapshot;
    if (session && !["completed", "failed"].includes(phase)) this.pauseOnExit();
    this.visit += 1;
    this.reset();
  };

  // ---------- Alur sesi ----------

  /** Dua aksi tidak pernah berjalan bersamaan, misalnya saat tombol ditekan dua kali. */
  private async exclusive<T>(action: () => Promise<T>): Promise<T | null> {
    if (this.busy) return null;
    this.busy = true;
    try {
      return await action();
    } finally {
      this.busy = false;
    }
  }

  private async connect() {
    this.set({ phase: "connecting", error: null });
    await this.openCamera();
    if (this.socket?.readyState !== WebSocket.OPEN) await this.openSocket();
    await this.run();
  }

  private async run() {
    this.set({ session: await resumeSession(this.snapshot.session!.id) });
    if (this.socket?.readyState !== WebSocket.OPEN) throw new Error("Koneksi ke server kamera terputus.");
    this.send("resume"); // bagi server sama dengan "start"
    this.runningSince = performance.now();
    this.set({ phase: "reading", warningCause: null, error: null });
  }

  private async hold(): Promise<boolean> {
    this.stopClock();
    this.send("pause");
    this.set({ phase: "paused" });
    return this.pauseInDatabase();
  }

  private async pauseInDatabase(): Promise<boolean> {
    try {
      this.set({ session: await pauseSession(this.snapshot.session!.id) });
      return true;
    } catch (error) {
      this.set({ error: text(error) });
      return false;
    }
  }

  private async warn(cause: "not_reading" | "absent") {
    if (this.snapshot.phase !== "reading") return;
    this.stopClock();
    this.pendingWarning = true;
    this.set({ phase: "warning", warningCause: cause });
    await this.exclusive(() => this.saveWarning());
  }

  /** true jika sesi masih bisa dilanjutkan. */
  private async saveWarning(): Promise<boolean> {
    try {
      const session = await recordWarning(this.snapshot.session!.id);
      this.pendingWarning = false;
      this.set({ session, warningCount: session.warning_count, error: null });
      if (session.status !== "failed") return true;
      await this.closeCamera();
      this.end("failed", session);
    } catch (error) {
      this.set({ error: text(error) });
    }
    return false;
  }

  private async disconnect(message: string) {
    this.stopClock();
    this.closeSocket();
    this.stopCamera();
    this.set({ phase: "disconnected", error: message });
    if (this.snapshot.session?.status === "active") {
      await this.pauseInDatabase();
      this.set({ error: message });
    }
  }

  private end(phase: "completed" | "failed", session: ReadingSession) {
    this.forget(session.id);
    this.stopAuth?.();
    this.stopAuth = null;
    this.set({ phase, session, activeS: session.active_s, warningCount: session.warning_count, error: null });
  }

  private reset() {
    this.closeSocket();
    this.stopCamera();
    this.stopAuth?.();
    this.stopAuth = null;
    this.base = this.server = ZERO;
    this.summary = null;
    this.activeBefore = 0;
    this.runningSince = null;
    this.pendingWarning = false;
    this.set(IDLE);
  }

  // ---------- Kamera ----------

  private async openCamera() {
    if (this.stream?.active) return;
    const { visit } = this;
    let stream: MediaStream;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Browser ini tidak mendukung kamera.");
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
    } catch {
      throw new Error("Kamera tidak bisa dibuka. Izinkan akses kamera untuk memulai sesi.");
    }
    if (visit !== this.visit) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error("Halaman ditinggalkan.");
    }
    this.stream = stream;
    stream.getVideoTracks()[0].onended = () => void this.disconnect("Kamera mati. Sesi dijeda.");
    if (this.video) this.video.srcObject = this.stream;
    await this.keepAwake();
    document.addEventListener("visibilitychange", this.keepAwake);
    window.addEventListener("pagehide", this.pauseOnExit);
  }

  private stopCamera() {
    this.stopFrames?.();
    this.stopFrames = null;
    this.stream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    if (typeof document === "undefined") return;
    document.removeEventListener("visibilitychange", this.keepAwake);
    window.removeEventListener("pagehide", this.pauseOnExit);
    void this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
  }

  /** Layar tidak boleh mati saat pengguna membaca buku fisik. */
  private keepAwake = async () => {
    if (!this.stream || document.visibilityState !== "visible") return;
    this.wakeLock = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
  };

  private startFrames() {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const sendFrame = () => {
      const { video, socket } = this;
      if (this.snapshot.phase !== "reading" || !context || !video?.videoWidth) return;
      if (socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 500_000) return;
      canvas.width = FRAME_WIDTH;
      canvas.height = Math.round((FRAME_WIDTH * video.videoHeight) / video.videoWidth);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (blob && socket.readyState === WebSocket.OPEN) socket.send(blob);
        },
        "image/jpeg",
        0.92
      );
    };
    // Timer di Worker tidak diperlambat browser saat tab tidak terlihat.
    const url = URL.createObjectURL(
      new Blob([`setInterval(() => postMessage(0), ${FRAME_INTERVAL_MS})`], { type: "text/javascript" })
    );
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = sendFrame;
    this.stopFrames = () => worker.terminate();
  }

  // ---------- WebSocket ----------

  private openSocket(): Promise<void> {
    this.closeSocket();
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(`${API_URL}/ws/cv/${this.snapshot.session!.id}`);
      this.socket = socket;
      let ready = false;
      const timer = setTimeout(() => socket.close(), READY_TIMEOUT_MS);
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data as string) as ServerMessage;
        if (message.type === "ready") {
          ready = true;
          clearTimeout(timer);
          this.sync(message);
          this.stopFrames?.();
          this.startFrames();
          this.watchToken();
          resolve();
        } else {
          this.receive(message);
        }
      };
      socket.onclose = (event) => {
        clearTimeout(timer);
        if (this.socket !== socket) return;
        this.socket = null;
        const reason = event.reason || "Koneksi ke server kamera terputus.";
        this.onSummary?.();
        if (!ready) reject(new Error(event.reason || "Server kamera tidak bisa dihubungi. Pastikan API kamera berjalan."));
        else if (this.snapshot.phase === "reading") void this.disconnect(reason);
        else if (["paused", "warning"].includes(this.snapshot.phase)) this.set({ phase: "disconnected", error: reason });
      };
    });
  }

  private closeSocket() {
    const { socket } = this;
    this.socket = null;
    if (!socket) return;
    socket.onmessage = socket.onclose = null;
    socket.close();
  }

  private send(type: "resume" | "pause" | "finish") {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ type }));
  }

  private receive(message: ServerMessage) {
    if (message.type === "error") {
      console.warn("API kamera:", message.message);
      return;
    }
    this.server = fromServer(message);
    if (message.type === "summary") {
      this.summary = this.durations();
      this.onSummary?.();
      return;
    }
    const state = message.state ?? this.snapshot.state;
    if (message.type === "warning") {
      this.set({ state, ...this.durations() });
      void this.warn(message.cause ?? "not_reading");
      return;
    }
    const now = performance.now();
    if (state === this.snapshot.state && now - this.lastRender < RENDER_INTERVAL_MS) return;
    this.lastRender = now;
    this.save();
    this.set({ state, activeS: this.activeSeconds(), ...this.durations() });
  }

  /** Server melupakan durasi setelah dimulai ulang atau terputus 10 menit. Durasi lama dipindah ke base. */
  private sync(message: ServerMessage) {
    const fresh = fromServer(message);
    if (sum(fresh) + 1 < sum(this.server)) this.base = add(this.base, this.server);
    this.server = fresh;
    this.save();
  }

  /** Meminta ringkasan akhir. Jika server tidak menjawab, durasi terakhir yang dipakai. */
  private async closeCamera() {
    if (!this.summary && this.socket?.readyState === WebSocket.OPEN) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, SUMMARY_TIMEOUT_MS);
        this.onSummary = () => {
          clearTimeout(timer);
          resolve();
        };
        this.send("finish");
      });
      this.onSummary = null;
    }
    this.closeSocket();
    this.stopCamera();
    this.save();
    this.set(this.durations());
  }

  // ---------- Pembantu ----------

  private durations(): Durations {
    const total = this.summary ?? add(this.base, this.server);
    const round = (value: number) => Math.round(value * 10) / 10;
    return {
      readingS: round(total.readingS),
      uncertainS: round(total.uncertainS),
      absentS: round(total.absentS),
      gapS: round(total.gapS),
    };
  }

  private activeSeconds() {
    return this.activeBefore + (this.runningSince === null ? 0 : (performance.now() - this.runningSince) / 1000);
  }

  private stopClock() {
    this.activeBefore = this.activeSeconds();
    this.runningSince = null;
    this.set({ activeS: this.activeBefore });
  }

  private set(changes: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...changes };
    this.listeners.forEach((listener) => listener());
  }

  // Durasi disimpan di browser supaya tidak hilang saat halaman dimuat ulang.
  private save() {
    const { session } = this.snapshot;
    if (!session) return;
    try {
      localStorage.setItem(`sibook:cv:${session.id}`, JSON.stringify({ base: this.base, server: this.server }));
    } catch {
      // Penyimpanan browser tidak tersedia.
    }
  }

  private load(sessionId: string) {
    try {
      const saved = JSON.parse(localStorage.getItem(`sibook:cv:${sessionId}`) ?? "null");
      if (saved) ({ base: this.base, server: this.server } = saved);
    } catch {
      // Mulai dari nol.
    }
  }

  private forget(sessionId: string) {
    try {
      localStorage.removeItem(`sibook:cv:${sessionId}`);
    } catch {
      // Penyimpanan browser tidak tersedia.
    }
  }

  private watchToken() {
    if (this.stopAuth) return;
    const { data } = createClient().auth.onAuthStateChange((_event, session) => {
      this.accessToken = session?.access_token ?? null;
    });
    this.stopAuth = () => data.subscription.unsubscribe();
  }

  /** Saat tab ditutup, hanya fetch dengan keepalive yang pasti terkirim. */
  private pauseOnExit = () => {
    const { session } = this.snapshot;
    if (!session || session.status !== "active" || !this.accessToken) return;
    this.save();
    void fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/pause_session`, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({ p_session_id: session.id }),
    }).catch(() => undefined);
  };
}
