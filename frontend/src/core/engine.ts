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

export interface GameLine {
  t: number;
  end: number;
  target: string;
  pos: number;
  errors: number;
  errAt: Set<number>;
  seen: boolean;
  closed: boolean;
}

export interface Stats {
  wpm: number;
  /** song accuracy: correct / (correct + errors + missed), so skipped lines count */
  acc: number;
  /** keystroke accuracy like monkeytype: correct / (correct + errors) */
  keyAcc: number;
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
  lines: { text: string; pct: number; errors: number }[];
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
    this.lines = lines.map((l, i) => ({
      t: l.t,
      end: lines[i + 1]?.t ?? duration,
      target: normalize(l.text, easy),
      pos: 0,
      errors: 0,
      errAt: new Set(),
      seen: false,
      closed: false,
    }));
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

  key(k: string): KeyResult {
    const l = this.current;
    if (!l || !l.target || l.pos >= l.target.length) return "ignore";
    if (k === l.target[l.pos]) {
      l.pos++;
      this.correct++;
      this.secTyped++;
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
    };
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
      lines: seen.map((l) => ({ text: l.target, pct: l.pos / l.target.length, errors: l.errors })),
    };
  }
}
