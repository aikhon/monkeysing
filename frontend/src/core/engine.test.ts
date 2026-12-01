import { describe, expect, it } from "vitest";
import { Engine, normKey, normalize } from "./engine";
import { parseLRC } from "./lrc";

const typeAll = (engine: Engine, text: string) => {
  for (const key of text) engine.key(key);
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
    expect(engine.key("a")).toBe("ok");
    expect(engine.key("x")).toBe("err");
    expect(engine.current?.pos).toBe(1);
    expect(engine.current?.errAt.has(1)).toBe(true);
    expect(engine.key("b")).toBe("ok");
    expect(engine.errors).toBe(1);
    expect(engine.correct).toBe(2);
  });

  it("ignores a stray space at the start of a line", () => {
    const engine = new Engine(parseLRC("[00:00.00]ab"), 5, true);
    engine.update(0);
    expect(engine.key(" ")).toBe("ignore");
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
