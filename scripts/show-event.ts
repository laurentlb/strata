import { readFileSync } from "node:fs";
import { describeEvent, figureSummary } from "../src/analysis/describe";
import type { History } from "../src/core/types";
const h: History = JSON.parse(readFileSync(process.argv[2], "utf8"));
const e = h.events[Number(process.argv[3])];
console.log(describeEvent(h, e), JSON.stringify(e.causes));
for (const p of e.participants) if (p.kind === "figure") {
  const f = h.figures[p.id];
  console.log(" ", p.role, figureSummary(h, f), "father", f.fatherId, "mother", f.motherId);
}
for (const c of e.causes) console.log(" cause:", describeEvent(h, h.events[c]));
