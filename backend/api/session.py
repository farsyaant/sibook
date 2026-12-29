"""Aturan satu sesi baca: jam sesi, durasi, dan peringatan. Tidak menyimpan gambar."""
from api import config
from src.features.session_verification import SessionTracker

READING_RESETS_AFTER_S = 1.0  # READING sekejap tidak menghapus hitungan peringatan


class WarningWatch:
    def __init__(self, not_reading_limit, absent_limit):
        self.not_reading_limit = not_reading_limit
        self.absent_limit = absent_limit
        self.reset()

    def reset(self):
        self.not_reading_since = self.absent_since = self.reading_since = None

    def update(self, t, state, since=None):
        """`since` dipakai saat gambar berhenti, supaya dihitung dari gambar terakhir."""
        start = t if since is None else since
        if state == "READING":
            self.absent_since = None
            if self.reading_since is None:
                self.reading_since = t
            if t - self.reading_since >= READING_RESETS_AFTER_S:
                self.not_reading_since = None
            return None
        self.reading_since = None
        if self.not_reading_since is None:
            self.not_reading_since = start
        if state != "ABSENT":
            self.absent_since = None
        elif self.absent_since is None:
            self.absent_since = start
        if self.absent_since is not None and t - self.absent_since >= self.absent_limit:
            return "absent"
        if t - self.not_reading_since >= self.not_reading_limit:
            return "not_reading"
        return None

    def elapsed(self, t):
        def age(since):
            return 0.0 if since is None else round(max(0.0, t - since), 1)
        return {"not_reading_for_s": age(self.not_reading_since), "absent_for_s": age(self.absent_since)}


class CvSession:
    """Sesi dimulai dalam keadaan dijeda. Jam sesi berhenti selama jeda."""

    def __init__(self, pipeline, not_reading_limit=None, absent_limit=None, base=None):
        self.pipeline = pipeline
        self.base = base or {}  # durasi dari koneksi sebelumnya
        self.tracker = SessionTracker()
        self.watch = WarningWatch(
            config.WARN_NOT_READING_S if not_reading_limit is None else not_reading_limit,
            config.WARN_ABSENT_S if absent_limit is None else absent_limit)
        self.paused = True
        self.ended = False
        self.origin = None  # waktu nyata yang setara dengan detik ke-0
        self.paused_at = None
        self.last_frame_t = None
        self.resumed_t = 0.0
        self.state = "UNCERTAIN"
        self.reason = "STARTING"

    def _clock(self, now):
        return now - self.origin

    def resume(self, now):
        if self.ended or not self.paused:
            return
        self.origin = now if self.origin is None else self.origin + (now - self.paused_at)
        self.paused = False
        self.paused_at = None
        self.resumed_t = self._clock(now)
        self.watch.reset()
        self.pipeline.reset_history()
        self.state, self.reason = "UNCERTAIN", "STARTING"

    def pause(self, now):
        if self.ended or self.paused:
            return
        self.paused = True
        self.paused_at = now

    def add_frame(self, now, frame):
        """Mengembalikan (diproses, peringatan)."""
        if self.paused or self.ended:
            return False, None
        t = self._clock(now)
        if t < 0 or (self.last_frame_t is not None and t - self.last_frame_t < config.MIN_FRAME_INTERVAL_S):
            return False, None
        row = self.pipeline.process(frame, t)
        self.tracker.update(t, row)
        self.last_frame_t = t
        self.state, self.reason = row["temporal_state"], row["temporal_reason"]
        return True, self.watch.update(t, self.state)

    def tick(self, now):
        """Dipanggil saat tidak ada gambar masuk. Mengembalikan (berubah, peringatan)."""
        if self.paused or self.ended:
            return False, None
        t = self._clock(now)
        since = max(self.resumed_t, self.last_frame_t or 0.0)
        if t - since < config.NO_FRAME_S:
            return False, None
        self.state, self.reason = "ABSENT", "NO_FRAMES"
        return True, self.watch.update(t, "ABSENT", since)

    def durations(self):
        return {f"{key}_s": round(self.base.get(f"{key}_s", 0) + self.tracker.totals[key], 1)
                for key in ("reading", "uncertain", "absent", "gap")}

    def status(self, now):
        t = 0.0 if self.origin is None else self._clock(self.paused_at if self.paused and self.paused_at is not None else now)
        return {"state": self.state, "reason": self.reason, "paused": self.paused, **self.durations(), **self.watch.elapsed(t)}

    def finish(self):
        if not self.ended:
            self.ended = True
            self.tracker.finish("USER_STOP")
        return self.durations()
