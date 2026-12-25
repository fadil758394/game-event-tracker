# GEMINI.md — Game Event Calendar & Priority Tracker

Panduan konteks proyek, arsitektur, konvensi kode, dan skema database untuk aplikasi **Game Event Calendar & Priority Tracker**.

---

## 1. Ringkasan Proyek

Aplikasi web responsif (Desktop & Mobile) untuk memantau jadwal event dari 4 game:
1. **Genshin Impact** (`genshin`) — Warna aksen: Biru (`sky-500` / `blue-500`)
2. **Honkai: Star Rail** (`hsr`) — Warna aksen: Ungu (`purple-500`)
3. **Arknights: Endfield** (`endfield`) — Warna aksen: Kuning/Amber (`amber-400`)
4. **Silver Palace** (`silver_palace`) — Warna aksen: Merah & Silver (`rose-500` + `slate-300`)

### Tech Stack
- **Frontend:** Next.js (App Router, TypeScript) + Tailwind CSS v4 + `lucide-react` (Dark Mode default, target deploy: Vercel).
- **Database & Sync:** Firebase Cloud Firestore (`onSnapshot` real-time sync antar PC & HP). Tanpa login/auth (single-user personal app). Jika `.env.local` Firebase belum diisi, aplikasi otomatis berjalan dalam **Mode Demo Lokal** (`localStorage` + dummy data).
- **Auto-Scraper (Tahap 2):** Script Node.js mandiri di `scripts/scraper/` menggunakan `firebase-admin` dan `cheerio`, dijalankan otomatis tiap 12 jam lewat GitHub Actions (`.github/workflows/scrape-events.yml`).

---

## 2. Konvensi Waktu (WIB / UTC+7)

- **Penyimpanan:** Semua timestamp (`startTime`, `endTime`, `completedAt`, `createdAt`, `updatedAt`) disimpan dalam format **UTC** (Firestore `Timestamp` di database, UTC epoch milliseconds di frontend).
- **Tampilan & Input:** Seluruh tampilan jam, tanggal, countdown real-time, garis penanda **"Hari Ini"**, dan input `<input type="datetime-local">` di UI wajib dikonversi ke **WIB (`Asia/Jakarta`, UTC+7)** menggunakan helper di `src/lib/time.ts`.
- **Server Game:** Asumsi server game adalah **Asia (UTC+8)** saat parsing jadwal dari wiki/situs sumber di Tahap 2, lalu dikonversi ke UTC sebelum disimpan ke Firestore.

---

## 3. Skema Database (Cloud Firestore)

### Collection `events`
- **Document ID:**
  - Hasil scraper: deterministik `{gameId}_{slug}` (idempotent saat upsert).
  - Input manual: auto-generated ID.
- **Fields:**
  - `gameId`: `'genshin' | 'hsr' | 'endfield' | 'silver_palace'`
  - `title`: `string`
  - `category`: `'event' | 'banner' | 'endgame' | 'maintenance' | 'other'`
  - `startTime`: `Timestamp` (UTC)
  - `endTime`: `Timestamp` (UTC)
  - `description`: `string` (opsional)
  - `sourceUrl`: `string` (opsional)
  - `source`: `'scraper' | 'manual'`
  - `completed`: `boolean` (default `false`) — **tidak pernah ditimpa scraper**
  - `completedAt`: `Timestamp | null`
  - `isHidden`: `boolean` (default `false`) — soft-delete untuk event hasil scraper
  - `lastScrapedAt`: `Timestamp | null`
  - `createdAt`: `Timestamp`
  - `updatedAt`: `Timestamp`

### Collection `scraper_status` (Tahap 2)
- **Document ID:** `gameId` (`genshin`, `hsr`, `endfield`, `silver_palace`)
- **Fields:** `gameId`, `status` (`'success' | 'error'`), `lastRunAt`, `lastSuccessAt`, `eventsSynced`, `errorMessage`.

---

## 4. Aturan Penting & Proteksi Data

