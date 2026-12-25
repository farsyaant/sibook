"""API kamera SIBOOK.

Jalankan dari folder backend:  python -m uvicorn api.main:app
Halaman tes:                   http://localhost:8000/test
"""
import asyncio
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import UUID

import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse

from api import config
from api.session import CvSession

log = logging.getLogger("sibook.api")


class Entry:
    """Satu sesi beserta thread-nya. MediaPipe selalu dipanggil dari thread yang sama."""

    def __init__(self):
        self.executor = ThreadPoolExecutor(max_workers=1)
        self.session = None
        self.summary = None
        self.connected = True
        self.last_seen = time.monotonic()

    async def run(self, func, *args):
        return await asyncio.get_running_loop().run_in_executor(self.executor, func, *args)

    async def close(self):
        if self.session is not None:
            await self.run(self.session.pipeline.close)
            self.session = None
        self.executor.shutdown(wait=False)


async def purge_forever(sessions):
    while True:
        await asyncio.sleep(30)
        await purge(sessions, time.monotonic())


async def purge(sessions, now):
    for key, entry in list(sessions.items()):
        if not entry.connected and now - entry.last_seen > config.SESSION_TTL_S:
            del sessions[key]
            await entry.close()


@asynccontextmanager
async def lifespan(app):
    if getattr(app.state, "make_pipeline", None) is None:  # tes memakai pipeline tiruan
        from api.pipeline import CvPipeline, SharedModels
        models = SharedModels()
        app.state.make_pipeline = lambda: CvPipeline(models)
    app.state.sessions = {}
    cleaner = asyncio.create_task(purge_forever(app.state.sessions))
    yield
    cleaner.cancel()
    for entry in list(app.state.sessions.values()):
        await entry.close()


app = FastAPI(title="SIBOOK CV API", lifespan=lifespan)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/test", include_in_schema=False)
def test_page():
    return FileResponse(Path(__file__).parent / "static" / "test.html")


def decode(data):
    frame = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    return frame if frame is not None and min(frame.shape[:2]) >= 120 else None


def process_frame(session, received_at, data):
    frame = decode(data)
    if frame is None:
        return None
    return session.add_frame(received_at, frame)


@app.websocket("/ws/cv/{session_id}")
async def cv_socket(ws: WebSocket, session_id: UUID):
    origin = ws.headers.get("origin")
    if origin is not None and origin not in config.ALLOWED_ORIGINS:
        await ws.close(code=1008)
        return
    await ws.accept()

    sessions = ws.app.state.sessions
    entry = sessions.get(session_id)
    if entry is not None and entry.connected:
        await ws.close(code=4409, reason="Sesi sedang dibuka di tempat lain")
        return
    if entry is None:
        if sum(e.summary is None for e in sessions.values()) >= config.MAX_SESSIONS:
            await ws.close(code=4429, reason="Server penuh")
            return
        entry = sessions[session_id] = Entry()
    entry.connected = True

    latest = {}  # hanya gambar terbaru yang diproses, supaya tidak menumpuk
    arrived = asyncio.Event()
    send_lock = asyncio.Lock()

    async def send(kind, **body):
        async with send_lock:
            await ws.send_text(json.dumps({"type": kind, **body}, allow_nan=False))

    async def work():
        session = entry.session
        while True:
            try:
                await asyncio.wait_for(arrived.wait(), timeout=0.5)
            except asyncio.TimeoutError:
                changed, warning = await entry.run(session.tick, time.monotonic())
            else:
                arrived.clear()
                received_at, data = latest["frame"]
                result = await entry.run(process_frame, session, received_at, data)
                if result is None:
                    await send("error", message="Gambar tidak bisa dibaca")
                    continue
                changed, warning = result
            if warning is not None:
                await entry.run(session.pause, time.monotonic())
                await send("warning", cause=warning, **session.status(time.monotonic()))
            elif changed:
                await send("status", **session.status(time.monotonic()))

    async def receive():
        session = entry.session
        while True:
            message = await ws.receive()
            if message["type"] == "websocket.disconnect":
                return
            data = message.get("bytes")
            if data is not None:
                if len(data) > config.MAX_FRAME_BYTES:
                    await send("error", message="Gambar terlalu besar")
                else:
                    latest["frame"] = (time.monotonic(), data)
                    arrived.set()
                continue
            try:
                action = json.loads(message.get("text") or "").get("type")
            except (ValueError, AttributeError):
                action = None
            if action in ("start", "resume"):
                await entry.run(session.resume, time.monotonic())
                await send("status", **session.status(time.monotonic()))
            elif action == "pause":
                await entry.run(session.pause, time.monotonic())
                await send("status", **session.status(time.monotonic()))
            elif action == "finish":
                entry.summary = await entry.run(session.finish)
                return
            else:
                await send("error", message="Perintah tidak dikenal")

    try:
        if entry.summary is None and entry.session is None:
            entry.session = CvSession(await entry.run(ws.app.state.make_pipeline))
        if entry.summary is None:
            await send("ready", warn_not_reading_s=config.WARN_NOT_READING_S, warn_absent_s=config.WARN_ABSENT_S,
                       **entry.session.status(time.monotonic()))
            tasks = [asyncio.create_task(receive()), asyncio.create_task(work())]
            try:
                done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            finally:
                for task in tasks:
                    task.cancel()
            await asyncio.gather(*pending, return_exceptions=True)
            for task in done:
                task.result()
            if entry.summary is not None:
                await entry.close()  # modelnya dilepas, ringkasannya disimpan sementara
        if entry.summary is not None:
            await send("summary", **entry.summary)
            await ws.close()
    except (WebSocketDisconnect, RuntimeError) as error:
        if entry.session is None and entry.summary is None:
            sessions.pop(session_id, None)
        log.info("Koneksi %s berakhir: %s", session_id, error)
    except Exception:
        log.exception("Sesi %s gagal diproses", session_id)
        if entry.session is None and entry.summary is None:
            sessions.pop(session_id, None)
        try:
            await ws.close(code=1011)
        except RuntimeError:
            pass
    finally:
        # Tanpa await, supaya tetap berjalan walau koneksinya dibatalkan mendadak.
        if entry.session is not None:
            entry.executor.submit(entry.session.pause, time.monotonic())
        entry.connected = False
        entry.last_seen = time.monotonic()
