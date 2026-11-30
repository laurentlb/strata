// `strata run`: simulate one world, write history + stats + report.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkHistory } from "../analysis/checks";
import { computeStats, Stats } from "../analysis/stats";
import { simulate } from "../core/sim";
import { History } from "../core/types";
import { storiesMarkdown } from "./stories";
import { bookMarkdown, worldHistory } from "../narrate/history";
import { Narrator } from "../narrate/biography";
import { sift } from "../analysis/sift";
import { ROOT, configFromArgs, fmt, hashHistory, loadContent, sparkline, table, writeJson } from "./common";

export function statsReport(h: History, stats: Stats, extra: Record<string, string> = {}): string {
  const lines: string[] = [];
  const c = h.meta.config;
  lines.push(`# Run report — seed ${c.seed}, ${c.years} years`, "");
  for (const [k, v] of Object.entries(extra)) lines.push(`- ${k}: ${v}`);
  lines.push("", "## Per decade", "");
  for (const [name, xs] of Object.entries(stats.series)) {
    lines.push(`- ${name.padEnd(10)} ${sparkline(xs)}  (${fmt(Math.min(...xs))}–${fmt(Math.max(...xs))})`);
  }
  lines.push("", "## Death causes (%)", "");
  const dc = Object.entries(stats.distributions.deathCausesPct).sort((a, b) => b[1] - a[1]);
  lines.push(dc.map(([k, v]) => `${k} ${fmt(v)}`).join(" · "));
  lines.push("", "## Metrics", "");
  lines.push(table(["metric", "value"], Object.entries(stats.scalars).map(([k, v]) => [k, fmt(v)])));
  return lines.join("\n") + "\n";
}

export function cmdRun(args: Record<string, unknown>): number {
  const config = configFromArgs(args);
  const out = typeof args.out === "string" ? args.out : join(ROOT, "runs", `seed-${config.seed}`);
  const t0 = performance.now();
  const h = simulate(config, loadContent());
  const simMs = performance.now() - t0;
  const violations = checkHistory(h);
  const stats = computeStats(h);
  const hash = hashHistory(h);
  writeJson(join(out, "history.json"), h, false);
  writeJson(join(out, "stats.json"), stats);
  const report = statsReport(h, stats, {
    hash,
    "sim time": `${simMs.toFixed(0)} ms`,
    "invariant violations": violations.length === 0 ? "none" : `${violations.length}`,
  });
  writeFileSync(join(out, "report.md"), report);
  writeFileSync(join(out, "stories.md"), storiesMarkdown(h, 30));
  writeFileSync(join(out, "history.md"), historyMarkdown(h));
  console.log(report);
  if (violations.length > 0) {
    console.log("## Invariant violations\n");
    for (const v of violations) console.log(`- ${v}`);
  }
  console.log(`Wrote ${out}`);
  return violations.length > 0 ? 1 : 0;
}

/** The history book, as plain Markdown. */
export function historyMarkdown(h: History): string {
  const n = new Narrator(h);
  const stories = sift(h).map((s) => ({ id: s.id, title: s.title, from: n.year(s.fromTick), score: s.score, archetype: s.archetype }));
  return bookMarkdown(worldHistory(n, stories)).replace(/\{\{.:\d+\|([^}]*)\}\}/g, "$1");
}
