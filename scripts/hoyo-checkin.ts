import {
  HoYoCheckInResult,
  claimAllHoYoDailyCheckIn,
} from '../src/lib/sync/hoyoAutomation';
import { claimEndfieldDailyCheckIn } from '../src/lib/sync/skport';

function getWibHourNow(): number {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    hour12: false,
  }).format(new Date());
  const parsed = Number(hourStr);
  return Number.isFinite(parsed) ? parsed % 24 : 0;
}

function parseAfterWibHourArg(argv: string[]): number | null {
  const arg = argv.find((a) => a.startsWith('--after-wib-hour='));
  if (!arg) return null;
  const val = Number(arg.split('=')[1]);
  return Number.isFinite(val) && val >= 0 && val <= 23 ? val : null;
}

function formatWibNow(): string {
  return `${new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date())} WIB`;
}

function statusIcon(status: HoYoCheckInResult['status']): string {
  switch (status) {
    case 'claimed':
      return '✅';
    case 'already_claimed':
      return '☑️';
    case 'captcha':
      return '🧩';
    case 'auth_error':
      return '🔑';
    case 'unconfigured':
      return '⚙️';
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

async function notifyResults(results: HoYoCheckInResult[]): Promise<void> {
  const discordWebhook = process.env.DISCORD_WEBHOOK_URL?.trim();
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const telegramChatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const appUrl = process.env.APP_URL?.trim();

  if (!discordWebhook && !(telegramToken && telegramChatId)) return;

  const hasFailure = results.some(
    (r) => r.status === 'error' || r.status === 'auth_error' || r.status === 'captcha'
  );
  const hasHoYoAuthError = results.some(
    (r) => r.status === 'auth_error' && (r.gameId === 'genshin' || r.gameId === 'hsr')
  );
  const hasSkportAuthError = results.some(
    (r) => r.status === 'auth_error' && r.gameId === 'endfield'
  );
  const hasAuthError = hasHoYoAuthError || hasSkportAuthError;
  const expiredSecrets: string[] = [];
  if (hasHoYoAuthError) expiredSecrets.push('`HOYOLAB_COOKIE`');
  if (hasSkportAuthError) expiredSecrets.push('`SKPORT_ACCOUNT_TOKEN`');
  const authHint =
    expiredSecrets.length > 0
      ? `Perbarui secret ${expiredSecrets.join(' & ')} di GitHub Settings → Secrets and variables → Actions.`
      : '';
  const nowStr = formatWibNow();
  const tasks: Array<Promise<void>> = [];

  if (discordWebhook) {
    const lines = results.map(
      (r) => `${statusIcon(r.status)} **${r.gameLabel}** — ${r.message}`
    );
    if (authHint) {
      lines.push('', `🔧 ${authHint}`);
    }
    tasks.push(
      fetch(discordWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Auto Daily Check-In',
          embeds: [
            {
              title: hasFailure
                ? '⚠️ Laporan Auto Daily Check-In'
                : '🎁 Auto Daily Check-In Selesai',
              description: lines.join('\n'),
              url: appUrl || undefined,
              color: hasAuthError ? 0xef4444 : hasFailure ? 0xf59e0b : 0x10b981,
              footer: { text: `GitHub Actions Cron • ${nowStr}` },
            },
          ],
        }),
      }).then((res) => {
        if (!res.ok) throw new Error(`Discord HTTP ${res.status}`);
        console.log('   📣 Laporan Check-In dikirim ke Discord.');
      })
    );
  }

  if (telegramToken && telegramChatId) {
    const lines = [
      `<b>${hasFailure ? '⚠️ Laporan Auto Daily Check-In' : '🎁 Auto Daily Check-In Selesai'}</b>`,
      `<i>${escapeHtml(nowStr)}</i>`,
      '',
      ...results.map(
        (r) =>
          `${statusIcon(r.status)} <b>${escapeHtml(r.gameLabel)}</b>: ${escapeHtml(r.message)}`
      ),
    ];
    if (authHint) {
      lines.push('', `🔧 ${escapeHtml(authHint)}`);
    }
    if (appUrl) {
      lines.push('', `<a href="${escapeHtml(appUrl)}">Buka Game Event Calendar</a>`);
    }

    tasks.push(
      fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: telegramChatId,
          text: lines.join('\n'),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      }).then((res) => {
        if (!res.ok) throw new Error(`Telegram HTTP ${res.status}`);
        console.log('   📣 Laporan Check-In dikirim ke Telegram.');
      })
    );
  }

  const settled = await Promise.allSettled(tasks);
  for (const s of settled) {
    if (s.status === 'rejected') {
      console.warn('   ⚠️ Gagal mengirim notifikasi Check-In:', s.reason);
    }
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const afterWibHour = parseAfterWibHourArg(process.argv);
  const isManualDispatch = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  const cookie = process.env.HOYOLAB_COOKIE?.trim();
  const skportToken = process.env.SKPORT_ACCOUNT_TOKEN?.trim();
  const skportGameRole = process.env.SKPORT_GAME_ROLE?.trim();

  if (!cookie && !skportToken) {
    console.log(
      '⚙️ HOYOLAB_COOKIE & SKPORT_ACCOUNT_TOKEN belum diset di environment. Melewati Auto Check-In.'
    );
    return;
  }

  if (afterWibHour !== null && !isManualDispatch) {
    const currentWibHour = getWibHourNow();
    if (currentWibHour < afterWibHour) {
      console.log(
        `⏭️ Sekarang ${formatWibNow()} (sebelum ${String(afterWibHour).padStart(2, '0')}:00 WIB) — menunggu slot utama.`
      );
      return;
    }
  }

  if (dryRun) {
    const targets: string[] = [];
    if (cookie) targets.push('Genshin Impact', 'Honkai: Star Rail');
    if (skportToken) targets.push('Arknights: Endfield');
    console.log(
      `🧪 [DRY RUN] Kredensial terdeteksi. Siap menjalankan Check-In untuk: ${targets.join(', ')}.`
    );
    return;
  }

  console.log(`🚀 Menjalankan Auto Daily Check-In (${formatWibNow()})...`);
  const tasks: Array<Promise<HoYoCheckInResult[]>> = [];
  if (cookie) {
    tasks.push(claimAllHoYoDailyCheckIn({ cookie }));
  }
  if (skportToken) {
    tasks.push(
      claimEndfieldDailyCheckIn({
        accountToken: skportToken,
        gameRole: skportGameRole,
      }).then((r) => [r])
    );
  }

  const results = (await Promise.all(tasks)).flat();

  for (const r of results) {
    console.log(`   ${statusIcon(r.status)} [${r.gameLabel}] ${r.message}`);
  }

  const allAlreadyClaimed =
    results.length > 0 && results.every((r) => r.status === 'already_claimed');
  if (allAlreadyClaimed && !isManualDispatch) {
    console.log('   ℹ️ Semua game sudah di-check-in hari ini — lewati notifikasi duplikat.');
  } else {
    await notifyResults(results);
  }

  const authFailed =
    results.length > 0 && results.every((r) => r.status === 'auth_error');
  if (authFailed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[Daily Check-In] Fatal error:', err);
  process.exit(1);
});