1. **Anti-Overwrite pada Auto-Scraper:**
   - Gunakan `Promise.allSettled` untuk menjalankan 4 scraper secara independen.
   - Jika salah satu situs gagal/error atau mengembalikan 0 event, **jangan hapus** data lama milik game tersebut di Firestore; cukup catat error di `scraper_status`.
   - Upsert dengan `{ merge: true }` hanya pada field metadata jadwal (`title`, `startTime`, `endTime`, `category`, `description`, `sourceUrl`, `lastScrapedAt`, `updatedAt`). Jangan pernah menimpa `completed`, `completedAt`, `isHidden`, atau dokumen dengan `source === 'manual'`.
2. **Next.js 16 & React 19 Compliance:**
   - Hindari memanggil `Date.now()` secara langsung saat initial render Client Component (dapat memicu prerender error pada Cache Components Next.js 16). Jalankan inisialisasi clock di client via `useEffect` (callback asinkron).
   - Hindari memanggil `setState` secara sinkron langsung di dalam body `useEffect` (aturan ESLint `react-hooks/set-state-in-effect`).

---

## 5. Struktur Folder Utama

```text
src/
├── app/
│   ├── layout.tsx               # Dark mode root layout, Plus Jakarta Sans & JetBrains Mono
│   ├── page.tsx                 # Dashboard utama (Header, Filter, Prioritas, Timeline, Modal)
│   └── globals.css              # Tailwind v4 + dark scrollbar
├── components/
│   ├── Header.tsx               # Jam WIB, status sync, Reset Dummy, tombol "+ Tambah Event"
│   ├── FilterBar.tsx            # Filter 4 game + toggle "Tampilkan yang selesai"
│   ├── PriorityPanel.tsx        # Event belum selesai < 3 hari + countdown real-time WIB
│   ├── TimelineGantt.tsx        # Gantt-style horizontal + garis "Hari Ini" + mode Daftar
│   ├── EventDetailModal.tsx     # Modal detail, centang selesai, edit, hapus
│   └── EventFormModal.tsx       # Form tambah/edit event manual (input WIB)
├── hooks/
│   └── useEvents.ts             # Real-time Firestore listener (onSnapshot) + fallback localStorage
├── lib/
│   ├── firebase.ts              # Inisialisasi Firebase Client SDK
│   ├── games.ts                 # Metadata & warna 4 game
│   ├── time.ts                  # Utilitas WIB (UTC+7) & countdown
│   └── dummyData.ts             # Data dummy untuk testing
└── types/
    └── event.ts                 # Tipe TypeScript Event & ScraperStatus
```

---

## 6. Sumber Data Auto-Scraper (Tahap 2)

- **Genshin Impact:** Fandom MediaWiki API (`https://genshin-impact.fandom.com/wiki/Genshin_Impact_Wiki`)
- **Honkai: Star Rail:** Fandom MediaWiki API (`https://honkai-star-rail.fandom.com/wiki/Honkai:_Star_Rail_Wiki`)
- **Arknights: Endfield:** JSON `#__NEXT_DATA__` dari Arkpedia Endfield (`https://www.arkpedia.net/endfield/calendar`, server Asia UTC)
- **Silver Palace:** Cek endpoint JSON/API atau fallback scraping (`https://silverpalacetracker.com/en/calendar`)

---

## 7. Perintah Pengembangan

```bash
npm run dev      # Jalankan dev server lokal
npm run lint     # Cek ESLint
npm run build    # Verifikasi TypeScript & production build Next.js
npm run start    # Jalankan production server
```

---

## 8. Alur Git & Deployment

- **Langsung Commit & Push Setelah Verifikasi Lulus:** Setelah menyelesaikan perubahan kode dan memastikan verifikasi lulus (`npm run lint`, `npm run build`, serta pengujian UI/audit rules bila relevan), langsung lakukan `git add` (hanya file terkait), `git commit` dengan pesan yang jelas, dan `git push` ke branch aktif (`origin main`) tanpa menunggu konfirmasi tambahan — kecuali pengguna secara eksplisit meminta untuk menahan commit/push atau ada verifikasi yang gagal.
- Jangan pernah meng-commit file rahasia (`.env.local`, service account JSON, token, dll.).

