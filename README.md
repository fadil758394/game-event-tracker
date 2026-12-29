# Game Event Calendar & Priority Tracker

Aplikasi web responsif (Desktop, Mobile, & **PWA Android**) untuk memantau jadwal event, banner gacha, endgame reset, kode redeem, dan feed sosial resmi dari 4 game sekaligus — lengkap dengan **Priority Panel** real-time **WIB (UTC+7)**, **Gacha Planner & Pull History**, **Enka Showcase & Meta Guides**, **Social Feeds Hub (Masonry 2 Kolom)**, **sinkronisasi real-time Cloud Firestore**, serta **Auto-Scraper, HoYoLAB Auto Daily Check-In, Auto-Redeem & Notifikasi Discord/Telegram via GitHub Actions**.

## Fitur Utama

- **Panel Prioritas (`< 3 Hari`), Today Focus & Reset Checklist** — Countdown real-time zona waktu **WIB (`Asia/Jakarta`, UTC+7)**, pengingat reset harian (**03:00 WIB**) & mingguan (**Senin 03:00 WIB**), serta sinkronisasi stamina/daily langsung dari akun HoYoLAB & SKPORT.
- **Timeline Gantt, Kalender Bulanan & Mode Daftar** — Visualisasi jadwal horizontal (`7H / 14H / 21H / 30H`), kontrol zoom (`Padat / Normal / Lebar`), banner event melalui proxy `/api/banner`, kalender bulanan, dan mode daftar ramah mobile.
- **Social & Official Feeds Hub (Masonry 2 Kolom & Foto Full Uncropped)** — Dilengkapi 6 tab dalam urutan **Berita Resmi → X JP → IG → Video YouTube → Facebook ID → Post Disematkan**:
  - **X JP** via Monid Litescrape (`/x/user-posts`) untuk `@Genshin_7`, `@houkaistarrail`, `@AKEndfieldJP`, dan `@SilverPalace_JA` — mendukung **retweet/repost** akun resmi lengkap dengan badge repost, disinkronkan tiap 4 jam ke Firestore `social_feeds/x`.
  - **Instagram** via Monid gratis (`$0.00`, `sft /free/instagram/posts` dengan async polling HTTP 202) untuk `@genshinimpact`, `@honkaistarrail`, `@akendfieldofficial`, dan `@silverpalace_official`, disinkronkan tiap 4 jam ke Firestore `social_feeds/instagram`.
  - **Facebook ID** via Monid Litescrape (`/facebook/page-posts`), disinkronkan tiap 24 jam ke Firestore `social_feeds/facebook`.
  - **Video YouTube** via RSS resmi / Monid gratis, serta **Berita Resmi** dengan tata letak 2-kolom masonry rapat tanpa ruang kosong berlebih.
- **HoYoLAB Auto Daily Check-In & Auto-Redeem di Background** — Berjalan otomatis lewat GitHub Actions tanpa perlu membuka browser:
  - **Auto Daily Check-In** Genshin Impact & Honkai: Star Rail setiap hari pukul **08:15 WIB** (plus slot cadangan **11:17 WIB** & jaring pengaman idempotent di workflow scraper).
  - **Auto-Redeem Kode** setiap 2 jam untuk kode aktif Genshin & HSR yang belum diklaim (`claimed == false`) di Firestore `redeem_codes`, otomatis menandai `claimed: true` setelah klaim/expired, lalu mengirim laporan hasil ke **Discord** / **Telegram**.
- **Gacha Planner, Simulator & Pull History** — Proyeksi tabungan pull & multi-banner roadmap, simulator gacha Monte Carlo, analisis pity & luck rating, serta import riwayat pull dari **Paimon.moe (`.json` / `.xlsx`)**, **Star Rail Station (`.json`)**, **CSV**, dan **URL HSR Warp**.
- **Endgame Tracker, Enka Showcase, Meta Guides & Prefarm** — Pantau siklus Spiral Abyss, Imaginarium Theater, MoC, Pure Fiction, & Apocalyptic Shadow; cek build karakter & skor Crit Value lewat Enka.Network; panduan meta/tier list; serta jadwal domain & material prefarm harian WIB.
- **PWA Android, Catatan Pribadi & Ekspor Kalender** — Install langsung ke layar utama Android, tambah catatan pribadi (aman dari overwrite scraper), ekspor 1 klik ke **Google Calendar** atau **`.ics`**, plus **Mode Demo Lokal** (`localStorage`) jika variabel Firebase belum diisi.

## Game yang Didukung & Sumber Data

