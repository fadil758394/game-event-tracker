# Game Event Calendar & Priority Tracker

Aplikasi web responsif (Desktop, Mobile, & **PWA Android**) untuk memantau jadwal event, banner gacha, endgame reset, dan maintenance dari 4 game sekaligus — lengkap dengan **Priority Panel** berbasis countdown real-time **WIB (UTC+7)**, **Daily & Weekly Reset Checklist**, tampilan **Timeline Gantt (Zoom & Range) & Daftar**, **sinkronisasi real-time Cloud Firestore**, **ekspor Google Calendar / `.ics`**, serta **Auto-Scraper & Notifikasi Telegram/Discord via GitHub Actions**.

---

## Fitur Utama

- **Panel Prioritas (`< 3 Hari`)** — Menampilkan event yang belum selesai dan akan segera berakhir dengan countdown real-time dalam zona waktu **WIB (`Asia/Jakarta`, UTC+7)**.
- **Daily & Weekly Reset Checklist** — Countdown real-time menuju reset harian (**03:00 WIB**) & mingguan (**Senin 03:00 WIB**) server Asia beserta checklist cepat per game yang otomatis ter-reset begitu waktu reset lewat.
- **Timeline Gantt & Mode Daftar** — Visualisasi jadwal horizontal lengkap dengan pilihan rentang (`7H / 14H / 21H / 30H`), kontrol zoom (`Padat / Normal / Lebar`), tombol cepat **"Hari Ini"**, gambar banner mini (melalui proxy `/api/banner`), serta mode daftar yang nyaman di HP.
- **Filter Lengkap, Pencarian & Status Scraper** — Filter berdasarkan game & kategori (`Event`, `Banner / Gacha`, `Endgame Reset`, `Maintenance`, `Lainnya`), pencarian judul/catatan, indikator **Status Auto-Scraper** real-time di header, serta pemulihan event tersembunyi (*soft-deleted*).
- **Catatan Pribadi & Ekspor Kalender** — Tambah catatan pribadi di tiap event (aman dari overwrite auto-scraper) dan ekspor jadwal 1 klik ke **Google Calendar** atau file **`.ics`** (lengkap dengan pengingat H-1).
- **PWA (Install di HP Android)** — Dilengkapi Web App Manifest, Service Worker ringan, adaptive icons, dan tombol **Install App** di header agar bisa dipasang ke layar utama seperti aplikasi native.
- **Real-Time Sync + Mode Demo Lokal** — Terhubung langsung ke **Firebase Cloud Firestore** (`onSnapshot`) agar status centang, catatan, dan checklist tersinkron otomatis antara PC & HP. Jika variabel Firebase belum dikonfigurasi, aplikasi otomatis berjalan dalam **Mode Demo Lokal** (`localStorage` + dummy data).
- **Auto-Scraper & Notifikasi Otomatis** — Script Node.js mandiri di [`scripts/scraper/`](scripts/scraper/) berjalan otomatis setiap 12 jam lewat GitHub Actions dengan mekanisme anti-overwrite, plus notifikasi opsional ke **Discord Webhook** atau **Telegram Bot** untuk event mepet (`< 3 hari`) yang belum selesai.

---

## Game yang Didukung & Sumber Data

| Game | ID | Warna Aksen | Sumber Auto-Scraper |
| --- | --- | --- | --- |
| **Genshin Impact** | `genshin` | Biru (`sky-500`) | Fandom MediaWiki API (`genshin-impact.fandom.com`) |
| **Honkai: Star Rail** | `hsr` | Ungu (`purple-500`) | Fandom MediaWiki API (`honkai-star-rail.fandom.com`) |
| **Arknights: Endfield** | `endfield` | Amber (`amber-400`) | Arkpedia Calendar (`arkpedia.net/endfield/calendar`) |
| **Silver Palace** | `silver_palace` | Merah & Silver (`rose-500` + `slate-300`) | Silver Palace Tracker (`silverpalacetracker.com/en/calendar`) |

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) & React 19 + TypeScript
- **Styling & Icons:** Tailwind CSS v4 (Dark Mode default) + `lucide-react`
- **Database & Sync:** Firebase Cloud Firestore (`firebase` Client SDK & `firebase-admin`)
- **PWA:** Next.js Web App Manifest (`src/app/manifest.ts`) + Service Worker (`public/sw.js`)
- **Auto-Scraper & Notifier:** Node.js 22, `tsx`, `cheerio`, GitHub Actions, Discord Webhook & Telegram Bot API
- **Deployment:** Vercel (frontend) & Firebase (Firestore + Security Rules)

---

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

Isi variabel Firebase Client SDK jika ingin terhubung ke Firestore:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

> **Mode Demo Lokal:** Jika variabel `NEXT_PUBLIC_FIREBASE_*` dibiarkan kosong, aplikasi tetap dapat dijalankan dan otomatis menggunakan data dummy yang disimpan di `localStorage`.

### 3. Jalankan Dev Server

```bash
npm run dev
```

Buka `http://localhost:3000` di browser.

### Perintah Pengembangan Lainnya

```bash
npm run lint        # Cek ESLint
npm run build       # Verifikasi TypeScript & production build Next.js
npm run start       # Jalankan production server
npm run scrape:dry  # Uji auto-scraper tanpa menulis ke Firestore
npm run scrape      # Jalankan auto-scraper, upsert ke Firestore, & kirim notifikasi
npm run notify:dry  # Pratinjau daftar event mepet (< 3 hari) tanpa mengirim pesan
npm run notify      # Kirim notifikasi event mepet ke Discord / Telegram
```

