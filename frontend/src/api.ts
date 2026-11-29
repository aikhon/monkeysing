// Thin client for the FastAPI backend (backend/app/main.py).
const BASE = (import.meta.env.VITE_API as string | undefined) ?? "";

export interface TrackMeta {
  id: string;
  albumId: string | null;
  title: string;
  artists: string[];
  album: string | null;
  durationMs: number | null;
  cover: string | null;
  lyrics: boolean;
  syncedLyrics: boolean;
  explicit: boolean;
}

export interface Health {
  ok: boolean;
  yandex: boolean;
  plus: boolean | null;
}

export interface Lyrics {
  source: "yandex" | "lrclib";
  synced: boolean;
  lrc: string;
}

async function req(path: string, init?: RequestInit): Promise<Response> {
  const r = await fetch(BASE + path, init);
  if (!r.ok) {
    let detail = `${r.status} ${r.statusText}`;
    try {
      detail = (await r.json()).detail ?? detail;
    } catch {
      /* not json */
    }
    throw new Error(detail);
  }
  return r;
}

export const api = {
  health: (): Promise<Health> => req("/api/health").then((r) => r.json()),
  search: (q: string, signal?: AbortSignal): Promise<{ total: number; tracks: TrackMeta[] }> =>
    req(`/api/search?q=${encodeURIComponent(q)}`, { signal }).then((r) => r.json()),
  lyrics: (id: string): Promise<Lyrics> => req(`/api/track/${id}/lrc`).then((r) => r.json()),
  audio: async (id: string) => {
    const r = await req(`/api/track/${id}/audio`);
    return { data: await r.arrayBuffer(), preview: r.headers.get("X-Preview") === "1" };
  },
};
