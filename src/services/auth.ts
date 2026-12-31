export const AUTH_ACCOUNTS_KEY = "hsri_ot_accounts_v1";

export const YAYASAN_PRESETS = ["Yayasan A", "Yayasan B", "Yayasan C", "Kontrak"] as const;

export interface AuthAccount {
  id: string;
  nama: string;
  yayasan: string;
  kontrak: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthStoreData {
  accounts: AuthAccount[];
  lastAccountId: string | null;
}

function makeAccountId(nama: string, yayasan: string): string {
  const slug = `${nama}_${yayasan}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `${slug || "user"}_${Date.now().toString(36)}`;
}

export function normalizeDisplayName(input: string): string {
  return input.trim().replace(/\s+/g, " ").toUpperCase();
}

export function normalizeYayasan(input: string): string {
  return input.trim().replace(/\s+/g, " ").toUpperCase();
}

export function loadAuthStore(fallbackProfile?: {
  nama: string;
  sub: string;
}): AuthStoreData {
  try {
    const raw = localStorage.getItem(AUTH_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
      if (Array.isArray(parsed.accounts)) {
        return {
          accounts: parsed.accounts,
          lastAccountId:
            typeof parsed.lastAccountId === "string"
              ? parsed.lastAccountId
              : parsed.accounts[0]?.id ?? null,
        };
      }
    }
  } catch {
    // Abaikan data korup lalu seed ulang dari profil aktif
  }

  const now = new Date().toISOString();
  const initialAccounts: AuthAccount[] = [];
  if (fallbackProfile?.nama?.trim()) {
    initialAccounts.push({
      id: "seed_default_user",
      nama: normalizeDisplayName(fallbackProfile.nama),
      yayasan: normalizeYayasan(fallbackProfile.sub || "CONTOH"),
      kontrak: "",
      createdAt: now,
      lastLoginAt: now,
    });
  }

  const seeded: AuthStoreData = {
    accounts: initialAccounts,
    lastAccountId: initialAccounts[0]?.id ?? null,
  };
  saveAuthStore(seeded);
  return seeded;
}

export function saveAuthStore(data: AuthStoreData): void {
  try {
    localStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(data));
  } catch {
    // Abaikan bila penyimpanan browser penuh / dibatasi
  }
}

export function hasRegisteredAccount(): boolean {
  return loadAuthStore().accounts.length > 0;
}

export function getActiveAuthAccount(accountId?: string | null): AuthAccount | null {
  const store = loadAuthStore();
  if (accountId) {
    const found = store.accounts.find((a) => a.id === accountId);
    if (found) return found;
  }
  if (store.lastAccountId) {
    const last = store.accounts.find((a) => a.id === store.lastAccountId);
    if (last) return last;
  }
  return store.accounts[0] ?? null;
}

export function registerAuthAccount(params: {
  nama: string;
  yayasan: string;
  kontrak?: string;
}): AuthAccount {
  const nama = normalizeDisplayName(params.nama);
  const yayasan = normalizeYayasan(params.yayasan);
  const kontrak = (params.kontrak ?? "").trim();
  const now = new Date().toISOString();

  const store = loadAuthStore();
  const existing = store.accounts.find(
    (a) => a.nama === nama && a.yayasan === yayasan
  );

  let account: AuthAccount;
  if (existing) {
    account = {
      ...existing,
      kontrak,
      lastLoginAt: now,
    };
    store.accounts = store.accounts.map((a) => (a.id === existing.id ? account : a));
  } else {
    account = {
      id: makeAccountId(nama, yayasan),
      nama,
      yayasan,
      kontrak,
      createdAt: now,
      lastLoginAt: now,
    };
    store.accounts = [account, ...store.accounts];
  }

  store.lastAccountId = account.id;
  saveAuthStore(store);
  return account;
}

export function touchAccountLogin(accountId: string): AuthAccount | null {
  const store = loadAuthStore();
  const target = store.accounts.find((a) => a.id === accountId);
  if (!target) return null;

  const updated: AuthAccount = {
    ...target,
    lastLoginAt: new Date().toISOString(),
  };
  store.accounts = store.accounts.map((a) => (a.id === accountId ? updated : a));
  store.lastAccountId = updated.id;
  saveAuthStore(store);
  return updated;
}

export function syncAccountFromProfile(
  accountId: string | null,
  nama: string,
  sub: string
): AuthAccount | null {
  const store = loadAuthStore();
  const targetId = accountId ?? store.lastAccountId;
  if (!targetId) return null;
  const idx = store.accounts.findIndex((a) => a.id === targetId);
  if (idx < 0) return null;
  const nextNama = normalizeDisplayName(nama);
  const nextYayasan = normalizeYayasan(sub);
  if (!nextNama) return store.accounts[idx];

  const updated: AuthAccount = {
    ...store.accounts[idx],
    nama: nextNama,
    yayasan: nextYayasan || store.accounts[idx].yayasan,
  };
  store.accounts[idx] = updated;
  saveAuthStore(store);
  return updated;
}

export function removeAuthAccount(accountId: string): AuthStoreData {
  const store = loadAuthStore();
  store.accounts = store.accounts.filter((a) => a.id !== accountId);
  if (store.lastAccountId === accountId) {
    store.lastAccountId = store.accounts[0]?.id ?? null;
  }
  saveAuthStore(store);
  return store;
}
