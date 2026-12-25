export const USER_SYNC_CREDS_STORAGE_KEY = 'game-event-tracker-user-sync-creds-v1';

export interface UserSyncCredentials {
  hoyolabCookie?: string;
  genshinUid?: string;
  hsrUid?: string;
  skportAccountToken?: string;
  skportGameRole?: string;
}

export function sanitizeUserSyncCredentials(raw: unknown): UserSyncCredentials {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const clean = (val: unknown, maxLen: number): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    return trimmed.slice(0, maxLen);
  };

  return {
    hoyolabCookie: clean(obj.hoyolabCookie, 4000),
    genshinUid: clean(obj.genshinUid, 32),
    hsrUid: clean(obj.hsrUid, 32),
    skportAccountToken: clean(obj.skportAccountToken, 2000),
    skportGameRole: clean(obj.skportGameRole, 64),
  };
}

export function hasAnyUserSyncCredentials(creds: UserSyncCredentials | null | undefined): boolean {
  if (!creds) return false;
  return Boolean(creds.hoyolabCookie?.trim() || creds.skportAccountToken?.trim());
}

export function readUserSyncCredentials(): UserSyncCredentials {
  try {
    const raw = window.localStorage.getItem(USER_SYNC_CREDS_STORAGE_KEY);
    if (!raw) return {};
    return sanitizeUserSyncCredentials(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function writeUserSyncCredentials(creds: UserSyncCredentials): void {
  try {
    const cleaned = sanitizeUserSyncCredentials(creds);
    if (!hasAnyUserSyncCredentials(cleaned)) {
      window.localStorage.removeItem(USER_SYNC_CREDS_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(USER_SYNC_CREDS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
}
