import { describe, expect, it } from "vitest";
import { checkHistory } from "../src/analysis/checks";
import { computeStats } from "../src/analysis/stats";
import { loadContent } from "../src/cli/common";
import { simulate } from "../src/core/sim";
import { DEFAULT_CONFIG } from "../src/core/types";

const content = loadContent();
const small = { ...DEFAULT_CONFIG, years: 60, foundingHouseholds: 30, settlementCount: 12 };

describe("simulate", () => {
  it("is deterministic", () => {
    const a = JSON.stringify(simulate(small, content));
    const b = JSON.stringify(simulate(small, content));
    expect(a).toBe(b);
  });

  it("differs between seeds", () => {
    const a = JSON.stringify(simulate(small, content));
    const b = JSON.stringify(simulate({ ...small, seed: 2 }, content));
    expect(a).not.toBe(b);
  });

  it("satisfies all invariants on several seeds", () => {
    for (const seed of [1, 2, 3]) {
      expect(checkHistory(simulate({ ...small, seed }, content))).toEqual([]);
    }
  });

  it("computes stats without NaN in core metrics", () => {
    const st = computeStats(simulate(small, content));
    for (const k of ["notables.start", "notables.end", "events.total", "mortality.infantPct"]) {
      expect(Number.isFinite(st.scalars[k])).toBe(true);
    }
  });
});
