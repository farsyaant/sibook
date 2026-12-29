// Utilitas suara ringan menggunakan Web Audio API untuk notifikasi sesi membaca.
// Tidak memerlukan file audio eksternal sehingga bekerja instan di browser.

let audioCtx: AudioContext | null = null;
const activeOscillators = new Set<OscillatorNode>();

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioContextClass) return null;

    if (!audioCtx || audioCtx.state === "closed") {
      audioCtx = new AudioContextClass();
    }

    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Menghentikan seluruh suara notifikasi yang sedang berjalan
 * agar tidak tertinggal atau bertumpuk saat sesi selesai/berubah.
 */
export function stopAllSounds(): void {
  for (const osc of activeOscillators) {
    try {
      osc.onended = null;
      osc.stop();
      osc.disconnect();
    } catch {
      // Oscillator mungkin sudah berhenti sebelumnya.
    }
  }
  activeOscillators.clear();
}

/**
 * Membuka izin audio pada interaksi pengguna (misal saat klik Mulai/Lanjut)
 * agar notifikasi suara tetap bisa berbunyi saat pengguna fokus membaca.
 */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    }
  } catch {
    // Abaikan jika browser menolak inisialisasi audio; fallback visual tetap berjalan.
  }
}

interface ToneOptions {
  frequency: number;
  startTime: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
}

function scheduleTone(ctx: AudioContext, opts: ToneOptions): void {
  const { frequency, startTime, duration, type = "sine", volume = 0.2 } = opts;

  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  oscillator.connect(gain);
  gain.connect(ctx.destination);

  activeOscillators.add(oscillator);
  oscillator.onended = () => {
    activeOscillators.delete(oscillator);
    try {
      oscillator.disconnect();
      gain.disconnect();
    } catch {
      // Abaikan error pembersihan node audio.
    }
  };

  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.02);
}

function playSequence(schedule: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const run = () => {
    try {
      // Hentikan nada sebelumnya agar tidak bertumpuk.
      stopAllSounds();
      schedule(ctx);
    } catch {
      // Fallback visual tetap aktif jika pemutaran gagal.
    }
  };

  try {
    if (ctx.state === "suspended") {
      void ctx.resume().then(run).catch(() => undefined);
      return;
    }
    run();
  } catch {
    // Abaikan error autoplay policy.
  }
}

/**
 * Suara peringatan saat buku/aktivitas membaca tidak terdeteksi.
 * Menggunakan dua pasang nada pendek yang jelas namun tidak terlalu mengagetkan.
 */
export function playWarningSound(): void {
  playSequence((ctx) => {
    const now = ctx.currentTime;
    scheduleTone(ctx, {
      frequency: 660,
      startTime: now,
      duration: 0.14,
      type: "triangle",
      volume: 0.24,
    });
    scheduleTone(ctx, {
      frequency: 520,
      startTime: now + 0.16,
      duration: 0.18,
      type: "triangle",
      volume: 0.24,
    });
    scheduleTone(ctx, {
      frequency: 660,
      startTime: now + 0.52,
      duration: 0.14,
      type: "triangle",
      volume: 0.22,
    });
    scheduleTone(ctx, {
      frequency: 520,
      startTime: now + 0.68,
      duration: 0.22,
      type: "triangle",
      volume: 0.22,
    });
  });
}

/**
 * Suara notifikasi saat timer target membaca selesai.
 * Nada naik hangat menandakan target sesi telah tercapai.
 */
export function playTimerCompleteSound(): void {
  playSequence((ctx) => {
    const now = ctx.currentTime;
    // Arpeggio C5 - E5 - G5 - C6
    scheduleTone(ctx, {
      frequency: 523.25,
      startTime: now,
      duration: 0.2,
      type: "sine",
      volume: 0.22,
    });
    scheduleTone(ctx, {
      frequency: 659.25,
      startTime: now + 0.16,
      duration: 0.2,
      type: "sine",
      volume: 0.22,
    });
    scheduleTone(ctx, {
      frequency: 783.99,
      startTime: now + 0.32,
      duration: 0.24,
      type: "sine",
      volume: 0.24,
    });
    scheduleTone(ctx, {
      frequency: 1046.5,
      startTime: now + 0.52,
      duration: 0.55,
      type: "sine",
      volume: 0.24,
    });
  });
}
