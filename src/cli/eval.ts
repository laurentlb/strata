// `strata eval`: run many seeds, aggregate metrics, check invariants,
// determinism and plausibility targets, compare against the committed baseline.

import { execSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkHistory } from "../analysis/checks";
import { computeStats } from "../analysis/stats";
import { simulate } from "../core/sim";
import { htmlReport } from "./htmlReport";
import { ROOT, configFromArgs, fmt, hashHistory, loadContent, num, readJson, sparkline, table, writeJson } from "./common";

export interface Aggregate {
  [metric: string]: { mean: number; min: number; max: number };
}

export interface EvalResult {
  commit: string;
  date: string;
  config: { years: number; seeds: number[]; settlements: number; households: number };
  aggregate: Aggregate;
  series: Record<string, number[]>; // mean across seeds
  distributions: Record<string, Record<string, number>>; // mean across seeds
  violations: string[];
  deterministic: boolean;
  totalSimMs: number;
}

interface Target {
  min?: number;
  max?: number;
  why: string;
}

const BASELINE = join(ROOT, "eval", "baseline.json");
const TARGETS = join(ROOT, "eval", "targets.json");

function gitCommit(): string {
  try {
    const sha = execSync("git rev-parse --short HEAD", { cwd: ROOT }).toString().trim();
    const dirty = execSync("git status --porcelain", { cwd: ROOT }).toString().trim() !== "";
    return dirty ? `${sha}+dirty` : sha;
  } catch {
    return "unknown";
  }
}

export function runEval(args: Record<string, unknown>): EvalResult {
  const n = num(args.seeds, 8);
  const start = num(args["seed-start"], 1);
  const base = configFromArgs(args);
  const content = loadContent();
  const seeds = Array.from({ length: n }, (_, i) => start + i);
  const perSeed: Record<string, number>[] = [];
  const series: Record<string, number[][]> = {};
  const dists: Record<string, Record<string, number>> = {};
  const violations: string[] = [];
  let totalSimMs = 0;
  let firstHash = "";
  for (const seed of seeds) {
    const t0 = performance.now();
    const h = simulate({ ...base, seed }, content);
    const ms = performance.now() - t0;
    totalSimMs += ms;
    if (seed === seeds[0]) firstHash = hashHistory(h);
    for (const v of checkHistory(h, 5)) violations.push(`seed ${seed}: ${v}`);
    const st = computeStats(h);
    perSeed.push({ ...st.scalars, "perf.simMs": ms });
    for (const [k, xs] of Object.entries(st.series)) (series[k] ??= []).push(xs);
    for (const [k, dist] of Object.entries(st.distributions)) {
      const acc = (dists[k] ??= {});
      for (const [c, v] of Object.entries(dist)) acc[c] = (acc[c] ?? 0) + v / seeds.length;
    }
    process.stderr.write(`seed ${seed}: ${ms.toFixed(0)} ms, ${h.figures.length} figures\n`);
  }
  const deterministic = hashHistory(simulate({ ...base, seed: seeds[0] }, content)) === firstHash;

  const aggregate: Aggregate = {};
  const metrics = [...new Set(perSeed.flatMap((s) => Object.keys(s)))].sort();
  for (const m of metrics) {
    const xs = perSeed.map((s) => s[m] ?? 0).filter((x) => !Number.isNaN(x));
    aggregate[m] = {
      mean: xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length),
      min: Math.min(...xs),
      max: Math.max(...xs),
    };
  }
  const meanSeries: Record<string, number[]> = {};
  for (const [k, runs] of Object.entries(series)) {
    const len = Math.min(...runs.map((r) => r.length));
    meanSeries[k] = Array.from({ length: len }, (_, i) => runs.reduce((a, r) => a + r[i], 0) / runs.length);
  }
  return {
    commit: gitCommit(),
    date: new Date().toISOString(),
    config: { years: base.years, seeds, settlements: base.settlementCount, households: base.foundingHouseholds },
    aggregate,
    series: meanSeries,
    distributions: dists,
    violations,
    deterministic,
    totalSimMs,
  };
}

