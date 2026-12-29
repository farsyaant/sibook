"""Akses server kamera ke tabel reading_sessions di Supabase."""
import httpx

COLUMNS = ("reading_s", "uncertain_s", "absent_s", "gap_s")


class Database:
    def __init__(self, url, publishable_key, secret_key, transport=None):
        self.publishable_key = publishable_key
        self.secret_key = secret_key
        self.client = httpx.AsyncClient(base_url=f"{url.rstrip('/')}/rest/v1", timeout=4, transport=transport)

    async def open_session(self, session_id, token):
        """Durasi tersimpan milik sesi yang masih terbuka, atau None jika sesi ini bukan milik pemegang token."""
        response = await self.client.get(
            "/reading_sessions",
            params={"id": f"eq.{session_id}", "status": "in.(active,paused)", "select": ",".join(COLUMNS)},
            headers={"apikey": self.publishable_key, "Authorization": f"Bearer {token}"})
        if response.status_code in (401, 403):
            return None
        response.raise_for_status()
        rows = response.json()  # RLS hanya mengembalikan sesi milik pengguna itu sendiri
        return {key: float(rows[0][key] or 0) for key in COLUMNS} if rows else None

    async def save(self, session_id, durations):
        """Tidak mengubah apa pun jika sesinya sudah diakhiri."""
        response = await self.client.patch(
            "/reading_sessions",
            params={"id": f"eq.{session_id}", "status": "in.(active,paused)"},
            headers={"apikey": self.secret_key, "Prefer": "return=minimal"},
            json=durations)
        response.raise_for_status()

    async def close(self):
        await self.client.aclose()
