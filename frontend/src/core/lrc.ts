export interface Chunk {
  /** when this piece starts being sung, seconds */
  t: number;
  /** raw text of the piece (a word or a syllable), spaces included */
  text: string;
}

export interface Line {
  /** start time, seconds */
  t: number;
  /** empty string = instrumental break */
  text: string;
  /** word/syllable timings from enhanced LRC (<mm:ss.xx> tags), if the line has them */
  words?: Chunk[];
}

const TIME_TAG = /\[(\d+):(\d+(?:[.:]\d+)?)\]/g;
const WORD_TAG = /<(\d+):(\d+(?:[.:]\d+)?)>/g;

const seconds = (m: string, s: string) => Number(m) * 60 + parseFloat(s.replace(":", "."));
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Splits a line body at its <mm:ss.xx> tags; text before the first tag starts at the line time. */
function chunks(body: string, lineT: number, offset: number): Chunk[] | undefined {
  const tags = [...body.matchAll(WORD_TAG)];
  if (!tags.length) return undefined;
  const out: Chunk[] = [];
  const head = body.slice(0, tags[0].index);
  if (head.trim()) out.push({ t: lineT, text: head });
  tags.forEach((m, i) => {
    const text = body.slice(m.index + m[0].length, tags[i + 1]?.index ?? body.length);
    const t = Math.max(lineT, seconds(m[1], m[2]) - offset);
    if (text) out.push({ t, text: text.replace(/\s+/g, " ") });
  });
  return out.some((c) => c.text.trim()) ? out : undefined;
}

/**
 * Parses LRC: multiple time tags per line, metadata tags ([ar:], [ti:], ...) ignored,
 * [offset:±ms] respected. Word-level tags <mm:ss.xx> are removed from the text but
 * kept as `words` timings (only for lines with a single time tag: in a repeated
 * line they would point at the first occurrence).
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
    const body = raw.replace(/\[[^\]]*\]/g, "");
    const text = tidy(body.replace(WORD_TAG, ""));
    for (const m of tags) {
      const t = Math.max(0, seconds(m[1], m[2]) - offset);
      const words = text && tags.length === 1 ? chunks(body, t, offset) : undefined;
      out.push(words ? { t, text, words } : { t, text });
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