| Game | ID | Akun X JP Resmi | Akun Instagram Resmi | Sumber Auto-Scraper Event |
| --- | --- | --- | --- | --- |
| **Genshin Impact** | `genshin` | `@Genshin_7` | `@genshinimpact` | Fandom MediaWiki API (`genshin-impact.fandom.com`) |
| **Honkai: Star Rail** | `hsr` | `@houkaistarrail` | `@honkaistarrail` | Fandom MediaWiki API (`honkai-star-rail.fandom.com`) |
| **Arknights: Endfield** | `endfield` | `@AKEndfieldJP` | `@akendfieldofficial` | Arkpedia Calendar (`arkpedia.net/endfield/calendar`) |
| **Silver Palace** | `silver_palace` | `@SilverPalace_JA` | `@silverpalace_official` | Silver Palace Tracker (`silverpalacetracker.com/en/calendar`) |

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling & Icons:** Tailwind CSS v4 (Dark Mode default) + `lucide-react`
- **Database & Sync:** Firebase Cloud Firestore (`firebase` Client SDK & `firebase-admin`)
- **Social Feeds API:** Monid (`litescrape` `/x/user-posts` & `/facebook/page-posts`, `sft` `/free/instagram/posts` gratis) + YouTube Atom RSS
- **Import & Parsing:** `xlsx`, `cheerio`
- **PWA:** Next.js Web App Manifest (`src/app/manifest.ts`) + Service Worker (`public/sw.js`)
- **Automation & Testing:** Node.js 22, `tsx`, Node Test Runner (`tests/*.test.ts`), GitHub Actions, Discord Webhook & Telegram Bot API
- **Deployment:** Vercel (frontend) & Firebase (Firestore + Security Rules)

## Menjalankan Secara Lokal

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/fadil758394/game-event-tracker.git
cd game-event-tracker
npm install
```

### 2. Konfigurasi Environment (Opsional untuk Mode Demo)

Salin template [`.env.example`](.env.example) menjadi `.env.local`:

```bash
cp .env.example .env.local
```

Isi variabel Firebase Client SDK untuk sinkronisasi Firestore, serta API key opsional:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...

# Opsional: Social Feeds via Monid (X JP, IG gratis, Facebook ID, YouTube)
MONID_API_KEY=...

# Opsional: Sinkronisasi akun, Auto Daily Check-In, & Auto-Redeem
HOYOLAB_COOKIE=ltuid_v2=...; ltoken_v2=...; ltmid_v2=...
SKPORT_ACCOUNT_TOKEN=...
```

> **Mode Demo Lokal:** Jika variabel `NEXT_PUBLIC_FIREBASE_*` dibiarkan kosong, aplikasi tetap berjalan normal dengan data dummy yang disimpan di `localStorage`.

### 3. Perintah Pengembangan

```bash
npm run dev         # Jalankan dev server di http://localhost:3000
npm run lint        # Cek ESLint
npm test            # Jalankan seluruh unit test (tsx --test tests/*.test.ts)
npm run build       # Verifikasi TypeScript & production build Next.js
npm run start       # Jalankan production server
npm run scrape:dry  # Uji auto-scraper tanpa menulis ke Firestore
npm run scrape      # Jalankan auto-scraper, auto-redeem, sync social feeds & notifikasi
npm run notify:dry  # Pratinjau notifikasi event mepet (< 3 hari) tanpa mengirim pesan
npm run notify      # Kirim notifikasi event mepet ke Discord / Telegram
npm run checkin:dry # Uji HoYoLAB daily check-in tanpa klaim sungguhan
npm run checkin     # Jalankan HoYoLAB daily check-in & kirim laporan ke Discord/Telegram
```

## GitHub Actions, Auto-Scraper & Otomasi HoYoLAB

Terdapat dua workflow otomatis di `.github/workflows/` (keduanya juga bisa dijalankan manual dari tab **Actions → Run workflow**):

1. **[`scrape-events.yml`](.github/workflows/scrape-events.yml) — Sync Game Events (Auto-Scraper)**
   - Jadwal: setiap **2 jam di menit `:15`** (`15 */2 * * *`).
   - Tugas: scraping event 4 game, scraping kode redeem baru, **auto-redeem kode Genshin & HSR** yang belum diklaim (`scripts/scraper/autoRedeem.ts`), sinkronisasi feed **X JP / IG / Facebook ID / YouTube** ke Firestore, notifikasi event mepet (`< 3 hari`), serta jaring pengaman idempotent `npm run checkin -- --after-wib-hour=8`.
2. **[`hoyo-checkin.yml`](.github/workflows/hoyo-checkin.yml) — HoYoLAB Auto Daily Check-In**
   - Jadwal: setiap hari pukul **08:15 WIB** (`15 1 * * *`) dan slot cadangan **11:17 WIB** (`17 4 * * *`).
   - Tugas: klaim hadiah Daily Check-In HoYoLAB untuk Genshin Impact & Honkai: Star Rail, lalu mengirim laporan ke Discord/Telegram.

