// `strata stories [RUN_DIR] [--top N] [--type archetype]`: sifted stories, told as prose.

import { existsSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sift } from "../analysis/sift";
import { History } from "../core/types";
import { Narrator } from "../narrate/biography";
import { artifactScore, tellArtifact, tellLegend, tellStory } from "../narrate/story";
import { ROOT, num, readJson } from "./common";

export function storiesMarkdown(h: History, top: number, type?: string): string {
  const n = new Narrator(h);
  const all = sift(h);
  const counts: Record<string, number> = {};
  for (const s of all) counts[s.archetype] = (counts[s.archetype] ?? 0) + 1;
  const chosen = all.filter((s) => !type || s.archetype === type).slice(0, top);
  const out = [`# Stories of world seed ${h.meta.config.seed}`, "", `Found: ${Object.entries(counts).map(([k, v]) => `${v} ${k.replace(/_/g, " ")}`).join(" · ")}`, ""];
  for (const s of chosen) out.push(tellStory(n, s), "");
  if (!type || type === "legend") {
    const legends = [...h.legends].sort((a, b) => b.versions.length - a.versions.length || a.id - b.id).slice(0, Math.max(3, Math.floor(top / 2)));
    if (legends.length) out.push("## Legends", "");
    for (const l of legends) out.push(tellLegend(n, l.id), "");
  }
  if (!type || type === "treasure") {
    const arts = [...h.artifacts].sort((a, b) => artifactScore(h, b) - artifactScore(h, a) || a.id - b.id).slice(0, Math.max(3, Math.floor(top / 2)));
    if (arts.length) out.push("## Treasures", "");
    for (const a of arts) out.push(tellArtifact(n, a.id), "");
  }
  return out.join("\n");
}

export function cmdStories(args: { _: string[]; [k: string]: unknown }): number {
  let p = args._[0] ?? join(ROOT, "runs", "seed-1");
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "history.json");
  const h = readJson<History>(p);
  const md = storiesMarkdown(h, num(args.top, 10), typeof args.type === "string" ? args.type : undefined);
  console.log(md);
  return 0;
}