export function evalReport(r: EvalResult, baseline: EvalResult | null, targets: Record<string, Target>): {
  text: string;
  targetFailures: number;
} {
  const L: string[] = [];
  L.push(`# Eval — ${r.config.seeds.length} seeds × ${r.config.years} years (commit ${r.commit})`, "");
  L.push(`- invariants: ${r.violations.length === 0 ? "OK" : `**${r.violations.length} violations**`}`);
  L.push(`- determinism: ${r.deterministic ? "OK" : "**FAILED** (same seed gave different histories)"}`);
  L.push(`- sim time: ${(r.totalSimMs / r.config.seeds.length).toFixed(0)} ms/seed`);
  if (baseline) L.push(`- baseline: commit ${baseline.commit}, ${baseline.date.slice(0, 10)}`);
  else L.push("- baseline: none (run with --update-baseline to create one)");
  for (const v of r.violations.slice(0, 20)) L.push(`  - ${v}`);

  L.push("", "## Mean per decade", "");
  for (const [k, xs] of Object.entries(r.series)) L.push(`- ${k.padEnd(10)} ${sparkline(xs)}  (${fmt(Math.min(...xs))}–${fmt(Math.max(...xs))})`);

  let targetFailures = 0;
  const rows: string[][] = [];
  for (const [m, t] of Object.entries(targets)) {
    const a = r.aggregate[m];
    const v = a?.mean;
    const ok = v !== undefined && (t.min === undefined || v >= t.min) && (t.max === undefined || v <= t.max);
    if (!ok) targetFailures++;
    rows.push([ok ? "✅" : "❌", m, fmt(v), a ? `${fmt(a.min)}–${fmt(a.max)}` : "—", `${fmt(t.min)}–${fmt(t.max)}`, t.why]);
  }
  L.push("", `## Plausibility targets (${rows.length - targetFailures}/${rows.length} OK)`, "");
  L.push(table(["", "metric", "mean", "seed range", "target", "why"], rows));

  L.push("", "## All metrics", "");
  const mrows: string[][] = [];
  for (const [m, a] of Object.entries(r.aggregate)) {
    const b = baseline?.aggregate[m];
    let delta = "";
    if (b) {
      const d = a.mean - b.mean;
      const pct = b.mean !== 0 ? (100 * d) / Math.abs(b.mean) : d === 0 ? 0 : Infinity;
      const flag = m.startsWith("perf.") ? "" : Math.abs(pct) >= 10 ? " ⚠️" : "";
      delta = d === 0 ? "=" : `${d > 0 ? "+" : ""}${fmt(d)} (${pct > 0 ? "+" : ""}${fmt(pct)}%)${flag}`;
    } else if (baseline) delta = "new";
    mrows.push([m, fmt(a.mean), `${fmt(a.min)}–${fmt(a.max)}`, b ? fmt(b.mean) : "", delta]);
  }
  L.push(table(["metric", "mean", "range", "baseline", "Δ"], mrows));
  return { text: L.join("\n") + "\n", targetFailures };
}

export function cmdEval(args: Record<string, unknown>): number {
  const r = runEval(args);
  const baseline = existsSync(BASELINE) ? readJson<EvalResult>(BASELINE) : null;
  const comparable =
    baseline && baseline.config.years === r.config.years && baseline.config.seeds.join() === r.config.seeds.join();
  if (baseline && !comparable) console.log("(baseline config differs: deltas not shown)\n");
  const targets = existsSync(TARGETS) ? readJson<Record<string, Target>>(TARGETS) : {};
  const { text, targetFailures } = evalReport(r, comparable ? baseline : null, targets);

  const dir = join(ROOT, "runs", "eval");
  mkdirSync(dir, { recursive: true });
  const stamp = r.date.replace(/[:.]/g, "-").slice(0, 19);
  writeJson(join(dir, `${stamp}_${r.commit}.json`), r);
  writeJson(join(dir, "latest.json"), r);
  writeFileSync(join(dir, "latest.md"), text);
  writeFileSync(join(dir, "latest.html"), htmlReport(r, comparable ? baseline : null, targets, 1000));
  console.log(text);
  console.log(`Saved runs/eval/latest.{md,html} and runs/eval/${stamp}_${r.commit}.json`);

  if (args["update-baseline"]) {
    writeJson(BASELINE, r);
    console.log("Baseline updated: eval/baseline.json (commit it).");
  }
  const fatal = r.violations.length > 0 || !r.deterministic || (args.strict === true && targetFailures > 0);
  return fatal ? 1 : 0;
}
