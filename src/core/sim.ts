// Simulation entry point. Pure: (config, content) -> History. No I/O.

import { births, deaths, marriages, wed } from "./systems/demography";
import { assignEpithets } from "./systems/epithets";
import { setupRegalia, yearlyArtifacts } from "./systems/artifacts";
import { recordWealth, setupEconomy, setupHouses, yearlyEconomy } from "./systems/economy";
import { love } from "./systems/love";
import { recordVillages, yearlyVillages } from "./systems/villages";
import { exportGoals, yearlyGoals } from "./systems/goals";
import { exportSecrets } from "./systems/intrigue";
import { monthlyIntrigue, yearlyIntrigue } from "./systems/intrigue";
import { politics } from "./systems/politics";
import { disasters, recordPopulation } from "./systems/disasters";
import { generateGeography } from "./systems/geography";
import { drama } from "./systems/drama";
import { createHousehold, yearlyHouses } from "./systems/houses";
import { yearlyLegends } from "./systems/legends";
import { yearlySites } from "./systems/sites";
import { social } from "./systems/social";
import { setupTitles } from "./systems/titles";
import { warSystem } from "./systems/war";
import { Content, GENERATOR_VERSION, History, SCHEMA_VERSION, SimConfig, TICKS_PER_YEAR } from "./types";
import { World } from "./world";

/** Applies "section.key": value overrides to a deep copy of the content (for experiments). */
export function applyOverrides(content: Content, overrides: Record<string, number> | undefined): Content {
  if (!overrides) return content;
  const c = JSON.parse(JSON.stringify(content)) as Record<string, unknown>;
  for (const [path, value] of Object.entries(overrides)) {
    const parts = path.split(".");
    let obj = c as Record<string, unknown>;
    for (const p of parts.slice(0, -1)) {
      if (typeof obj[p] !== "object" || obj[p] === null) throw new Error(`override: bad path ${path}`);
      obj = obj[p] as Record<string, unknown>;
    }
    const last = parts[parts.length - 1];
    if (typeof obj[last] !== "number") throw new Error(`override: ${path} is not a numeric tunable`);
    obj[last] = value;
  }
  return c as unknown as Content;
}

export function simulate(config: SimConfig, baseContent: Content): History {
  const content = applyOverrides(baseContent, config.overrides);
  const w = new World(config, content);
  generateGeography(w);
  const founderRng = w.rng("founders");
  for (let h = 0; h < config.foundingHouseholds; h++) {
    // Founders settle in proportion to land capacity.
    const total = w.settlements.reduce((a, s) => a + s.capacity, 0);
    let r = founderRng.int(Math.max(1, total));
    let sid = 0;
    while (sid < w.settlements.length - 1 && r >= w.settlements[sid].capacity) r -= w.settlements[sid++].capacity;
    createHousehold(w, 0, sid, "founder", []);
  }
  setupEconomy(w);
  setupTitles(w, 0);
  setupHouses(w);
  setupRegalia(w, 0);
  const endTick = config.years * TICKS_PER_YEAR;
  recordPopulation(w, 0);
  recordVillages(w, 0);
  recordWealth(w, 0);
  for (let tick = 1; tick <= endTick; tick++) {
    disasters(w, tick);
    deaths(w, tick);
    marriages(w, tick);
    births(w, tick);
    social(w, tick);
    love(w, tick, (a, b, causes, data) => void wed(w, tick, a, b, causes, data));
    drama(w, tick);
    monthlyIntrigue(w, tick);
    yearlyIntrigue(w, tick);
    yearlyGoals(w, tick);
    warSystem(w, tick);
    politics(w, tick, (a, b, causes, data) => wed(w, tick, a, b, causes, data));
    yearlyHouses(w, tick);
    yearlySites(w, tick);
    yearlyLegends(w, tick);
    yearlyVillages(w, tick);
    yearlyEconomy(w, tick);
    yearlyArtifacts(w, tick);
    recordWealth(w, tick);
    recordPopulation(w, tick);
    recordVillages(w, tick);
    if (tick % TICKS_PER_YEAR === 0) w.active = w.active.filter((id) => w.isActive(id));
  }
  assignEpithets(w);
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: { generator: "strata", generatorVersion: GENERATOR_VERSION, config, ticksPerYear: TICKS_PER_YEAR, endTick },
    terrain: w.terrain,
    cultures: w.content.cultures.map((c, id) => ({ id, name: c.name, adjective: c.adjective, law: c.law })),
    settlements: w.settlements,
    villages: w.villages,
    routes: w.routes,
    houses: w.houses,
    titles: w.titles,
    sites: w.sites,
    legends: w.legends,
    artifacts: w.artifacts,
    figures: w.figures,
    events: w.events,
    secrets: exportSecrets(w),
    goals: exportGoals(w),
  };
}
