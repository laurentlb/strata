// `strata atlas`: build the static Atlas site for one world.
//   strata atlas [--from runs/x/history.json | --seed N --years Y --settlements S --households H] [--out dist/atlas]

import { existsSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildAtlas } from "../atlas/build";
import { simulate } from "../core/sim";
import { History } from "../core/types";
import { ROOT, configFromArgs, loadContent, readJson } from "./common";

export function cmdAtlas(args: Record<string, unknown>): number {
  let h: History;
  if (typeof args.from === "string") {
    let p = args.from;
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "history.json");
    h = readJson<History>(p);
  } else {
    const t0 = performance.now();
    h = simulate(configFromArgs(args), loadContent());
    console.log(`simulated in ${(performance.now() - t0).toFixed(0)} ms`);
  }
  const out = typeof args.out === "string" ? args.out : join(ROOT, "dist", "atlas");
  const t0 = performance.now();
  const { files, bytes } = buildAtlas(h, out, join(ROOT, "atlas", "web"));
  writeFileSync(join(out, "data", "build.txt"), `seed ${h.meta.config.seed}, ${h.meta.config.years} years, built ${new Date().toISOString()}\n`);
  console.log(`Atlas: ${files} data files, ${(bytes / 1e6).toFixed(1)} MB, built in ${(performance.now() - t0).toFixed(0)} ms → ${out}`);
  return 0;
}
