import { describe, expect, it } from "vitest";
import { Engine, normKey, normalize, RHYTHM, SING_CPS, wordScore } from "./engine";
import { parseLRC } from "./lrc";

const typeAll = (engine: Engine, text: string, now = 0) => {
  for (const key of text) engine.key(key, now);
};

describe("normalization", () => {
  it("easy mode drops case and punctuation, folds ё and apostrophes", () => {
    expect(normalize("Hello, World’s! Ёлка", true)).toBe("hello world's елка");
  });

  it("strict mode keeps case and punctuation", () => {
    expect(normalize("Hello,   World’s!", false)).toBe("Hello, World's!");
  });

  it("normKey folds typographic apostrophes and case in easy mode", () => {
    expect(normKey("’", true)).toBe("'");
    expect(normKey("Ё", true)).toBe("е");
    expect(normKey("A", false)).toBe("A");
  });
});

describe("Engine", () => {
  it("follows the active line by time", () => {
    const engine = new Engine(parseLRC("[00:01.00]one\n[00:03.00]two"), 5, true);
    expect(engine.update(0.5)).toBe(false);
    expect(engine.active).toBe(-1);
    expect(engine.update(1.2)).toBe(true);
    expect(engine.current?.target).toBe("one");
    engine.update(3.5);
    expect(engine.current?.target).toBe("two");
  });

  it("stops on a wrong letter and counts the error", () => {
    const engine = new Engine(parseLRC("[00:00.00]abc"), 5, true);
    engine.update(0);
    expect(engine.key("a", 0)).toBe("ok");
    expect(engine.key("x", 0)).toBe("err");
    expect(engine.current?.pos).toBe(1);
    expect(engine.current?.errAt.has(1)).toBe(true);
    expect(engine.key("b", 0)).toBe("ok");
    expect(engine.errors).toBe(1);
    expect(engine.correct).toBe(2);
  });

  it("ignores a stray space at the start of a line", () => {
    const engine = new Engine(parseLRC("[00:00.00]ab"), 5, true);
    engine.update(0);
    expect(engine.key(" ", 0)).toBe("ignore");
    expect(engine.errors).toBe(0);
  });

  it("counts untyped letters of a passed line as missed", () => {
    const engine = new Engine(parseLRC("[00:00.00]hello\n[00:02.00]world"), 4, true);
    engine.update(0);
    typeAll(engine, "hel");
    engine.update(2.1);
    expect(engine.missed).toBe(2);
    const result = engine.finish(3);
    expect(result.missed).toBe(2 + 5);
    expect(result.total).toBe(10);
  });

  it("acc counts missed letters, keyAcc only keystrokes", () => {
    const engine = new Engine(parseLRC("[00:00.00]abcd\n[00:02.00]efgh"), 4, true);
    engine.update(0);
    typeAll(engine, "axbc"); // 3 correct, 1 error, "d" left
    engine.update(2.1); // "d" is missed
    expect(engine.stats(2.1)).toMatchObject({ acc: 60, keyAcc: 75 }); // 3/5 and 3/4
    const result = engine.finish(3); // "efgh" missed too
    expect(result.acc).toBe(33); // 3 / (3 + 1 + 5)
    expect(result.keyAcc).toBe(75);
  });

  it("acc stays 100 before anything is due", () => {
    const engine = new Engine(parseLRC("[00:01.00]abc"), 4, true);
    expect(engine.stats(0.5)).toMatchObject({ acc: 100, keyAcc: 100 });
  });

  it("records one sample per second and finishes with stats", () => {
    const engine = new Engine(parseLRC("[00:00.00]aaaaaaaaaa"), 10, true);
    engine.update(0);
    typeAll(engine, "aaaaa");
    engine.sample(1);
    typeAll(engine, "aaaaa");
    engine.sample(2);
    expect(engine.samples).toHaveLength(2);
    expect(engine.samples[0]).toMatchObject({ t: 1, raw: 60, err: 0 });
    const result = engine.finish(2);
    expect(result.correct).toBe(10);
    expect(result.acc).toBe(100);
    expect(result.wpm).toBe(60);
    expect(result.consistency).toBe(100);
  });
});

describe("complete", () => {
  it("is true only when every lyric line came up", () => {
    const lrc = parseLRC("[00:00.00]a\n[00:02.00]\n[00:04.00]b");
    const cut = new Engine(lrc, 6, true);
    cut.update(0);
    expect(cut.finish(1).complete).toBe(false);
    const full = new Engine(lrc, 6, true);
    full.update(5);
    expect(full.finish(6).complete).toBe(true);
  });
});

describe("rhythm", () => {
  it("scores a word 1 inside the window and fades to 0 outside", () => {
    expect(wordScore(0)).toBe(1);
    expect(wordScore(-RHYTHM.early)).toBe(1);
    expect(wordScore(RHYTHM.late)).toBe(1);
    expect(wordScore(RHYTHM.late + RHYTHM.fade / 2)).toBeCloseTo(0.5);
    expect(wordScore(-RHYTHM.early - RHYTHM.fade)).toBeCloseTo(0);
    expect(wordScore(60)).toBe(0);
  });

  it("times words from enhanced LRC tags", () => {
    const engine = new Engine(parseLRC("[00:01.00]<00:01.00>one <00:02.00>two"), 10, true);
    const [one, two] = engine.lines[0].words;
    expect(one).toMatchObject({ from: 0, to: 3, t0: 1 });
    expect(one.t1).toBeCloseTo(1.75); // 3 of the 4 letters of "one " sung between 1 and 2
    expect(two.t0).toBeCloseTo(2);
    expect(two.t1).toBeCloseTo(2 + 3 / SING_CPS + 0.2);
  });

  it("spreads words at singing speed without tags, never past the next line", () => {
    const engine = new Engine(parseLRC("[00:00.00]ab cd\n[00:02.00]" + "x".repeat(60) + "\n[00:03.00]end"), 10, true);
    const [ab, cd] = engine.lines[0].words;
    expect(ab.t1).toBeCloseTo(0.4); // the line takes max(1 s, 5 / SING_CPS)
    expect(cd.t1).toBeCloseTo(1);
    expect(engine.lines[1].words[0].t1).toBeCloseTo(3); // 5 s of singing, capped at the next line
  });

  it("averages word scores; untyped words count as 0 at the end", () => {
    const engine = new Engine(parseLRC("[00:00.00]ab cd ef"), 10, true);
    const [ab, cd] = engine.lines[0].words;
    engine.update(0);
    typeAll(engine, "ab", ab.t1); // on time
    typeAll(engine, " cd", cd.t1 + RHYTHM.late + RHYTHM.fade / 2); // half late
    const result = engine.finish(10); // "ef" never typed
    expect(result.rhythm).toBe(50); // (1 + 0.5 + 0) / 3
    expect(result.lines[0].rhythm).toBe(50);
  });

  it("live rhythm only counts settled words", () => {
    const engine = new Engine(parseLRC("[00:00.00]ab"), 10, true);
    engine.update(0);
    expect(engine.stats(0.5).rhythm).toBe(100); // "ab" can still be typed in time
    expect(engine.stats(5).rhythm).toBe(0); // its window has passed
  });
});
