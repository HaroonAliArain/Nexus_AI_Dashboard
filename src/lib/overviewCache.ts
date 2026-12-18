export type OverviewCounts = {
  chat: number;
  vision: number;
  speech: number;
  tools: number;
};

const TTL_MS = 45_000; // short stale-while-revalidate window

type CacheEntry = {
  counts: OverviewCounts;
  fetchedAt: number;
};

const memory = new Map<string, CacheEntry>();

function storageKey(uid: string) {
  return `nexus.overview.counts.v1.${uid}`;
}

export function readOverviewCache(uid: string): { counts: OverviewCounts; ageMs: number } | null {
  const mem = memory.get(uid);
  if (mem) {
    return { counts: mem.counts, ageMs: Date.now() - mem.fetchedAt };
  }

  try {
    const raw = sessionStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!parsed?.counts || typeof parsed.fetchedAt !== 'number') return null;
    memory.set(uid, parsed);
    return { counts: parsed.counts, ageMs: Date.now() - parsed.fetchedAt };
  } catch {
    return null;
  }
}

export function writeOverviewCache(uid: string, counts: OverviewCounts) {
  const entry: CacheEntry = { counts, fetchedAt: Date.now() };
  memory.set(uid, entry);
  try {
    sessionStorage.setItem(storageKey(uid), JSON.stringify(entry));
  } catch {
    // ignore quota / private mode
  }
}

export function isOverviewCacheFresh(ageMs: number) {
  return ageMs < TTL_MS;
}

export function clearOverviewCache(uid?: string) {
  if (uid) {
    memory.delete(uid);
    try {
      sessionStorage.removeItem(storageKey(uid));
    } catch {
      // ignore
    }
    return;
  }
  memory.clear();
}