### Daftar GitHub Actions Secrets & Variables

Buka **Settings → Secrets and variables → Actions** di repository GitHub:

| Nama | Jenis | Fungsi |
| --- | --- | --- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Secret (Wajib) | JSON Firebase Admin Service Account (1 baris atau base64) untuk sync Firestore |
| `MONID_API_KEY` | Secret (Direkomendasikan) | API key Monid untuk feed X JP, Instagram gratis, Facebook ID, dan YouTube |
| `HOYOLAB_COOKIE` | Secret (Opsional) | Cookie HoYoLAB (`ltuid_v2=...; ltoken_v2=...; ltmid_v2=...`) untuk Auto Daily Check-In & Auto-Redeem |
| `DISCORD_WEBHOOK_URL` | Secret (Opsional) | URL Discord Webhook untuk laporan check-in, auto-redeem, kode baru, & event mepet |
| `HOYOLAB_GENSHIN_UID` | Secret (Opsional) | Override UID Genshin jika akun memiliki lebih dari satu server |
| `HOYOLAB_HSR_UID` | Secret (Opsional) | Override UID HSR jika akun memiliki lebih dari satu server |
| `TELEGRAM_BOT_TOKEN` | Secret (Opsional) | Token bot dari `@BotFather` untuk notifikasi Telegram |
| `TELEGRAM_CHAT_ID` | Secret (Opsional) | Chat ID penerima notifikasi Telegram |
| `APP_URL` | Variable (Opsional) | URL Vercel dashboard agar muncul tautan langsung di pesan notifikasi |

## Konvensi Waktu & Skema Firestore

- **Zona Waktu:** Semua timestamp disimpan dalam **UTC** (`Timestamp` di Firestore, epoch ms di frontend) dan dikonversi ke **WIB (`Asia/Jakarta`, UTC+7)** di seluruh UI.
- **Collection `events`:** Menyimpan jadwal event, `personalNote` (tidak pernah ditimpa scraper), `completed`, `completedAt`, dan `isHidden`. ID hasil scraper bersifat deterministik (`{gameId}_{slug}`).
- **Collection `redeem_codes`:** Menyimpan kode redeem aktif beserta `gameId`, `code`, `rewards`, `expiresAt`, `claimed`, dan `claimedAt` (diperbarui otomatis oleh auto-redeem).
- **Collection `social_feeds`:** Menyimpan cache feed resmi per platform (`x`, `instagram`, `facebook`, `youtube`) agar halaman memuat instan dari Firestore.
- **Collection `scraper_status`:** Log eksekusi terakhir per `gameId` (`status`, `lastRunAt`, `lastSuccessAt`, `eventsSynced`, `errorMessage`).
- **Collection `daily_checklist`:** Status centang harian & mingguan (`{gameId}_daily`, `{gameId}_weekly`) yang tersinkron antar perangkat.
- **Security Rules:** Didefinisikan di [`firestore.rules`](firestore.rules) bersama [`firebase.json`](firebase.json) dan [`firestore.indexes.json`](firestore.indexes.json).

## Sinkronisasi Akun HoYoLAB & SKPORT

1. **HoYoLAB (`HOYOLAB_COOKIE`) — Genshin Impact & Honkai: Star Rail:**
   - Aktifkan **Real-Time Notes** di aplikasi **HoYoLAB → Battle Chronicle**.
   - Login ke `https://www.hoyolab.com` di browser PC, buka DevTools (`F12`) → **Application → Cookies → `https://www.hoyolab.com`**.
   - Salin `ltuid_v2`, `ltoken_v2`, dan `ltmid_v2` dalam format `ltuid_v2=...; ltoken_v2=...; ltmid_v2=...`.
2. **SKPORT (`SKPORT_ACCOUNT_TOKEN`) — Arknights: Endfield:**
   - Login ke `https://game.skport.com`, buka DevTools (`F12`) → **Application → Cookies**, lalu salin nilai `ACCOUNT_TOKEN`.
3. Pasang variabel di **Vercel → Project Settings → Environment Variables** (untuk tampilan web) dan di **GitHub Secrets** (untuk auto check-in & auto-redeem).

## Install sebagai Aplikasi Android (PWA) & Deploy Vercel

- **PWA Android:** Buka URL Vercel di **Google Chrome** Android → tekan tombol **Install App** di header (atau menu `⋮` → **Install app / Tambahkan ke Layar Utama**).
- **Deploy Vercel:** Hubungkan repository ke **Vercel**, isi variabel dari [`.env.example`](.env.example) di **Project Settings → Environment Variables**, lalu deploy.
