export interface Line {
  /** start time, seconds */
  t: number;
  /** empty string = instrumental break */
  text: string;
}

const TIME_TAG = /\[(\d+):(\d+(?:[.:]\d+)?)\]/g;

/**
 * Parses LRC: multiple time tags per line, metadata tags ([ar:], [ti:], ...) ignored,
 * word-level tags <mm:ss.xx> stripped, [offset:±ms] respected.
 */
export function parseLRC(src: string): Line[] {
  const out: Line[] = [];
  let offset = 0;
  for (const raw of src.split(/\r?\n/)) {
    const off = raw.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]/i);
    if (off) {
      offset = Number(off[1]) / 1000;
      continue;
    }
    const tags = [...raw.matchAll(TIME_TAG)];
    if (!tags.length) continue;
    const text = raw
      .replace(/\[[^\]]*\]/g, "")
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    for (const m of tags) {
      const t = Number(m[1]) * 60 + parseFloat(m[2].replace(":", ".")) - offset;
      out.push({ t: Math.max(0, t), text });
    }
  }
  out.sort((a, b) => a.t - b.t);
  // collapse consecutive instrumental markers
  return out.filter((l, i) => l.text || !out[i - 1] || out[i - 1].text);
}

/** Fallback for unsynced lyrics: spread lines evenly over the track. */
export function spreadPlain(text: string, duration: number): Line[] {
  const lines = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const a = duration * 0.06;
  const b = duration * 0.94;
  return lines.map((text, i) => ({ t: a + ((b - a) * i) / lines.length, text }));
}

export const looksLikeLRC = (s: string) => /\[\d+:\d+(?:[.:]\d+)?\]/.test(s);
