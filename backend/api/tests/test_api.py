"""Menguji aturan sesi dan WebSocket tanpa file model. Jalankan dari folder backend:
python -m unittest discover -s api/tests -t .
"""
import asyncio
import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import cv2
import httpx
import numpy as np
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from api import config
from api.database import Database
from api.main import app, cv_socket
from api.session import CvSession

READING = dict(raw_state="READING", temporal_state="READING", temporal_reason="TEMPORAL_READING",
               ml_reason="ML_READING", ml_observable=1, ml_presence=1)
UNCERTAIN = dict(READING, raw_state="UNCERTAIN", temporal_state="UNCERTAIN", temporal_reason="TEMPORAL_LOW_SCORE",
                 ml_reason="ML_NONREADING_OR_LOW_SCORE")
ABSENT = dict(raw_state="ABSENT", temporal_state="ABSENT", temporal_reason="ABSENT_CONFIRMED",
              ml_reason="BOTH_NEGATIVE_PROVISIONAL", ml_observable=1, ml_presence=0)


class FakePipeline:
    def __init__(self, row=READING):
        self.row = row
        self.resets = 0
        self.closed = False

    def process(self, frame, t):
        return self.row

    def reset_history(self):
        self.resets += 1

    def close(self):
        self.closed = True


class FakeDatabase:
    """Semua sesi milik token "pemilik"."""

    def __init__(self):
        self.rows = {}
        self.saves = 0
        self.down = False

    async def open_session(self, session_id, token):
        if self.down:
            raise httpx.ConnectError("mati")
        if token != "pemilik":
            return None
        return dict(self.rows.setdefault(session_id, dict.fromkeys(("reading_s", "uncertain_s", "absent_s", "gap_s"), 0.0)))

    async def save(self, session_id, durations):
        if self.down:
            raise httpx.ConnectError("mati")
        self.saves += 1
        self.rows[session_id] = dict(durations)

    async def close(self): ...


class SessionTest(unittest.TestCase):
    def setUp(self):
        self.pipeline = FakePipeline()
        self.session = CvSession(self.pipeline, not_reading_limit=60, absent_limit=30)
        self.now = 1000.0
        self.session.resume(self.now)

    def play(self, row, seconds):
        """Mengirim 10 gambar per detik, berhenti saat peringatan muncul."""
        self.pipeline.row = row
        for i in range(round(seconds * 10)):
            self.now += 0.1
            _, warning = self.session.add_frame(self.now, None)
            if warning:
                return warning, (i + 1) / 10
        return None, seconds

    def silence(self, seconds):
        for i in range(round(seconds * 2)):
            self.now += 0.5
            _, warning = self.session.tick(self.now)
            if warning:
                return warning, (i + 1) / 2
        return None, seconds

    def test_reading_time_is_counted(self):
        self.assertEqual(self.play(READING, 90)[0], None)
        self.assertAlmostEqual(self.session.durations()["reading_s"], 89.9, delta=0.2)

    def test_warning_after_60s_not_reading(self):
        self.play(READING, 5)
        warning, after = self.play(UNCERTAIN, 90)
        self.assertEqual(warning, "not_reading")
        self.assertAlmostEqual(after, 60, delta=0.3)

    def test_warning_after_30s_absent(self):
        self.play(READING, 5)
        warning, after = self.play(ABSENT, 90)
        self.assertEqual(warning, "absent")
        self.assertAlmostEqual(after, 30, delta=0.3)

    def test_absent_and_uncertain_together_count_as_not_reading(self):
        self.play(READING, 5)
        self.assertIsNone(self.play(ABSENT, 25)[0])
        warning, after = self.play(UNCERTAIN, 60)
        self.assertEqual((warning, round(after)), ("not_reading", 35))

    def test_reading_resets_the_count_but_a_blip_does_not(self):
        self.play(UNCERTAIN, 50)
        self.play(READING, 0.5)
        self.assertEqual(self.play(UNCERTAIN, 20)[0], "not_reading")
        self.session.pause(self.now)
        self.session.resume(self.now)
        self.play(UNCERTAIN, 50)
        self.play(READING, 3)
        self.assertIsNone(self.play(UNCERTAIN, 50)[0])

    def test_no_frames_means_absent(self):
        self.play(READING, 5)
        warning, after = self.silence(60)
        self.assertEqual(warning, "absent")
        self.assertAlmostEqual(after, 30, delta=0.6)
        self.assertEqual(self.session.reason, "NO_FRAMES")
        # Setelah lanjut, hitungan mulai dari nol lagi.
        self.session.pause(self.now)
        self.now += 100
        self.session.resume(self.now)
        self.assertIsNone(self.silence(25)[0])

    def test_no_frames_from_the_start(self):
        self.assertEqual(self.silence(60)[0], "absent")

    def test_pause_stops_the_clock(self):
        self.play(READING, 10)
        self.session.pause(self.now)
        before = self.session.durations()
        self.assertEqual(self.session.add_frame(self.now + 1, None), (False, None))
        self.assertEqual(self.session.tick(self.now + 500), (False, None))
        self.now += 600
        self.session.resume(self.now)
        self.play(READING, 10)
        after = self.session.durations()
        self.assertAlmostEqual(after["reading_s"] - before["reading_s"], 10, delta=0.3)
        self.assertLess(after["gap_s"], 0.5)
        self.assertEqual(self.pipeline.resets, 2)

    def test_frames_too_close_are_dropped(self):
        self.assertTrue(self.session.add_frame(self.now + 1, None)[0])
        self.assertFalse(self.session.add_frame(self.now + 1.01, None)[0])

    def test_total_never_exceeds_session_time(self):
        self.play(READING, 20); self.play(UNCERTAIN, 20); self.silence(10); self.play(ABSENT, 10)
        self.assertLessEqual(sum(self.session.durations().values()), self.now - 1000 + 0.3)


