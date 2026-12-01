import type { Line } from "./lrc";

/** Normalize a lyric line into the string the player has to type. */
export function normalize(s: string, easy: boolean): string {
  let r = s
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
  if (easy) {
    r = r
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^\p{L}\p{N}\s']/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  return r;
}

export function normKey(k: string, easy: boolean): string {
  if (/[’‘ʼ`´]/.test(k)) return "'";
  return easy ? k.toLowerCase().replace("ё", "е") : k;
}

/** a word of the target with the window in which it is sung */
export interface Word {
  /** target index of its first letter */
  from: number;
  /** target index after its last letter */
  to: number;
  /** sung from t0 to t1, seconds */
  t0: number;
  t1: number;
  /** lyric time when its last letter was typed, -1 = not yet */
  doneAt: number;
}

export interface GameLine {
  t: number;
  end: number;
  target: string;
  words: Word[];
  pos: number;
  errors: number;
  errAt: Set<number>;
  seen: boolean;
  closed: boolean;
}

/** how fast lyrics are sung when the LRC has no word timings, letters per second */
export const SING_CPS = 12;

/**
 * Rhythm window, seconds relative to the moment a word finishes being sung:
 * finishing it from `early` before to `late` after scores 1, then the score
 * falls linearly to 0 over `fade`.
 */
export const RHYTHM = { early: 0.35, late: 0.6, fade: 1.2 };

export function wordScore(delta: number): number {
  const off = delta < -RHYTHM.early ? -RHYTHM.early - delta : delta > RHYTHM.late ? delta - RHYTHM.late : 0;
  return Math.max(0, 1 - off / RHYTHM.fade);
}

/**
 * Maps a position in the line (0..1 of its length) to the time it is sung:
 * piecewise linear through the word timings if the LRC has them, otherwise
 * a steady SING_CPS from the line start. Never runs past the next line.
 */
function singTimeline(l: Line, end: number): (frac: number) => number {
  const pts: [number, number][] = [];
  const total = l.words?.reduce((s, w) => s + w.text.length, 0) ?? 0;
  if (l.words && total) {
    let at = 0;
    for (const w of l.words) {
      pts.push([at / total, Math.min(end, Math.max(w.t, pts.at(-1)?.[1] ?? w.t))]);
      at += w.text.length;
    }
    const last = l.words[l.words.length - 1];
    pts.push([1, Math.min(end, Math.max(pts.at(-1)![1], last.t + last.text.trim().length / SING_CPS + 0.2))]);
  } else {
    pts.push([0, l.t], [1, Math.min(end, l.t + Math.max(1, l.text.length / SING_CPS))]);
  }
  return (f) => {
    let i = 1;
    while (i < pts.length - 1 && pts[i][0] < f) i++;
    const [f0, t0] = pts[i - 1];
    const [f1, t1] = pts[i];
    return f1 > f0 ? t0 + ((t1 - t0) * (f - f0)) / (f1 - f0) : t1;
  };
}

/** splits the typed target into words and gives each its sung window */
function wordsOf(target: string, l: Line, end: number): Word[] {
  if (!target) return [];
  const at = singTimeline(l, end);
  return [...target.matchAll(/[^ ]+/g)].map((m) => ({
    from: m.index,
    to: m.index + m[0].length,
    t0: at(m.index / target.length),
    t1: at((m.index + m[0].length) / target.length),
    doneAt: -1,
  }));
}

/** words whose result is known at `now`: typed, or their window has fully passed */
function settled(w: Word, now: number): boolean {
  return w.doneAt >= 0 || now > w.t1 + RHYTHM.late + RHYTHM.fade;
}

export interface Stats {
  wpm: number;
  /** song accuracy: correct / (correct + errors + missed), so skipped lines count */
  acc: number;
  /** keystroke accuracy like monkeytype: correct / (correct + errors) */
  keyAcc: number;
  /** how in time with the singing the words were typed, 0..100 (see RHYTHM) */
  rhythm: number;
}

export interface Sample {
  /** seconds since first lyric line */
  t: number;
  /** cumulative wpm at t */
  wpm: number;
  /** burst raw wpm during this second (correct + wrong keys) */
  raw: number;
  err: number;
  /** active line index */
  line: number;
}

export interface Result extends Stats {
  /** every lyric line came up: the song was played to the end, not cut short */
  complete: boolean;
  raw: number;
  consistency: number;
  correct: number;
  errors: number;
  scratches: number;
  missed: number;
  total: number;
  time: number;
  samples: Sample[];
  lineText: string[];
  lines: { text: string; pct: number; errors: number; rhythm: number }[];
}

/** monkeytype's consistency: kogasa of the coefficient of variation */
function consistency(values: number[]): number {
  if (values.length < 2) return 100;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (!mean) return 0;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
  const cov = sd / mean;
  return Math.round(100 * (1 - Math.tanh(cov + cov ** 3 / 3 + cov ** 5 / 5)));
}

export type KeyResult = "ok" | "err" | "ignore";

/**
 * Typing engine, stop-on-letter: a wrong key doesn't advance the cursor.
 * The active line is the last line with t <= now. Untyped chars of a line
 * that went by count as `missed`.
 */
export class Engine {
  readonly lines: GameLine[];
  readonly startT: number;
  active = -1;
  correct = 0;
  errors = 0;
  scratches = 0;
  missed = 0;
  readonly samples: Sample[] = [];
  private secTyped = 0;
  private secErr = 0;

  constructor(lines: Line[], duration: number, easy: boolean) {
    this.lines = lines.map((l, i) => {
      const end = lines[i + 1]?.t ?? duration;
      const target = normalize(l.text, easy);
      return { t: l.t, end, target, words: wordsOf(target, l, end), pos: 0, errors: 0, errAt: new Set<number>(), seen: false, closed: false };
    });
    this.startT = this.lines.find((l) => l.target)?.t ?? 0;
  }

  /** advance active line by time; returns true if it changed */
  update(now: number): boolean {
    let i = this.active;
    while (i + 1 < this.lines.length && this.lines[i + 1].t <= now) i++;
    if (i === this.active) return false;
    for (let k = Math.max(0, this.active); k < i; k++) this.close(k);
    this.active = i;
    this.lines[i].seen = true;
    return true;
  }

  private close(k: number) {
    const l = this.lines[k];
    if (l.closed) return;
    l.closed = l.seen = true;
    this.missed += l.target.length - l.pos;
  }

  get current(): GameLine | undefined {
    return this.lines[this.active];
  }

  /** `now` is lyric time, used to time words for the rhythm score */
  key(k: string, now: number): KeyResult {
    const l = this.current;
    if (!l || !l.target || l.pos >= l.target.length) return "ignore";
    if (k === l.target[l.pos]) {
      l.pos++;
      this.correct++;
      this.secTyped++;
      const w = l.words.find((w) => w.to === l.pos);
      if (w) w.doneAt = now;
      return "ok";
    }
    // don't punish a stray space at the very start of a line
    if (k === " " && l.pos === 0) return "ignore";
    this.secTyped++;
    this.secErr++;
    this.errors++;
    l.errors++;
    l.errAt.add(l.pos);
    return "err";
  }

  stats(now: number): Stats {
    const mins = Math.max(now - this.startT, 1) / 60;
    const typed = this.correct + this.errors;
    const due = typed + this.missed;
    return {
      wpm: Math.max(0, Math.round(this.correct / 5 / mins)),
      acc: due ? Math.round((this.correct / due) * 100) : 100,
      keyAcc: typed ? Math.round((this.correct / typed) * 100) : 100,
      rhythm: this.rhythm(now, false),
    };
  }

  /**
   * Average word score in percent over words that are settled at `now`
   * (all words of seen lines when `final`). Untyped words score 0.
   */
  rhythm(now: number, final: boolean, lines: GameLine[] = this.lines): number {
    let sum = 0;
    let n = 0;
    for (const l of lines) {
      if (!l.seen) continue;
      for (const w of l.words) {
        if (!final && !settled(w, now)) continue;
        sum += w.doneAt >= 0 ? wordScore(w.doneAt - w.t1) : 0;
        n++;
      }
    }
    return n ? Math.round((sum / n) * 100) : 100;
  }

  /** call every frame; records one sample per elapsed second */
  sample(now: number) {
    const elapsed = now - this.startT;
    while (elapsed >= this.samples.length + 1) this.push(this.samples.length + 1, 1);
  }

  private push(t: number, span: number) {
    this.samples.push({
      t,
      wpm: Math.round(this.correct / 5 / (t / 60)),
      raw: Math.round(this.secTyped / 5 / (span / 60)),
      err: this.secErr,
      line: this.active,
    });
    this.secTyped = this.secErr = 0;
  }

  finish(now: number): Result {
    if (this.active >= 0) this.close(this.active);
    const elapsed = now - this.startT;
    const last = this.samples.length;
    if (elapsed - last > 0.5) this.push(Math.round(elapsed * 10) / 10, elapsed - last);
    const seen = this.lines.filter((l) => l.seen && l.target);
    const typed = this.correct + this.errors;
    const singing = this.samples.filter((s) => this.lines[s.line]?.target).map((s) => s.raw);
    return {
      ...this.stats(now),
      rhythm: this.rhythm(now, true),
      complete: this.lines.every((l) => l.seen || !l.target),
      raw: Math.round(typed / 5 / (Math.max(elapsed, 1) / 60)),
      consistency: consistency(singing),
      samples: this.samples,
      lineText: this.lines.map((l) => l.target),
      correct: this.correct,
      errors: this.errors,
      scratches: this.scratches,
      missed: this.missed,
      total: seen.reduce((s, l) => s + l.target.length, 0),
      time: Math.max(0, now - this.startT),
      lines: seen.map((l) => ({ text: l.target, pct: l.pos / l.target.length, errors: l.errors, rhythm: this.rhythm(now, true, [l]) })),
    };
  }
}