---

## Auto-Scraper, Notifikasi & GitHub Actions

Workflow [`.github/workflows/scrape-events.yml`](.github/workflows/scrape-events.yml) berjalan otomatis setiap 12 jam (`00:00 UTC` / **07:00 WIB** dan `12:00 UTC` / **19:00 WIB**), serta dapat dipicu manual lewat tab **Actions → Run workflow**.

### Setup Credential Scraper & Notifikasi

1. Buat Service Account Key (JSON) dari Firebase Console (`Project Settings → Service accounts → Generate new private key`).
2. Di GitHub repository, buka **Settings → Secrets and variables → Actions**:
   - **Secrets (Wajib untuk sync):**
     - `FIREBASE_SERVICE_ACCOUNT_JSON` — JSON service account (1 baris atau base64).
   - **Secrets (Opsional untuk pengingat otomatis `< 3 hari`):**
     - `DISCORD_WEBHOOK_URL` — URL Discord Webhook channel target.
     - `TELEGRAM_BOT_TOKEN` — Token bot dari `@BotFather`.
     - `TELEGRAM_CHAT_ID` — Chat ID penerima (bisa cek lewat `@userinfobot`).
   - **Variables (Opsional):**
     - `APP_URL` — URL Vercel dashboard kamu agar muncul link klik langsung di pesan notifikasi.

---

## Konvensi Waktu & Skema Firestore

- **Zona Waktu:** Semua timestamp disimpan dalam **UTC** (`Timestamp` di Firestore, epoch ms di frontend) dan dikonversi ke **WIB (`Asia/Jakarta`, UTC+7)** di seluruh UI. Jadwal server game yang bersumber dari waktu **Asia (UTC+8)** otomatis dinormalisasi ke UTC saat scraping.
- **Collection `events`:** Menyimpan jadwal event beserta `personalNote` (opsional, tidak pernah ditimpa auto-scraper), `completed`, `completedAt`, dan `isHidden`. ID dokumen hasil scraper bersifat deterministik (`{gameId}_{slug}`).
- **Collection `scraper_status`:** Menyimpan log status eksekusi terakhir per `gameId` (`status`, `lastRunAt`, `lastSuccessAt`, `eventsSynced`, `errorMessage`) yang ditampilkan langsung di modal status scraper pada UI.
- **Collection `daily_checklist`:** Menyimpan timestamp centang terakhir (`checkedAt`) untuk 8 tugas harian & mingguan (`{gameId}_daily` & `{gameId}_weekly`) agar tersinkron antar perangkat.
- **Security Rules:** Didefinisikan di [`firestore.rules`](firestore.rules) bersama konfigurasi [`firebase.json`](firebase.json) dan [`firestore.indexes.json`](firestore.indexes.json).

---

## Install sebagai Aplikasi Android (PWA)

1. Buka URL Vercel aplikasi ini menggunakan **Google Chrome** di HP Android.
2. Tekan tombol **Install App** di header (atau menu titik tiga Chrome `⋮` → **Install app / Tambahkan ke Layar Utama**).
3. Aplikasi akan terpasang dengan icon sendiri dan terbuka fullscreen tanpa address bar.

---

## Sinkronisasi Status Daily & Stamina Akun (Opsional, Read-Only)

Aplikasi dapat menarik status **Original Resin / Daily Commissions** (Genshin), **Trailblaze Power / Daily Training** (HSR), dan **Sanity / Daily Missions** (Arknights: Endfield) secara otomatis dari server tanpa menyimpan token di browser atau Firestore. Silver Palace tetap menggunakan checklist manual karena Elementa Games belum menyediakan API status akun publik.

1. **HoYoLAB (`HOYOLAB_COOKIE`) — untuk Genshin Impact & Honkai: Star Rail:**
   - Buka aplikasi **HoYoLAB** → **Battle Chronicle** → aktifkan **Real-Time Notes** untuk Genshin & HSR.
   - Login ke `https://www.hoyolab.com` di browser PC, tekan `F12` → tab **Application** → **Cookies** → `https://www.hoyolab.com`.
   - Salin nilai `ltuid_v2`, `ltoken_v2`, dan `ltmid_v2`, lalu gabungkan sebagai `HOYOLAB_COOKIE`:
     ```text
     ltuid_v2=...; ltoken_v2=...; ltmid_v2=...
     ```
2. **SKPORT (`SKPORT_ACCOUNT_TOKEN`) — untuk Arknights: Endfield:**
   - Login ke `https://game.skport.com` di browser PC, tekan `F12` → tab **Application** → **Cookies** → salin nilai `ACCOUNT_TOKEN`.
3. Tambahkan variabel tersebut di **Vercel → Project Settings → Environment Variables** (atau `.env.local` untuk lokal), lalu redeploy. Endpoint `/api/daily-sync` otomatis dikunci khusus untuk akun owner Google dan memiliki cache cooldown 5 menit agar aman dari CAPTCHA.

---

## Deploy ke Vercel

1. Hubungkan repository ini ke **Vercel**.
2. Tambahkan seluruh variabel `NEXT_PUBLIC_FIREBASE_*` (dan opsional `HOYOLAB_COOKIE` / `SKPORT_ACCOUNT_TOKEN`) dari [`.env.example`](.env.example) di **Project Settings → Environment Variables**.
3. Deploy — Next.js App Router akan otomatis ter-build tanpa konfigurasi tambahan.

