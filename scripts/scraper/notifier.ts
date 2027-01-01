import { Firestore, Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from './firebaseAdmin';
import { GameId } from './types';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const PRIORITY_WINDOW_MS = 3 * DAY_MS;

const GAME_LABELS: Record<GameId, string> = {
  genshin: 'Genshin Impact',
  hsr: 'Honkai: Star Rail',
  endfield: 'Arknights: Endfield',
  silver_palace: 'Silver Palace',
};

interface UrgentEvent {
  id: string;
  gameId: GameId;
  title: string;
  category: string;
  endTime: number;
  personalNote?: string;
}

function formatWib(ms: number): string {
  return `${new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms))} WIB`;
}

function formatRemaining(endMs: number, nowMs: number): string {
  const diff = Math.max(0, endMs - nowMs);
  const totalMinutes = Math.floor(diff / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}h ${hours}j`;
  return `${hours}j ${minutes}m`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toMs(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export async function fetchUrgentEvents(
  db: Firestore,
  nowMs = Date.now()
): Promise<UrgentEvent[]> {
  const snapshot = await db
    .collection('events')
    .where('endTime', '>', Timestamp.fromMillis(nowMs))
    .where('endTime', '<=', Timestamp.fromMillis(nowMs + PRIORITY_WINDOW_MS))
    .orderBy('endTime', 'asc')
    .get();

  const urgent: UrgentEvent[] = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    if (data.completed === true || data.isHidden === true || data.category === 'banner') return;
    const gameId = data.gameId as GameId;
    if (!GAME_LABELS[gameId]) return;

    urgent.push({
      id: docSnap.id,
      gameId,
      title: String(data.title ?? 'Tanpa Judul'),
      category: String(data.category ?? 'event'),
      endTime: toMs(data.endTime),
      personalNote:
        typeof data.personalNote === 'string' && data.personalNote.trim()
          ? data.personalNote.trim()
          : undefined,
    });
  });

  return urgent;
}

async function sendDiscordNotification(
  webhookUrl: string,
  urgent: UrgentEvent[],
  nowMs: number,
  appUrl?: string
): Promise<void> {
  const critical = urgent.filter((e) => e.endTime - nowMs < DAY_MS);
  const warning = urgent.filter((e) => e.endTime - nowMs >= DAY_MS);

  const formatLine = (ev: UrgentEvent) => {
    const notePart = ev.personalNote ? ` — _${ev.personalNote.slice(0, 80)}_` : '';
    return `• **[${GAME_LABELS[ev.gameId]}]** ${ev.title} — sisa **${formatRemaining(ev.endTime, nowMs)}** (${formatWib(ev.endTime)})${notePart}`;
  };

  const fields: Array<{ name: string; value: string }> = [];
  if (critical.length > 0) {
    fields.push({
      name: `🚨 Kritis (< 24 Jam) — ${critical.length} event`,
      value: critical.slice(0, 10).map(formatLine).join('\n').slice(0, 1020),
    });
  }
  if (warning.length > 0) {
    fields.push({
      name: `⚠️ Mepet (1 – 3 Hari) — ${warning.length} event`,
      value: warning.slice(0, 10).map(formatLine).join('\n').slice(0, 1020),
    });
  }

  const embed: Record<string, unknown> = {
    title: `⏰ Pengingat Event Game (${urgent.length} belum selesai)`,
    color: critical.length > 0 ? 0xf43f5e : 0xf59e0b,
    fields,
    footer: { text: `Game Event Tracker • ${formatWib(nowMs)}` },
  };
  if (appUrl) {
    embed.url = appUrl;
  }

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'Game Event Tracker',
      embeds: [embed],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Discord webhook HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
}

async function sendTelegramNotification(
  botToken: string,
  chatId: string,
  urgent: UrgentEvent[],
  nowMs: number,
  appUrl?: string
): Promise<void> {
  const critical = urgent.filter((e) => e.endTime - nowMs < DAY_MS);
  const warning = urgent.filter((e) => e.endTime - nowMs >= DAY_MS);

  const lines: string[] = [
    `<b>⏰ Pengingat Event Game (${urgent.length} belum selesai)</b>`,
    `<i>${escapeHtml(formatWib(nowMs))}</i>`,
    '',
  ];

  const pushGroup = (heading: string, items: UrgentEvent[]) => {
    if (items.length === 0) return;
    lines.push(`<b>${heading}</b>`);
    for (const ev of items.slice(0, 12)) {
      const rem = formatRemaining(ev.endTime, nowMs);
      const note = ev.personalNote
        ? `\n   📝 <i>${escapeHtml(ev.personalNote.slice(0, 90))}</i>`
        : '';
      lines.push(
        `• <b>[${escapeHtml(GAME_LABELS[ev.gameId])}]</b> ${escapeHtml(ev.title)}\n   ⏳ Sisa <b>${escapeHtml(rem)}</b> (${escapeHtml(formatWib(ev.endTime))})${note}`
      );
    }
    lines.push('');
  };

  pushGroup(`🚨 Kritis (< 24 Jam)`, critical);
  pushGroup(`⚠️ Mepet (1 – 3 Hari)`, warning);

  if (appUrl) {
    lines.push(`<a href="${escapeHtml(appUrl)}">🔗 Buka Dashboard Event</a>`);
  }

  const text = lines.join('\n').trim().slice(0, 4000);
  const res = await fetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    }
  );

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Telegram API HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
}

export async function runUrgentEventNotifications(
  db: Firestore,
  options: { dryRun?: boolean } = {}
): Promise<void> {
  const discordWebhook = process.env.DISCORD_WEBHOOK_URL?.trim();
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const telegramChatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const appUrl = process.env.APP_URL?.trim();

  const hasDiscord = Boolean(discordWebhook);
  const hasTelegram = Boolean(telegramToken && telegramChatId);

  if (!hasDiscord && !hasTelegram && !options.dryRun) {
    console.log(
      '[Notifier] Dilewati: DISCORD_WEBHOOK_URL atau TELEGRAM_BOT_TOKEN+TELEGRAM_CHAT_ID belum disetel.'
    );
    return;
  }

  const nowMs = Date.now();
  const urgent = await fetchUrgentEvents(db, nowMs);

  if (urgent.length === 0) {
    console.log(
      '[Notifier] Tidak ada event belum selesai dalam < 3 hari. Tidak ada notifikasi dikirim.'
    );
    return;
  }

  console.log(
    `[Notifier] Ditemukan ${urgent.length} event mepet (< 3 hari) yang belum selesai.`
  );

  if (options.dryRun) {
    urgent.forEach((ev) => {
      console.log(
        `   • [${GAME_LABELS[ev.gameId]}] ${ev.title} — sisa ${formatRemaining(ev.endTime, nowMs)} (${formatWib(ev.endTime)})`
      );
    });
    return;
  }

  const tasks: Array<Promise<void>> = [];
  if (hasDiscord && discordWebhook) {
    tasks.push(
      sendDiscordNotification(discordWebhook, urgent, nowMs, appUrl).then(() => {
        console.log('   ✅ Notifikasi Discord terkirim.');
      })
    );
  }
  if (hasTelegram && telegramToken && telegramChatId) {
    tasks.push(
      sendTelegramNotification(
        telegramToken,
        telegramChatId,
        urgent,
        nowMs,
        appUrl
      ).then(() => {
        console.log('   ✅ Notifikasi Telegram terkirim.');
      })
    );
  }

  const settled = await Promise.allSettled(tasks);
  settled.forEach((res) => {
    if (res.status === 'rejected') {
      console.warn(
        `   ⚠️ Gagal mengirim notifikasi: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`
      );
    }
  });
}

export interface ScraperFailureItem {
  gameId: GameId;
  reason: string;
}

/**
 * Mengirim peringatan otomatis ke Discord / Telegram jika salah satu scraper error
 * atau mengembalikan 0 event agar cepat terdeteksi jika struktur wiki berubah.
 */
export async function sendScraperErrorNotifications(
  failures: ScraperFailureItem[],
  nowMs = Date.now()
): Promise<void> {
  if (failures.length === 0) return;

  const discordWebhook = process.env.DISCORD_WEBHOOK_URL?.trim();
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const telegramChatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!discordWebhook && !(telegramToken && telegramChatId)) {
    return;
  }

  const tasks: Array<Promise<void>> = [];

  if (discordWebhook) {
    const description = failures
      .map((f) => `• **${GAME_LABELS[f.gameId]}**: ${f.reason.slice(0, 220)}`)
      .join('\n');

    tasks.push(
      fetch(discordWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Game Event Scraper Monitor',
          embeds: [
            {
              title: `⚠️ Auto-Scraper Alert (${failures.length} sumber bermasalah)`,
              description,
              color: 0xf43f5e,
              footer: {
                text: `Data lama di Firestore aman (tidak dihapus) • ${formatWib(nowMs)}`,
              },
              timestamp: new Date(nowMs).toISOString(),
            },
          ],
        }),
      }).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Discord Alert HTTP ${res.status}`);
        }
        console.log('   ⚠️ Alert error scraper dikirim ke Discord.');
      })
    );
  }

  if (telegramToken && telegramChatId) {
    const lines = [
      `<b>⚠️ Auto-Scraper Alert (${failures.length} sumber bermasalah)</b>`,
      `<i>${escapeHtml(formatWib(nowMs))}</i>`,
      '',
      ...failures.map(
        (f) =>
          `• <b>${escapeHtml(GAME_LABELS[f.gameId])}</b>: ${escapeHtml(f.reason.slice(0, 220))}`
      ),
      '',
      '<i>Data lama di Firestore tetap aman (tidak dihapus).</i>',
    ];

    tasks.push(
      fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: telegramChatId,
          text: lines.join('\n').slice(0, 4000),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      }).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Telegram Alert HTTP ${res.status}`);
        }
        console.log('   ⚠️ Alert error scraper dikirim ke Telegram.');
      })
    );
  }

  const settled = await Promise.allSettled(tasks);
  settled.forEach((res) => {
    if (res.status === 'rejected') {
      console.warn(
        `   ⚠️ Gagal mengirim alert error scraper: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`
      );
    }
  });
}

/**
 * Mengirim notifikasi ke Discord / Telegram setiap kali auto-scraper
 * menemukan kode redeem baru yang belum ada di Firestore.
 */
export async function sendNewRedeemCodeNotifications(
  newCodes: import('./types').ScrapedRedeemCode[],
  nowMs = Date.now()
): Promise<void> {
  if (newCodes.length === 0) return;

  const discordWebhook = process.env.DISCORD_WEBHOOK_URL?.trim();
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const telegramChatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const appUrl = process.env.APP_URL?.trim();

  if (!discordWebhook && !(telegramToken && telegramChatId)) {
    return;
  }

  const tasks: Array<Promise<void>> = [];

  if (discordWebhook) {
    const lines = newCodes.slice(0, 12).map((item) => {
      const exp = item.expiresAt ? ` • exp ${formatWib(item.expiresAt)}` : '';
      const link = item.sourceUrl ? ` — [Klaim](${item.sourceUrl})` : '';
      return `• **[${GAME_LABELS[item.gameId]}]** \`${item.code}\`${link}\n  ${item.rewards.slice(0, 120)}${exp}`;
    });
    if (newCodes.length > 12) {
      lines.push(`… dan ${newCodes.length - 12} kode baru lainnya.`);
    }

    tasks.push(
      fetch(discordWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Game Event Redeem Notifier',
          embeds: [
            {
              title: `🎁 ${newCodes.length} Kode Redeem Baru Terdeteksi!`,
              description: lines.join('\n\n').slice(0, 3900),
              url: appUrl || undefined,
              color: 0x10b981,
              footer: {
                text: `Auto-Scraper Redeem Codes • ${formatWib(nowMs)}`,
              },
              timestamp: new Date(nowMs).toISOString(),
            },
          ],
        }),
      }).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Discord Redeem Alert HTTP ${res.status}`);
        }
        console.log('   🎁 Notifikasi kode redeem baru dikirim ke Discord.');
      })
    );
  }

  if (telegramToken && telegramChatId) {
    const lines = [
      `<b>🎁 ${newCodes.length} Kode Redeem Baru Terdeteksi!</b>`,
      `<i>${escapeHtml(formatWib(nowMs))}</i>`,
      '',
      ...newCodes.slice(0, 12).map((item) => {
        const exp = item.expiresAt ? ` (exp ${escapeHtml(formatWib(item.expiresAt))})` : '';
        const link = item.sourceUrl
          ? ` — <a href="${escapeHtml(item.sourceUrl)}">Klaim</a>`
          : '';
        return `• <b>${escapeHtml(GAME_LABELS[item.gameId])}</b>: <code>${escapeHtml(item.code)}</code>${link}\n  ${escapeHtml(item.rewards.slice(0, 120))}${exp}`;
      }),
    ];
    if (appUrl) {
      lines.push('', `<a href="${escapeHtml(appUrl)}">Buka Game Event Calendar</a>`);
    }

    tasks.push(
      fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: telegramChatId,
          text: lines.join('\n').slice(0, 4000),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      }).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Telegram Redeem Alert HTTP ${res.status}`);
        }
        console.log('   🎁 Notifikasi kode redeem baru dikirim ke Telegram.');
      })
    );
  }

  const settled = await Promise.allSettled(tasks);
  settled.forEach((res) => {
    if (res.status === 'rejected') {
      console.warn(
        `   ⚠️ Gagal mengirim notif kode redeem: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`
      );
    }
  });
}

// Jalankan langsung bila dipanggil via `npm run notify` / `tsx scripts/scraper/notifier.ts`
const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/scraper/notifier.ts');

if (isDirectRun) {
  const dryRun = process.argv.includes('--dry-run');
  const db = getAdminFirestore();
  runUrgentEventNotifications(db, { dryRun }).catch((err) => {
    console.error('[Notifier] Fatal error:', err);
    process.exit(1);
  });
}
