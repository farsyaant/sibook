# Penghubung SIBOOK

Semua data Supabase dan kamera dipakai lewat `@/lib/sibook`. Halaman tidak perlu memanggil Supabase langsung.
Contoh yang sudah berjalan ada di `src/app/tes/page.tsx`.

```tsx
import { getShelf, getMyStats, useReadingSession } from "@/lib/sibook";
```

## Aturan umum

- Dipakai di client component (`"use client"`).
- Setiap function melempar `Error` jika gagal. `error.message` sudah berbahasa Indonesia dan bisa langsung ditampilkan.
- Hapus `lib/demo-data.ts` dan `app/tes` setelah semua halaman tersambung.

## Function per halaman

| Halaman | Function |
|---|---|
| Daftar dan profil | `getMyProfile`, `updateProfile`, `signOut`, `getCategories`, `getBadges`, `getAvatarItems`, `equipAvatarItem` |
| Beranda | `getMyStats`, `getShelf`, `getRecommendations` |
| Rak buku | `getShelf`, `searchCatalog`, `addToShelf`, `addToCatalog`, `updateShelf`, `removeFromShelf`, `totalPages`, `getPredictions`, `describePrediction` |
| Sesi baca | `useReadingSession`, `getOpenSession`, `cancelSession` |
| Selesai sesi | `getSession`, `saveReflection`, `countWords`, `getMyStats` |
| Catatan | `getReflections`, `saveReflection`, `updateReflection`, `deleteReflection` |
| Komunitas | `getLeague`, `getFriendRanking`, `getFriendships`, `sendFriendRequest`, `respondFriendRequest`, `removeFriend`, `getFriendFeed`, `toggleCheer`, `getChallenges`, `createChallenge`, `joinChallenge` |

Yang perlu diperhatikan:

- **Menambah buku:** cari dulu dengan `searchCatalog`. Jika tidak ada, `addToCatalog`, lalu `addToShelf`. Kategori harus dari `getCategories`; "General" ditolak database.
- **Jumlah halaman:** pakai `totalPages(item)`, bukan `item.book.total_pages`, karena edisi pengguna bisa berbeda.
- **Rating:** `updateShelf(id, { rating: 5 })`, hanya untuk buku berstatus `completed`.
- **Kategori favorit:** `updateProfile({ favorite_categories: ["Romansa"] })`, maksimal 3 dan bukan "Lainnya".
- **Liga:** `getLeague()` kosong sampai pengguna mendapat XP sesi minggu ini.

## Sesi baca dengan kamera

`useReadingSession` mengurus kamera, server kamera, peringatan, jeda, dan penyimpanan. Halaman hanya menampilkan `phase` dan memanggil aksi.

```tsx
const sesi = useReadingSession();

<video ref={sesi.videoRef} autoPlay playsInline muted />
<button onClick={() => sesi.start(userBook.id, 25)}>Mulai</button>
```

Elemen `<video>` harus tetap terpasang selama sesi. Jika pratinjau tidak ingin terlihat, sembunyikan dengan CSS.

| `sesi.phase` | Tampilan |
|---|---|
| `idle` | Belum mulai. Jika `sesi.error` terisi, tampilkan pesannya. |
| `connecting` | "Menyalakan kamera..." |
| `reading` | Timer `activeS`, status `state`, tombol Jeda dan Selesai |
| `paused` | Tombol Lanjut, Selesai, dan Batalkan |
| `warning` | "Reading Not Detected", `warningCount` dari `maxWarnings`, tombol Lanjut |
| `disconnected` | Pesan `error` dan tombol Lanjut untuk menyambung lagi |
| `finishing` | Kamera sudah mati. Jika `error` terisi, izinkan simpan ulang. |
| `completed` | `session.passed` dan `session.xp_earned`, lalu form refleksi |
| `failed` | Peringatan ke-4. Boleh memulai sesi baru di hari yang sama. |

Saat tombol Selesai ditekan:

```tsx
const progress = await sesi.checkProgress(); // sesi otomatis dijeda
if (progress && !progress.passed) {
  // Tampilkan pilihan: sesi.resume(), atau akhiri tanpa XP dan streak
}
const hasil = await sesi.finish(halamanTerakhir); // null jika gagal, lihat sesi.error
```

Saat halaman sesi dibuka, cek sesi yang belum diakhiri. Hanya boleh ada satu sesi terbuka.

```tsx
const open = await getOpenSession();
if (open) {
  // Tawarkan sesi.reopen(open), atau cancelSession(open.id)
}
```

Setelah sesi, simpan refleksinya. Streak baru bertambah setelah refleksi minimal 10 kata tersimpan.

```tsx
await saveReflection({ userBookId: hasil.user_book_id, sessionId: hasil.id, content });
```

## Menjalankan di laptop

1. Salin `frontend/.env.example` menjadi `.env.local`, lalu isi.
2. Isi `backend/api/.env`, lalu jalankan API kamera dari `backend` (lihat `backend/api/README.md`).
3. Dari `frontend`: `npm install`, lalu `npm run dev`. Buka http://localhost:3000/tes.

Buka lewat `localhost`, bukan alamat IP, karena browser hanya mengizinkan kamera di `localhost` atau HTTPS.
