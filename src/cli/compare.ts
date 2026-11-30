// `strata compare A B`: metric diff between two runs (stats.json or run dir)
// or two evals (runs/eval/*.json, eval/baseline.json).

import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fmt, readJson, table } from "./common";

function load(path: string): { label: string; metrics: Record<string, number> } {
  let p = path;
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "stats.json");
  const data = readJson<Record<string, unknown>>(p);
  if ("aggregate" in data) {
    const agg = data.aggregate as Record<string, { mean: number }>;
    return {
      label: `eval ${data.commit as string}`,
      metrics: Object.fromEntries(Object.entries(agg).map(([k, v]) => [k, v.mean])),
    };
  }
  return { label: p, metrics: (data as { scalars: Record<string, number> }).scalars };
}

export function cmdCompare(args: { _: string[]; [k: string]: unknown }): number {
  const [pa, pb] = args._;
  if (!pa || !pb) {
    console.error("usage: strata compare <A> <B>   (run dirs, stats.json or eval json)");
    return 2;
  }
  const a = load(pa);
  const b = load(pb);
  const threshold = typeof args.threshold === "string" ? Number(args.threshold) : 0;
  const keys = [...new Set([...Object.keys(a.metrics), ...Object.keys(b.metrics)])].sort();
  const rows: string[][] = [];
  for (const k of keys) {
    const x = a.metrics[k];
    const y = b.metrics[k];
    let d = "";
    let pct = 0;
    if (x !== undefined && y !== undefined) {
      pct = x !== 0 ? (100 * (y - x)) / Math.abs(x) : y === 0 ? 0 : Infinity;
      d = y === x ? "=" : `${y > x ? "+" : ""}${fmt(y - x)} (${pct > 0 ? "+" : ""}${fmt(pct)}%)`;
    }
    if (Math.abs(pct) < threshold && x !== undefined && y !== undefined) continue;
    rows.push([k, fmt(x), fmt(y), d]);
  }
  console.log(`A = ${a.label}\nB = ${b.label}\n`);
  console.log(table(["metric", "A", "B", "Δ"], rows));
  return 0;
}
