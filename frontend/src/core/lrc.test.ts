import { describe, expect, it } from "vitest";
import { looksLikeLRC, parseLRC, spreadPlain } from "./lrc";

describe("parseLRC", () => {
  it("parses timed lines and ignores metadata", () => {
    expect(parseLRC("[ar:artist]\n[ti:title]\n[00:01.50]hello\n[01:02.00]world")).toEqual([
      { t: 1.5, text: "hello" },
      { t: 62, text: "world" },
    ]);
  });

  it("expands several time tags on one line and sorts them", () => {
    const lines = parseLRC("[00:09.00][00:01.00]chorus\n[00:05.00]verse");
    expect(lines.map((l) => [l.t, l.text])).toEqual([
      [1, "chorus"],
      [5, "verse"],
      [9, "chorus"],
    ]);
  });

  it("strips word tags and normalizes whitespace", () => {
    expect(parseLRC("[00:01.00]  one <00:01.50>two   three ")[0]?.text).toBe("one two three");
  });

  it("keeps word timings from enhanced LRC", () => {
    const [line] = parseLRC("[00:01.00]<00:01.00>one <00:01.50>two <00:02.25>three");
    expect(line?.words).toEqual([
      { t: 1, text: "one " },
      { t: 1.5, text: "two " },
      { t: 2.25, text: "three" },
    ]);
  });

  it("gives untagged leading text the line time and supports syllables", () => {
    const [line] = parseLRC("[00:04.00]oh <00:05.00>hel<00:05.40>lo");
    expect(line?.text).toBe("oh hello");
    expect(line?.words).toEqual([
      { t: 4, text: "oh " },
      { t: 5, text: "hel" },
      { t: 5.4, text: "lo" },
    ]);
  });

  it("shifts word timings by the offset tag", () => {
    const [line] = parseLRC("[offset:+500]\n[00:02.00]<00:02.00>a <00:03.00>b");
    expect(line?.words?.map((w) => w.t)).toEqual([1.5, 2.5]);
  });

  it("drops word timings on repeated lines and leaves plain lines without them", () => {
    const lines = parseLRC("[00:01.00][00:09.00]<00:01.00>la <00:01.50>la\n[00:05.00]plain");
    expect(lines.every((l) => !l.words)).toBe(true);
  });

  it("applies the offset tag (positive = earlier)", () => {
    expect(parseLRC("[offset:+500]\n[00:02.00]hi")[0]?.t).toBe(1.5);
  });

  it("keeps empty lines as instrumental breaks but collapses repeats", () => {
    const lines = parseLRC("[00:01.00]a\n[00:02.00]\n[00:03.00]\n[00:04.00]b");
    expect(lines.map((l) => l.text)).toEqual(["a", "", "b"]);
  });

  it("accepts mm:ss:xx timestamps", () => {
    expect(parseLRC("[00:03:25]x")[0]?.t).toBeCloseTo(3.25);
  });
});

describe("plain lyrics", () => {
  it("spreadPlain spreads lines evenly and skips blank ones", () => {
    const lines = spreadPlain("a\n\nb\n", 100);
    expect(lines).toHaveLength(2);
    expect(lines[0]?.t).toBeCloseTo(6);
    expect(lines[1]?.t).toBeCloseTo(50);
  });

  it("looksLikeLRC", () => {
    expect(looksLikeLRC("[00:01.00]hi")).toBe(true);
    expect(looksLikeLRC("just text")).toBe(false);
  });
});