class SocketTest(unittest.TestCase):
    def setUp(self):
        self.pipelines = []
        self.db = app.state.db = FakeDatabase()

        def make():
            self.pipelines.append(FakePipeline())
            return self.pipelines[-1]

        app.state.make_pipeline = make
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)
        self.jpeg = cv2.imencode(".jpg", np.full((360, 640, 3), 127, np.uint8))[1].tobytes()

    def connect(self, session_id, token="pemilik", **kwargs):
        """Menyambung dan mengirim token, seperti yang dilakukan browser."""
        socket = self.client.websocket_connect(f"/ws/cv/{session_id}", **kwargs)
        enter = socket.__enter__

        class Connected:
            def __enter__(self):
                ws = enter()
                ws.send_json({"type": "auth", "token": token})
                return ws

            def __exit__(self, *args):
                return socket.__exit__(*args)

        return Connected()

    def rejected(self, socket):
        with socket as ws, self.assertRaises(WebSocketDisconnect) as caught:
            ws.receive_json()
        return caught.exception.code

    def until(self, ws, kind):
        for _ in range(200):
            message = ws.receive_json()
            if message["type"] == kind:
                return message
        self.fail("Tidak menerima " + kind)

    def stream(self, ws, count):
        for _ in range(count):
            ws.send_bytes(self.jpeg)
            time.sleep(0.1)

    def test_full_session(self):
        with self.connect(uuid4()) as ws:
            ready = ws.receive_json()
            self.assertEqual((ready["type"], ready["paused"], ready["warn_not_reading_s"]), ("ready", True, 60))
            ws.send_json({"type": "start"})
            self.stream(ws, 12)
            ws.send_json({"type": "finish"})
            summary = self.until(ws, "summary")
            self.assertGreater(summary["reading_s"], 0.5)
            self.assertEqual(set(summary), {"type", "reading_s", "uncertain_s", "absent_s", "gap_s"})
        self.assertTrue(self.pipelines[0].closed)

    def test_frames_before_start_are_ignored(self):
        with self.connect(uuid4()) as ws:
            ws.receive_json()
            self.stream(ws, 5)
            ws.send_json({"type": "finish"})
            self.assertEqual(self.until(ws, "summary")["reading_s"], 0)

    def test_warning_pauses_until_resume(self):
        with patch.object(config, "WARN_NOT_READING_S", 0.5), self.connect(uuid4()) as ws:
            ws.receive_json()
            self.pipelines[0].row = UNCERTAIN
            ws.send_json({"type": "start"})
            self.stream(ws, 10)
            warning = self.until(ws, "warning")
            self.assertEqual((warning["cause"], warning["paused"]), ("not_reading", True))
            ws.send_json({"type": "resume"})
            self.assertFalse(self.until(ws, "status")["paused"])
            ws.send_json({"type": "finish"})

    def test_reconnect_keeps_the_totals(self):
        session_id = uuid4()
        with self.connect(session_id) as ws:
            ws.receive_json()
            ws.send_json({"type": "start"})
            self.stream(ws, 12)
        with self.connect(session_id) as ws:
            ready = ws.receive_json()
            self.assertTrue(ready["paused"])
            self.assertGreater(ready["reading_s"], 0.5)
            self.assertEqual(self.db.rows[session_id]["reading_s"], ready["reading_s"])
            ws.send_json({"type": "resume"})
            self.stream(ws, 12)
            ws.send_json({"type": "finish"})
            self.assertGreater(self.until(ws, "summary")["reading_s"], ready["reading_s"] + 0.5)
        self.assertTrue(all(p.closed for p in self.pipelines))

    def test_summary_is_saved_before_it_is_sent(self):
        session_id = uuid4()
        with self.connect(session_id) as ws:
            ws.receive_json()
            ws.send_json({"type": "start"})
            self.stream(ws, 8)
            ws.send_json({"type": "finish"})
            summary = self.until(ws, "summary")
            summary.pop("type")
            self.assertEqual(self.db.rows[session_id], summary)

    def test_totals_are_saved_during_the_session(self):
        session_id = uuid4()
        with patch.object(config, "SAVE_EVERY_S", 0.2), self.connect(session_id) as ws:
            ws.receive_json()
            ws.send_json({"type": "start"})
            self.stream(ws, 10)
            self.assertGreater(self.db.rows[session_id]["reading_s"], 0.3)
            self.db.down = True  # database mati sebentar tidak menghentikan sesi
            self.stream(ws, 5)
            self.db.down = False
            ws.send_json({"type": "finish"})
            self.until(ws, "summary")

    def test_finish_is_not_confirmed_if_it_cannot_be_saved(self):
        with self.connect(uuid4()) as ws:
            ws.receive_json()
            self.db.down = True
            ws.send_json({"type": "finish"})
            with self.assertRaises(WebSocketDisconnect) as caught:
                self.until(ws, "summary")
            self.assertEqual(caught.exception.code, 1011)

    def test_only_the_owner_can_connect(self):
        self.assertEqual(self.rejected(self.connect(uuid4(), token="orang lain")), 4401)
        for token in ("", None, 5, "é", "a\nb"):
            self.assertEqual(self.rejected(self.connect(uuid4(), token=token)), 4401)
        with self.client.websocket_connect(f"/ws/cv/{uuid4()}") as ws, self.assertRaises(WebSocketDisconnect) as caught:
            ws.send_json({"type": "start"})
            ws.receive_json()
        self.assertEqual(caught.exception.code, 4401)
        with patch.object(config, "AUTH_TIMEOUT_S", 0.1), self.client.websocket_connect(f"/ws/cv/{uuid4()}") as ws:
            with self.assertRaises(WebSocketDisconnect):
                ws.receive_json()
        self.db.down = True
        self.assertEqual(self.rejected(self.connect(uuid4())), 1011)
        self.assertEqual((self.pipelines, self.db.saves), ([], 0))

    def test_bad_input_does_not_end_the_session(self):
        with self.connect(uuid4()) as ws:
            ws.receive_json()
            ws.send_json({"type": "start"})
            for bad in (b"bukan gambar", b"x" * (config.MAX_FRAME_BYTES + 1)):
                ws.send_bytes(bad)
                self.until(ws, "error")
            for bad in ("bukan json", "[]", '{"type": "hapus"}'):
                ws.send_text(bad)
                self.until(ws, "error")
            self.stream(ws, 3)
            ws.send_json({"type": "finish"})
            self.until(ws, "summary")

    def test_same_session_twice_and_server_full(self):
        session_id = uuid4()
        with patch.object(config, "MAX_SESSIONS", 1):
            with self.connect(session_id) as ws:
                ws.receive_json()
                self.assertEqual(self.rejected(self.connect(session_id)), 4409)
                self.assertEqual(self.rejected(self.connect(uuid4())), 4429)
            time.sleep(0.2)
            with self.connect(uuid4()) as ws:  # tempatnya langsung kosong lagi
                self.assertEqual(ws.receive_json()["type"], "ready")

    def test_other_websites_are_rejected(self):
        with self.assertRaises(WebSocketDisconnect):
            with self.connect(uuid4(), headers={"origin": "https://situs-lain.com"}):
                pass
        with self.connect(uuid4(), headers={"origin": "http://localhost:3000"}) as ws:
            self.assertEqual(ws.receive_json()["type"], "ready")

    def test_disconnect_right_after_a_frame(self):
        """Python 3.9: wait_for bisa mengabaikan pembatalan, sehingga sesi tetap dianggap terbuka."""
        messages = [
            {"type": "websocket.receive", "text": '{"type": "start"}'},
            {"type": "websocket.receive", "bytes": self.jpeg},
            {"type": "websocket.disconnect"},
        ]
        state = SimpleNamespace(sessions={}, closing=set(), db=FakeDatabase(), make_pipeline=FakePipeline)

        class FakeSocket:
            headers = {}
            app = SimpleNamespace(state=state)

            async def receive_text(self):
                return '{"type": "auth", "token": "pemilik"}'

            async def receive(self):
                return messages.pop(0)

            async def accept(self): ...
            async def send_text(self, text): ...
            async def close(self, code=1000, reason=None): ...

        async def scenario():
            await asyncio.wait_for(cv_socket(FakeSocket(), uuid4()), 3)
            await asyncio.gather(*state.closing)

        asyncio.run(scenario())
        self.assertEqual(state.sessions, {})

    def test_health(self):
        self.assertEqual(self.client.get("/health").json(), {"status": "ok"})


