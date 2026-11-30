// Print the deepest causal chains of a run (story mining by hand).
import { readFileSync } from "node:fs";
import { describeEvent, date } from "../src/analysis/describe";
import type { History } from "../src/core/types";
const h: History = JSON.parse(readFileSync(process.argv[2] ?? "runs/seed-1/history.json", "utf8"));
const n = Number(process.argv[3] ?? 2);
const depth = new Array(h.events.length).fill(0);
for (const e of h.events) for (const c of e.causes) depth[e.id] = Math.max(depth[e.id], depth[c] + 1);
const top = h.events.map((e) => e.id).sort((a, b) => depth[b] - depth[a]).slice(0, n * 5);
const shown = new Set<number>();
let k = 0;
for (const id of top) {
  if (shown.has(id) || k >= n) continue;
  k++;
  // Walk back the deepest path.
  const path: number[] = [];
  let cur: number | undefined = id;
  while (cur !== undefined) {
    path.unshift(cur);
    shown.add(cur);
    const e = h.events[cur];
    cur = e.causes.slice().sort((a, b) => depth[b] - depth[a])[0];
  }
  console.log(`\n--- chain depth ${depth[id]} ---`);
  for (const p of path) console.log(`${date(h, h.events[p].tick).padEnd(9)} #${p} ${describeEvent(h, h.events[p])}`);
}
