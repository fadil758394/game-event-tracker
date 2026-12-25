# Game Event Calendar & Priority Tracker

Aplikasi web responsif (Desktop & Mobile) untuk memantau jadwal event, banner gacha, endgame reset, dan maintenance dari 4 game sekaligus — lengkap dengan **Priority Panel** berbasis countdown real-time **WIB (UTC+7)**, tampilan **Timeline Gantt & Daftar**, **sinkronisasi real-time Cloud Firestore**, serta **Auto-Scraper terjadwal via GitHub Actions**.

---

## Fitur Utama

- **Panel Prioritas (`< 3 Hari`)** — Menampilkan event yang belum selesai dan akan segera berakhir dengan countdown real-time dalam zona waktu **WIB (`Asia/Jakarta`, UTC+7)**.
- **Timeline Gantt & Mode Daftar** — Visualisasi jadwal event secara horizontal lengkap dengan garis penanda **"Hari Ini"**, gambar banner mini pada kartu/timeline (melalui proxy `/api/banner`), serta mode daftar yang nyaman di mobile.
- **Filter & Tracking Progress** — Filter berdasarkan game, toggle tampilkan/sembunyikan event yang sudah selesai, tandai selesai, serta tambah/edit/hapus event manual.
- **Real-Time Sync + Mode Demo Lokal** — Terhubung langsung ke **Firebase Cloud Firestore** (`onSnapshot`) agar status centang dan event tersinkron otomatis antara PC & HP. Jika variabel Firebase belum dikonfigurasi, aplikasi otomatis berjalan dalam **Mode Demo Lokal** (`localStorage` + dummy data).
- **Auto-Scraper Terjadwal (Anti-Overwrite)** — Script Node.js mandiri di [`scripts/scraper/`](scripts/scraper/) berjalan otomatis setiap 12 jam lewat GitHub Actions. Setiap sumber berjalan independen (`Promise.allSettled`), tidak pernah menghapus data lama jika situs gagal diakses, dan tidak menimpa status `completed`, `isHidden`, atau event `manual`.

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
- **Auto-Scraper:** Node.js 22, `tsx`, `cheerio`, GitHub Actions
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
npm run scrape      # Jalankan auto-scraper & upsert ke Firestore
```

---

## Auto-Scraper & GitHub Actions

Workflow [`.github/workflows/scrape-events.yml`](.github/workflows/scrape-events.yml) berjalan otomatis setiap 12 jam (`00:00 UTC` / **07:00 WIB** dan `12:00 UTC` / **19:00 WIB**), serta dapat dipicu manual lewat tab **Actions → Run workflow**.

### Setup Credential Scraper

1. Buat Service Account Key (JSON) dari Firebase Console (`Project Settings → Service accounts → Generate new private key`).
2. Untuk menjalankan di lokal, isi `FIREBASE_SERVICE_ACCOUNT_JSON` di `.env.local` (JSON 1 baris atau versi base64).
3. Untuk GitHub Actions, tambahkan repository secret di **Settings → Secrets and variables → Actions** dengan nama:
   - `FIREBASE_SERVICE_ACCOUNT_JSON`

### Uji Scraper Tanpa Mengubah Database

```bash
npm run scrape:dry
```

---

## Konvensi Waktu & Skema Firestore

- **Zona Waktu:** Semua timestamp disimpan dalam **UTC** (`Timestamp` di Firestore, epoch ms di frontend) dan dikonversi ke **WIB (`Asia/Jakarta`, UTC+7)** di seluruh UI (jam header, timeline, countdown, dan form input). Jadwal server game yang bersumber dari waktu **Asia (UTC+8)** otomatis dinormalisasi ke UTC saat scraping.
- **Collection `events`:** Menyimpan jadwal event (`gameId`, `title`, `category`, `startTime`, `endTime`, `description`, `sourceUrl`, `imageUrl`, `source`, `completed`, `completedAt`, `isHidden`, `lastScrapedAt`, `createdAt`, `updatedAt`). ID dokumen hasil scraper bersifat deterministik (`{gameId}_{slug}`) agar upsert idempotent.
- **Collection `scraper_status`:** Menyimpan log status eksekusi terakhir per `gameId` (`status`, `lastRunAt`, `lastSuccessAt`, `eventsSynced`, `errorMessage`).
- **Security Rules:** Didefinisikan di [`firestore.rules`](firestore.rules) bersama konfigurasi [`firebase.json`](firebase.json) dan [`firestore.indexes.json`](firestore.indexes.json).

---

## Struktur Proyek

```text
├── .github/workflows/
│   └── scrape-events.yml        # Jadwal GitHub Actions auto-scraper (tiap 12 jam)
├── scripts/scraper/
│   ├── index.ts                 # Entry point runner & safe upsert (Promise.allSettled)
│   ├── firebaseAdmin.ts         # Koneksi Firebase Admin SDK & logika anti-overwrite
│   ├── types.ts                 # Tipe data scraper
│   └── sources/                 # Parser masing-masing game (genshin, hsr, endfield, silverPalace)
├── src/
│   ├── app/
│   │   ├── api/banner/route.ts  # Proxy gambar banner event
│   │   ├── globals.css          # Tailwind v4 & dark scrollbar
│   │   ├── layout.tsx           # Root layout dark mode
│   │   └── page.tsx             # Dashboard utama
│   ├── components/
│   │   ├── Header.tsx           # Jam WIB, status sync, reset dummy, tombol tambah event
│   │   ├── FilterBar.tsx        # Filter 4 game & toggle event selesai
│   │   ├── PriorityPanel.tsx    # Daftar prioritas < 3 hari + countdown WIB
│   │   ├── TimelineGantt.tsx    # Timeline Gantt horizontal + mode Daftar
│   │   ├── EventBannerImage.tsx # Komponen gambar banner event
│   │   ├── EventDetailModal.tsx # Detail event, centang selesai, edit & hapus
│   │   └── EventFormModal.tsx   # Form tambah/edit event manual (input WIB)
│   ├── hooks/
│   │   └── useEvents.ts         # Listener Firestore real-time + fallback localStorage
│   ├── lib/
│   │   ├── firebase.ts          # Inisialisasi Firebase Client SDK
│   │   ├── games.ts             # Konfigurasi warna & metadata 4 game
│   │   ├── time.ts              # Utilitas konversi WIB (UTC+7) & countdown
│   │   └── dummyData.ts         # Data dummy untuk Mode Demo Lokal
│   └── types/
│       └── event.ts             # Tipe TypeScript GameEvent & ScraperStatus
├── firestore.rules              # Firestore Security Rules
└── .env.example                 # Template environment variables
```

---

## Deploy ke Vercel

1. Hubungkan repository ini ke **Vercel**.
2. Tambahkan seluruh variabel `NEXT_PUBLIC_FIREBASE_*` dari [`.env.example`](.env.example) di **Project Settings → Environment Variables**.
3. Deploy — Next.js App Router akan otomatis ter-build tanpa konfigurasi tambahan.
