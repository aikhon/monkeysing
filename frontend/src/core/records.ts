/**
 * Personal records, one per track, mode (easy/strict) and preview vs full track.
 * Kept in localStorage only: per browser, never sent anywhere.
 */

export interface RunStats {
  wpm: number;
  acc: number;
  keyAcc: number;
  rhythm: number;
}

export interface Best extends RunStats {
  score: number;
  /** ms since epoch */
  date: number;
}

export interface Outcome {
  score: number;
  /** the record after this run */
  best: Best | null;
  /** the record before this run */
  previous: Best | null;
  isNew: boolean;
}

type Store = Pick<Storage, "getItem" | "setItem">;

const KEY = "monkeysing:records:v1";

/**
 * One number to compare runs of the same track: speed times song accuracy,
 * with rhythm worth up to half of it (0% rhythm halves the score).
 */
export function score(r: Pick<RunStats, "wpm" | "acc" | "rhythm">): number {
  return Math.round(r.wpm * (r.acc / 100) * (0.5 + r.rhythm / 200));
}

export function recordId(track: string, easy: boolean, preview: boolean): string {
  return `${track}|${easy ? "easy" : "strict"}${preview ? "|preview" : ""}`;
}

const memory = new Map<string, string>();
const fallback: Store = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v) };

/** localStorage when usable (it throws in some private modes), else an in-memory stand-in */
function defaultStore(): Store {
  try {
    const s = globalThis.localStorage;
    if (s) return s;
  } catch {
    /* blocked */
  }
  return fallback;
}

function readAll(store: Store): Record<string, Best> {
  try {
    const v: unknown = JSON.parse(store.getItem(KEY) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, Best>) : {};
  } catch {
    return {};
  }
}

export function getBest(id: string, store: Store = defaultStore()): Best | null {
  return readAll(store)[id] ?? null;
}

/** compares a finished run with the record and saves it if it is better */
export function submit(id: string, run: RunStats, store: Store = defaultStore(), now = Date.now()): Outcome {
  const all = readAll(store);
  const previous = all[id] ?? null;
  const s = score(run);
  const isNew = s > 0 && (!previous || s > previous.score);
  if (!isNew) return { score: s, best: previous, previous, isNew };
  const best: Best = { score: s, wpm: run.wpm, acc: run.acc, keyAcc: run.keyAcc, rhythm: run.rhythm, date: now };
  all[id] = best;
  try {
    store.setItem(KEY, JSON.stringify(all));
  } catch {
    /* quota or blocked: the record just won't survive a reload */
  }
  return { score: s, best, previous, isNew };
}
