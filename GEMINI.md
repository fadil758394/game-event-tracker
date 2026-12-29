# GEMINI.md — Game Event Calendar & Priority Tracker

Panduan konteks proyek, arsitektur, konvensi kode, dan skema database untuk aplikasi **Game Event Calendar & Priority Tracker**.

---

## 1. Ringkasan Proyek

Aplikasi web responsif (Desktop & Mobile + PWA) untuk memantau jadwal event dan aktivitas dari 4 game:
1. **Genshin Impact** (`genshin`) — Warna aksen: Biru (`sky-500` / `blue-500`)
2. **Honkai: Star Rail** (`hsr`) — Warna aksen: Ungu (`purple-500`)
3. **Arknights: Endfield** (`endfield`) — Warna aksen: Kuning/Amber (`amber-400`)
4. **Silver Palace** (`silver_palace`) — Warna aksen: Merah & Silver (`rose-500` + `slate-300`)

### Fitur Utama
- **Kalender & Prioritas Event:** Timeline Gantt, tampilan kalender bulanan, panel prioritas `< 3 hari`, checklist harian/mingguan + streak, tracker endgame, siklus patch & livestream.
- **Planner, Gacha & Build:** Redeem codes + auto-redeem (Genshin/HSR), Gacha Planner, Gacha Simulator, Pull History + import Excel/URL, Prefarm Tracker, Enka Showcase build cards, dan Meta Guides.
- **Berita & Social Feed Resmi:** YouTube RSS (fallback Monid gratis), X Official JP (Monid Litescrape), Instagram Official (Monid gratis), dan Facebook Official ID (Monid Litescrape), plus Pin X Posts.
- **Otomasi GitHub Actions:** Auto-scraper event & kode redeem, auto-redeem kode HoYoLAB, auto daily check-in HoYoLAB (dengan safety net di workflow scraper), notifikasi Discord/Telegram, dan CI lint/test/build.

### Tech Stack
- **Frontend:** Next.js 16 (App Router, TypeScript, React 19, `cacheComponents`) + Tailwind CSS v4 + `lucide-react` (Dark Mode default, target deploy: Vercel).
- **Database & Auth:** Firebase Cloud Firestore (`onSnapshot` real-time sync antar PC & HP) dengan **Firebase Auth Google Sign-In (single-owner)**. `patch_overrides` bersifat public read; koleksi lain owner-only (kecuali `scraper_status` read-only oleh owner). Tanpa `.env.local` Firebase atau saat belum login, aplikasi berjalan dalam **Mode Demo Lokal** (`localStorage` + dummy data).
- **Auto-Scraper & Automation:** Script Node.js mandiri di `scripts/scraper/` dan `scripts/hoyo-checkin.ts` menggunakan `firebase-admin`, `cheerio`, dan `tsx`, dijalankan lewat GitHub Actions (`.github/workflows/scrape-events.yml` & `.github/workflows/hoyo-checkin.yml`).

---

## 2. Konvensi Waktu (WIB / UTC+7)

- **Penyimpanan:** Semua timestamp (`startTime`, `endTime`, `completedAt`, `createdAt`, `updatedAt`) disimpan dalam format **UTC** (Firestore `Timestamp` di database, UTC epoch milliseconds di frontend).
- **Tampilan & Input:** Seluruh tampilan jam, tanggal, countdown real-time, garis penanda **"Hari Ini"**, dan input `<input type="datetime-local">` di UI wajib dikonversi ke **WIB (`Asia/Jakarta`, UTC+7)** menggunakan helper di `src/lib/time.ts`.
- **Server Game:** Asumsi server game adalah **Asia (UTC+8)** saat parsing jadwal dari wiki/situs sumber, lalu dikonversi ke UTC sebelum disimpan ke Firestore.

---

## 3. Koleksi Firestore Utama

