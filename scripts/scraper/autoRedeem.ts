import { Firestore, Timestamp } from 'firebase-admin/firestore';
import {
  HoYoRedeemItemInput,
  HoYoRedeemItemResult,
  redeemHoYoCodesBatch,
} from '../../src/lib/sync/hoyoAutomation';
import { GameId } from '../../src/types/event';

const MAX_CODES_PER_RUN = 6;

const GAME_LABELS: Record<GameId, string> = {
  genshin: 'Genshin Impact',
  hsr: 'Honkai: Star Rail',
  endfield: 'Arknights: Endfield',
  silver_palace: 'Silver Palace',
};

function formatWibNow(nowMs = Date.now()): string {
  return `${new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(nowMs))} WIB`;
}

function statusIcon(status: HoYoRedeemItemResult['status']): string {
  switch (status) {
    case 'claimed':
      return '✅';
    case 'already_claimed':
      return '☑️';
    case 'expired':
      return '⌛';
    case 'invalid':
      return '🚫';
    case 'cooldown':
      return '⏱️';
    case 'auth_error':
      return '🔑';
    default:
      return '❌';
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function notifyAutoRedeemResults(
  results: HoYoRedeemItemResult[],
  nowMs = Date.now()
): Promise<void> {
  if (results.length === 0) return;

  const discordWebhook = process.env.DISCORD_WEBHOOK_URL?.trim();
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const telegramChatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const appUrl = process.env.APP_URL?.trim();

  if (!discordWebhook && !(telegramToken && telegramChatId)) return;

  const claimedCount = results.filter((r) => r.status === 'claimed').length;
  const hasAuthOrError = results.some(
    (r) => r.status === 'auth_error' || r.status === 'error'
  );
  const title =
    claimedCount > 0
      ? `🎟️ Auto-Redeem HoYoLAB: ${claimedCount} Kode Berhasil Diklaim!`
      : hasAuthOrError
        ? '⚠️ Laporan Auto-Redeem HoYoLAB (Perlu Cek)'
        : '☑️ Laporan Auto-Redeem HoYoLAB';

  const nowStr = formatWibNow(nowMs);
  const tasks: Array<Promise<void>> = [];

  if (discordWebhook) {
    const lines = results.map(
      (r) =>
        `${statusIcon(r.status)} **[${GAME_LABELS[r.gameId]}]** \`${r.code}\` — ${r.message}`
    );
    tasks.push(
      fetch(discordWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'HoYoLAB Auto-Redeem',
          embeds: [
            {
              title,
              description: lines.join('\n').slice(0, 3900),
              url: appUrl || undefined,
              color: claimedCount > 0 ? 0x10b981 : hasAuthOrError ? 0xf59e0b : 0x38bdf8,
              footer: { text: `GitHub Actions Auto-Redeem • ${nowStr}` },
              timestamp: new Date(nowMs).toISOString(),
            },
          ],
        }),
      }).then((res) => {
        if (!res.ok) throw new Error(`Discord Auto-Redeem HTTP ${res.status}`);
        console.log('   📣 Laporan Auto-Redeem dikirim ke Discord.');
      })
    );
  }

  if (telegramToken && telegramChatId) {
    const lines = [
      `<b>${escapeHtml(title)}</b>`,
      `<i>${escapeHtml(nowStr)}</i>`,
      '',
      ...results.map(
        (r) =>
          `${statusIcon(r.status)} <b>${escapeHtml(GAME_LABELS[r.gameId])}</b> <code>${escapeHtml(r.code)}</code>: ${escapeHtml(r.message)}`
      ),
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
      }).then((res) => {
        if (!res.ok) throw new Error(`Telegram Auto-Redeem HTTP ${res.status}`);
        console.log('   📣 Laporan Auto-Redeem dikirim ke Telegram.');
      })
    );
  }

  const settled = await Promise.allSettled(tasks);
  for (const s of settled) {
    if (s.status === 'rejected') {
      console.warn('   ⚠️ Gagal mengirim notif Auto-Redeem:', s.reason);
    }
  }
}

/**
 * Mengklaim otomatis kode redeem Genshin Impact & Honkai: Star Rail
 * yang masih `claimed: false` dan belum kedaluwarsa di Firestore `redeem_codes`.
 */
export async function autoRedeemUnclaimedHoYoCodes(
  db: Firestore | null,
  options?: { dryRun?: boolean }
): Promise<void> {
  const cookie = process.env.HOYOLAB_COOKIE?.trim();
  if (!cookie) {
    console.log('ℹ️  [Auto-Redeem] HOYOLAB_COOKIE belum diset — lewati auto-redeem.');
    return;
  }

  if (!db) {
    console.log('ℹ️  [Auto-Redeem] Firestore Admin tidak aktif — lewati auto-redeem.');
    return;
  }

  const nowMs = Date.now();
  const snap = await db.collection('redeem_codes').where('claimed', '==', false).get();

  const pending: HoYoRedeemItemInput[] = [];
  snap.forEach((docSnap) => {
    const data = docSnap.data();
    const gameId = data.gameId as GameId | undefined;
    const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
    if (!code || (gameId !== 'genshin' && gameId !== 'hsr')) return;

    const expiresAt = data.expiresAt as Timestamp | null | undefined;
    if (expiresAt && typeof expiresAt.toMillis === 'function' && expiresAt.toMillis() <= nowMs) {
      return;
    }

    pending.push({
      id: docSnap.id,
      gameId,
      code,
    });
  });

  if (pending.length === 0) {
    console.log('ℹ️  [Auto-Redeem] Tidak ada kode Genshin/HSR aktif yang belum diklaim.');
    return;
  }

  const batchItems = pending.slice(0, MAX_CODES_PER_RUN);
  if (options?.dryRun) {
    console.log(
      `🧪 [Auto-Redeem][DRY RUN] ${batchItems.length} kode siap diklaim: ${batchItems.map((i) => `${i.gameId}:${i.code}`).join(', ')}`
    );
    return;
  }

  console.log(
    `🎟️ [Auto-Redeem] Mencoba klaim otomatis ${batchItems.length} kode Genshin/HSR...`
  );

  const results = await redeemHoYoCodesBatch(batchItems, {
    cookie,
    genshinUid: process.env.HOYOLAB_GENSHIN_UID?.trim() || undefined,
    hsrUid: process.env.HOYOLAB_HSR_UID?.trim() || undefined,
  });

  const nowTs = Timestamp.now();
  const writeBatch = db.batch();
  let updatedDocs = 0;

  for (const r of results) {
    console.log(`   ${statusIcon(r.status)} [${r.gameId}] ${r.code} — ${r.message}`);
    if (r.markAsClaimed && r.id) {
      const ref = db.collection('redeem_codes').doc(r.id);
      writeBatch.set(
        ref,
        {
          claimed: true,
          claimedAt: nowTs,
          updatedAt: nowTs,
        },
        { merge: true }
      );
      updatedDocs += 1;
    }
  }

  if (updatedDocs > 0) {
    await writeBatch.commit();
    console.log(`   ↳ ${updatedDocs} kode ditandai claimed di Firestore.`);
  }

  await notifyAutoRedeemResults(results);
}
