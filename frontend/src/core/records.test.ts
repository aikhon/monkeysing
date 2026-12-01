import { describe, expect, it } from "vitest";
import { getBest, recordId, score, submit } from "./records";

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const run = (wpm: number, acc = 100, rhythm = 100) => ({ wpm, acc, keyAcc: acc, rhythm });

describe("score", () => {
  it("is wpm × acc with rhythm worth half", () => {
    expect(score(run(60))).toBe(60);
    expect(score(run(60, 50))).toBe(30);
    expect(score(run(60, 100, 0))).toBe(30);
    expect(score(run(60, 100, 50))).toBe(45);
  });
});

describe("records", () => {
  it("separates tracks, modes and previews", () => {
    expect(recordId("ym:1", true, false)).toBe("ym:1|easy");
    expect(recordId("ym:1", false, true)).toBe("ym:1|strict|preview");
  });

  it("saves the first run and only better ones after it", () => {
    const s = store();
    const first = submit("t", run(50), s, 1);
    expect(first).toMatchObject({ score: 50, isNew: true, previous: null });

    const worse = submit("t", run(40), s, 2);
    expect(worse).toMatchObject({ score: 40, isNew: false });
    expect(worse.best?.score).toBe(50);

    const better = submit("t", run(70), s, 3);
    expect(better.isNew).toBe(true);
    expect(better.previous?.score).toBe(50);
    expect(getBest("t", s)).toMatchObject({ score: 70, wpm: 70, date: 3 });
  });

  it("does not record a zero score", () => {
    const s = store();
    expect(submit("t", run(0), s).isNew).toBe(false);
    expect(getBest("t", s)).toBeNull();
  });

  it("survives corrupt or blocked storage", () => {
    const s = store();
    s.m.set("monkeysing:records:v1", "{not json");
    expect(getBest("t", s)).toBeNull();
    const blocked = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(submit("t", run(50), blocked).isNew).toBe(true);
  });
});