class DatabaseTest(unittest.TestCase):
    def call(self, handler, action):
        async def scenario():
            db = Database("https://x.supabase.co/", "umum", "rahasia", transport=httpx.MockTransport(handler))
            try:
                return await action(db)
            finally:
                await db.close()
        return asyncio.run(scenario())

    def test_owner_check_uses_the_user_token_not_the_secret(self):
        seen = []

        def handler(request):
            seen.append(request)
            return httpx.Response(200, json=[{"reading_s": 12.5, "uncertain_s": None, "absent_s": 0, "gap_s": 1}])

        row = self.call(handler, lambda db: db.open_session("abc", "token"))
        self.assertEqual(row, {"reading_s": 12.5, "uncertain_s": 0.0, "absent_s": 0.0, "gap_s": 1.0})
        self.assertEqual((seen[0].headers["apikey"], seen[0].headers["authorization"]), ("umum", "Bearer token"))
        self.assertEqual(seen[0].url.path, "/rest/v1/reading_sessions")
        self.assertNotIn("rahasia", str(seen[0].headers))

    def test_unknown_session_and_expired_login(self):
        self.assertIsNone(self.call(lambda r: httpx.Response(200, json=[]), lambda db: db.open_session("a", "t")))
        self.assertIsNone(self.call(lambda r: httpx.Response(401, json={}), lambda db: db.open_session("a", "t")))
        with self.assertRaises(httpx.HTTPError):
            self.call(lambda r: httpx.Response(503), lambda db: db.open_session("a", "t"))

    def test_save_only_touches_open_sessions(self):
        def handler(request):
            self.assertEqual((request.method, request.headers["apikey"]), ("PATCH", "rahasia"))
            self.assertNotIn("authorization", request.headers)
            self.assertEqual(request.url.params["status"], "in.(active,paused)")
            return httpx.Response(204)

        self.call(handler, lambda db: db.save("a", {"reading_s": 1}))


if __name__ == "__main__":
    unittest.main()
