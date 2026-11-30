// `strata sweep`: vary one or more tunables, run several seeds per variant,
// print chosen metrics side by side. The research workhorse.
//
//   strata sweep --param houses.fadePctPerYear --values 10,25,50 [--seeds 4] [--metrics a,b]
//   strata sweep --variants "A:houses.cadetPct=0;B:houses.cadetPct=20"

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { checkHistory } from "../analysis/checks";
import { computeStats, mean } from "../analysis/stats";
import { simulate } from "../core/sim";
import { ROOT, configFromArgs, fmt, loadContent, num, parseOverrides, table } from "./common";

const DEFAULT_METRICS = [
  "notables.end",
  "notables.growthPctPerYear",
  "houses.livingHeadedAtEnd",
  "houses.foundersSurvivingPct",
  "mortality.e0",
  "record.eventsPerAdult",
  "perf.simMs",
];

export function cmdSweep(args: Record<string, unknown>): number {
  const base = configFromArgs(args);
  const seeds = num(args.seeds, 4);
  const content = loadContent();
  const variants: { label: string; overrides: Record<string, number> }[] = [];
  if (typeof args.param === "string" && typeof args.values === "string") {
    for (const v of args.values.split(",")) variants.push({ label: `${args.param}=${v}`, overrides: { [args.param]: Number(v) } });
  } else if (typeof args.variants === "string") {
    for (const part of args.variants.split(";")) {
      const [label, spec] = part.split(":");
      variants.push({ label, overrides: spec ? parseOverrides(spec) ?? {} : {} });
    }
  } else {
    console.error("usage: strata sweep --param KEY --values a,b,c | --variants \"A:k=v,k=v;B:k=v\"");
    return 2;
  }
  const metrics = typeof args.metrics === "string" ? args.metrics.split(",") : DEFAULT_METRICS;
  const rows: string[][] = [];
  for (const v of variants) {
    const acc: Record<string, number[]> = {};
    let violations = 0;
    for (let s = 1; s <= seeds; s++) {
      const t0 = performance.now();
      const h = simulate({ ...base, seed: s, overrides: { ...base.overrides, ...v.overrides } }, content);
      const ms = performance.now() - t0;
      violations += checkHistory(h, 3).length;
      const st = computeStats(h);
      const all: Record<string, number> = { ...st.scalars, "perf.simMs": ms };
      for (const m of metrics) (acc[m] ??= []).push(all[m] ?? NaN);
    }
    rows.push([v.label + (violations ? " ⚠️invariants" : ""), ...metrics.map((m) => fmt(mean(acc[m])))]);
    process.stderr.write(`${v.label} done\n`);
  }
  const out = table(["variant", ...metrics], rows);
  console.log(out);
  const dir = join(ROOT, "runs", "sweeps");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "latest.md"), out + "\n");
  return 0;
}
