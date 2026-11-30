// Debug: distribution of lord loyalty to kings over a run.
import { loadContent } from "../src/cli/common";
import * as politics from "../src/core/systems/politics";
import { holderOf, realmOf } from "../src/core/systems/titles";
import { World } from "../src/core/world";
const samples: number[] = [];
const orig = politics.politics;
let w0: World | null = null;
const origRng = World.prototype.rng;
World.prototype.rng = function (name: string) { w0 = this; return origRng.call(this, name); };
const { simulate } = await import("../src/core/sim");
const { DEFAULT_CONFIG } = await import("../src/core/types");
const h = simulate({ ...DEFAULT_CONFIG, seed: 1, years: 120 }, loadContent());
const w = w0 as unknown as World;
for (const t of w.titles) {
  if (t.kind !== "lordship") continue;
  const r = realmOf(w, t.id); if (r === null) continue;
  const king = holderOf(w, r); const lord = holderOf(w, t.id);
  if (king === null || lord === null || king === lord) continue;
  samples.push(politics.loyalty(w, lord, king, r, h.meta.endTick));
}
samples.sort((a, b) => a - b);
console.log("lords", samples.length, "min", samples[0], "p10", samples[Math.floor(samples.length * 0.1)], "median", samples[samples.length >> 1], "max", samples[samples.length - 1]);
console.log("realms", w.titles.filter((t) => t.kind === "realm").map((t) => `${t.name}: ${w.titles.filter((l) => l.kind === "lordship" && realmOf(w, l.id) === t.id).length} lordships, king holds ${(w.titlesOf.get(holderOf(w, t.id) ?? -1) ?? []).length}`));
void orig;
