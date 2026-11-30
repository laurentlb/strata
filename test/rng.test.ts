import { describe, expect, it } from "vitest";
import { Rng, hash32 } from "../src/core/rng";

describe("Rng", () => {
  it("is deterministic for a seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 1000; i++) expect(a.nextU32()).toBe(b.nextU32());
  });

  it("produces a known sequence (guards against accidental changes)", () => {
    const r = new Rng(1);
    const seq = [r.nextU32(), r.nextU32(), r.nextU32()];
    expect(seq).toMatchSnapshot();
  });

  it("int() stays in range and covers it", () => {
    const r = new Rng(7);
    const seen = new Array(10).fill(0);
    for (let i = 0; i < 10000; i++) seen[r.int(10)]++;
    for (const n of seen) expect(n).toBeGreaterThan(850);
  });

  it("streams are independent of each other", () => {
    expect(hash32(1, "death")).not.toBe(hash32(1, "birth"));
    expect(Rng.stream(1, "a").nextU32()).not.toBe(Rng.stream(1, "b").nextU32());
  });

  it("chance() roughly matches its probability", () => {
    const r = new Rng(3);
    let hits = 0;
    for (let i = 0; i < 100000; i++) if (r.chance(250000)) hits++;
    expect(hits).toBeGreaterThan(24000);
    expect(hits).toBeLessThan(26000);
  });
});