Didefinisikan dan divalidasi secara ketat di `firestore.rules`:
- `events` — Jadwal event (`source`: `'scraper' | 'manual'`, soft-delete `isHidden`, `completed`, `personalNote`, `subtasks`).
- `daily_checklist` — Allowlist 8 task harian/mingguan 4 game.
- `scraper_status` — Status per game (ditulis Admin SDK, dibaca owner).
- `redeem_codes` — Kode redeem (auto & manual) beserta status `claimed`.
- `gacha_plans`, `pull_history`, `prefarm_plans`, `endgame_progress` — Data planner & tracking pribadi.
- `meta_guides` — Data tier list & rekomendasi tim per game.
- `pinned_x_posts` — Postingan X yang di-pin oleh owner.
- `patch_overrides` — Kalibrasi jadwal patch & livestream (public read, owner write).
- `user_preferences` — Preferensi UI (`default` doc: game hiatus, quick links, panel tersembunyi).
- `social_feeds` — Cache feed sosial (`youtube`, `x`, `instagram`, `facebook`) yang ditulis Admin SDK.

---

## 4. Aturan Penting & Proteksi Data

1. **Anti-Overwrite pada Auto-Scraper:**
   - Gunakan `Promise.allSettled` untuk menjalankan 4 scraper secara independen.
   - Jika salah satu situs gagal/error atau mengembalikan 0 event, **jangan hapus** data lama milik game tersebut di Firestore; cukup catat error di `scraper_status`.
   - Pada `social_feeds`, jika semua game gagal atau hasil kosong karena error, jangan timpa `items` lama maupun menaikkan `fetchedAt` agar run berikutnya otomatis mencoba ulang.
   - Upsert dengan `{ merge: true }` hanya pada field metadata jadwal. Jangan pernah menimpa `completed`, `completedAt`, `isHidden`, atau dokumen dengan `source === 'manual'`.
2. **Next.js 16 & React 19 Compliance:**
   - Hindari memanggil `Date.now()` secara langsung saat initial render Client Component (dapat memicu prerender error pada Cache Components Next.js 16). Jalankan inisialisasi clock di client via `useEffect` / `useLiveSecond`.
   - Hindari memanggil `setState` secara sinkron langsung di dalam body `useEffect` (aturan ESLint `react-hooks/set-state-in-effect`).
3. **Security Rules (`firestore.rules`):**
   - Setiap perubahan pada `firestore.rules` harus tetap mempertahankan validasi skema ketat dan diverifikasi sebelum deploy.

---

## 5. Struktur Folder Utama

```text
.github/workflows/
├── ci.yml                       # Lint, unit test, dan production build otomatis
├── hoyo-checkin.yml             # Cron harian HoYoLAB Auto Daily Check-In
└── scrape-events.yml            # Cron scraper event, kode redeem, social feeds & safety net check-in
scripts/
├── hoyo-checkin.ts              # CLI Auto Daily Check-In HoYoLAB + notifikasi Discord/Telegram
└── scraper/                     # Auto-scraper event, redeem code, social feeds, auto-redeem, notifier
src/
├── app/                         # Next.js App Router (page.tsx, layout.tsx, manifest.ts, api/*)
├── components/                  # Komponen UI dashboard, modal, planner, meta, feeds, showcase
├── hooks/                       # Custom hooks Firestore real-time + fallback localStorage
├── lib/                         # Utilitas Firebase, WIB time, sync HoYoLAB/SKPort, Monid, gacha, meta
└── types/                       # Tipe TypeScript utama
tests/                           # Unit tests (node:test via tsx)
```

---

## 6. Perintah Pengembangan

```bash
npm run dev          # Jalankan dev server lokal
npm run lint         # Cek ESLint
npm test             # Jalankan unit test (tsx --test tests/*.test.ts)
npm run build        # Verifikasi TypeScript & production build Next.js
npm run scrape:dry   # Uji scraper tanpa menulis ke Firestore
npm run checkin:dry  # Uji env check-in tanpa klaim API
```

---

## 7. Alur Git & Deployment

- **Langsung Commit & Push Setelah Verifikasi Lulus:** Setelah menyelesaikan perubahan kode dan memastikan verifikasi lulus (`npm run lint`, `npm test`, `npm run build`, serta pengujian UI/audit rules bila relevan), langsung lakukan `git add` (hanya file terkait), `git commit` dengan pesan yang jelas, dan `git push` ke branch aktif (`origin main`) tanpa menunggu konfirmasi tambahan — kecuali pengguna secara eksplisit meminta untuk menahan commit/push atau ada verifikasi yang gagal.
- Jangan pernah meng-commit file rahasia (`.env.local`, service account JSON, token, dll.).
