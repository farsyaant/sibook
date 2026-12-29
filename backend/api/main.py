"""API kamera SIBOOK.

Jalankan dari folder backend:  python -m uvicorn api.main:app --env-file api/.env
"""
import asyncio
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from uuid import UUID

import cv2
import httpx
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

from api import config
from api.database import Database
from api.session import CvSession

log = logging.getLogger("sibook.api")


class Entry:
    """Satu koneksi beserta thread-nya. MediaPipe selalu dipanggil dari thread yang sama."""

    def __init__(self):
        self.executor = ThreadPoolExecutor(max_workers=1)
        self.session = None
        self.ending = False
        self.closed = asyncio.Event()

    async def run(self, func, *args):
        return await asyncio.get_running_loop().run_in_executor(self.executor, func, *args)


async def close_entry(state, session_id, entry):
    """Menyimpan durasi terakhir lalu melepas model. Berjalan sendiri, walau koneksinya putus mendadak."""
    try:
        if entry.session is not None:
            await entry.run(entry.session.pause, time.monotonic())
            try:
                await state.db.save(session_id, entry.session.durations())
            except httpx.HTTPError as error:
                log.warning("Durasi sesi %s gagal disimpan: %s", session_id, error)
            await entry.run(entry.session.pipeline.close)
    finally:
        entry.executor.shutdown(wait=False)
        del state.sessions[session_id]
        entry.closed.set()


@asynccontextmanager
async def lifespan(app):
    state = app.state
    if getattr(state, "db", None) is None:  # tes memakai database dan pipeline tiruan
        state.db = Database(*config.supabase_keys())
    if getattr(state, "make_pipeline", None) is None:
        from api.pipeline import CvPipeline, SharedModels
        models = SharedModels()
        state.make_pipeline = lambda: CvPipeline(models)
    state.sessions = {}
    state.closing = set()
    yield
    await asyncio.gather(*state.closing, return_exceptions=True)
    await state.db.close()


app = FastAPI(title="SIBOOK CV API", lifespan=lifespan)


@app.get("/health")
def health():
    return {"status": "ok"}


def decode(data):
    frame = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    return frame if frame is not None and min(frame.shape[:2]) >= 120 else None


def process_frame(session, received_at, data):
    frame = decode(data)
    if frame is None:
        return None
    return session.add_frame(received_at, frame)


async def receive_token(ws):
    """Pesan pertama harus {"type": "auth", "token": ...}."""
    try:
        message = json.loads(await asyncio.wait_for(ws.receive_text(), config.AUTH_TIMEOUT_S))
        token = message["token"] if message["type"] == "auth" else None
    except (asyncio.TimeoutError, ValueError, KeyError, TypeError):
        return None
    return token if isinstance(token, str) and token.isascii() and token.isprintable() else None


@app.websocket("/ws/cv/{session_id}")
async def cv_socket(ws: WebSocket, session_id: UUID):
    origin = ws.headers.get("origin")
    if origin is not None and origin not in config.ALLOWED_ORIGINS:
        await ws.close(code=1008)
        return
    await ws.accept()

    state = ws.app.state
    try:
        token = await receive_token(ws)
        previous = state.sessions.get(session_id)
        if previous is not None and previous.ending:
            await previous.closed.wait()  # durasi dari koneksi sebelumnya sedang disimpan
        saved = await state.db.open_session(session_id, token) if token else None
    except WebSocketDisconnect:
        return
    except httpx.HTTPError as error:
        log.warning("Sesi %s tidak bisa diperiksa: %s", session_id, error)
        await ws.close(code=1011, reason="Database tidak bisa dihubungi")
        return
    if saved is None:
        await ws.close(code=4401, reason="Sesi tidak ditemukan atau login sudah berakhir")
        return
    if session_id in state.sessions:
        await ws.close(code=4409, reason="Sesi sedang dibuka di tempat lain")
        return
    if len(state.sessions) >= config.MAX_SESSIONS:
        await ws.close(code=4429, reason="Server kamera sedang penuh. Coba lagi nanti.")
        return
    entry = state.sessions[session_id] = Entry()

    latest = {}  # hanya gambar terbaru yang diproses, supaya tidak menumpuk
    arrived = asyncio.Event()
    closing = asyncio.Event()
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
                timed_out = True
            else:
                timed_out = False
            if closing.is_set():  # di Python 3.9, wait_for bisa mengabaikan task.cancel()
                return
            if timed_out:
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

    async def autosave():
        while True:
            await asyncio.sleep(config.SAVE_EVERY_S)
            try:
                await state.db.save(session_id, entry.session.durations())
            except httpx.HTTPError as error:
                log.warning("Durasi sesi %s belum tersimpan: %s", session_id, error)

    async def receive():
        """Mengembalikan True jika pengguna mengakhiri sesi, False jika koneksinya putus."""
        session = entry.session
        while True:
            message = await ws.receive()
            if message["type"] == "websocket.disconnect":
                return False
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
                return True
            else:
                await send("error", message="Perintah tidak dikenal")

    try:
        pipeline = await entry.run(state.make_pipeline)
        entry.session = CvSession(pipeline, base=saved)
        await state.db.save(session_id, saved)  # memastikan hasil bisa disimpan sebelum pengguna mulai membaca
        await send("ready", warn_not_reading_s=config.WARN_NOT_READING_S, warn_absent_s=config.WARN_ABSENT_S,
                   **entry.session.status(time.monotonic()))
        receiver = asyncio.create_task(receive())
        tasks = [receiver, asyncio.create_task(work()), asyncio.create_task(autosave())]
        try:
            done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        finally:
            closing.set()
            for task in tasks:
                task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)
        for task in done:
            task.result()
        if receiver in done and receiver.result():
            summary = await entry.run(entry.session.finish)
            await state.db.save(session_id, summary)
            await send("summary", **summary)
            await ws.close()
    except (WebSocketDisconnect, RuntimeError) as error:
        log.info("Koneksi %s berakhir: %s", session_id, error)
    except Exception as error:
        log.error("Sesi %s gagal diproses", session_id, exc_info=error)
        try:
            await ws.close(code=1011, reason="Hasil kamera gagal disimpan" if isinstance(error, httpx.HTTPError) else None)
        except RuntimeError:
            pass
    finally:
        entry.ending = True
        task = asyncio.create_task(close_entry(state, session_id, entry))
        state.closing.add(task)
        task.add_done_callback(state.closing.discard)
