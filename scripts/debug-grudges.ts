// Debug: trace grudge creation and fate.
import { loadContent } from "../src/cli/common";
import { World } from "../src/core/world";
const orig = World.prototype.addGrudge;
let created = 0, rejected = 0;
const holders: { adultMale: number; female: number; minor: number } = { adultMale: 0, female: 0, minor: 0 };
World.prototype.addGrudge = function (holder, g) {
  if (holder === g.target || !this.isActive(holder)) { rejected++; return; }
  created++;
  const f = this.figures[holder];
  const age = Math.floor((this.events[this.events.length - 1].tick - f.birthTick) / 12);
  if (f.sex === "F") holders.female++; else if (age < 16) holders.minor++; else holders.adultMale++;
  return orig.call(this, holder, g);
};
const { simulate } = await import("../src/core/sim");
const { DEFAULT_CONFIG } = await import("../src/core/types");
const h = simulate({ ...DEFAULT_CONFIG, seed: 1 }, loadContent());
console.log({ created, rejected, holders, vengeance: h.events.filter((e) => e.type === "vengeance").length });
