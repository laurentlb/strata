import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Content, DEFAULT_CONFIG, History, SimConfig } from "../core/types";

export const ROOT = join(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");

/** Content of a setting: a folder name under content/, or a path to a folder with the same files. */
export function loadContent(setting = (process.env.STRATA_SETTING ?? "medieval")): Content {
  const dir = /[\/]/.test(setting) ? setting : join(ROOT, "content", setting);
  return {
    names: JSON.parse(readFileSync(join(dir, "names.json"), "utf8")),
    demography: JSON.parse(readFileSync(join(dir, "demography.json"), "utf8")),
    houses: JSON.parse(readFileSync(join(dir, "houses.json"), "utf8")),
    drama: JSON.parse(readFileSync(join(dir, "drama.json"), "utf8")),
    social: JSON.parse(readFileSync(join(dir, "social.json"), "utf8")),
    legends: JSON.parse(readFileSync(join(dir, "legends.json"), "utf8")),
    love: JSON.parse(readFileSync(join(dir, "love.json"), "utf8")),
    economy: JSON.parse(readFileSync(join(dir, "economy.json"), "utf8")),
    cultures: JSON.parse(readFileSync(join(dir, "cultures.json"), "utf8")),
    artifacts: JSON.parse(readFileSync(join(dir, "artifacts.json"), "utf8")),
    women: JSON.parse(readFileSync(join(dir, "women.json"), "utf8")),
    politics: JSON.parse(readFileSync(join(dir, "politics.json"), "utf8")),
  };
}

/** Minimal --key value / --flag parser. Positional args go to `_`. */
export function parseArgs(argv: string[]): { _: string[]; [k: string]: string | string[] | boolean } {
  const out: { _: string[]; [k: string]: string | string[] | boolean } = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        out[key] = next;
        i++;
      } else out[key] = true;
    } else out._.push(a);
  }
  return out;
}

export function num(v: unknown, dflt: number): number {
  return typeof v === "string" ? Number(v) : dflt;
}

export function configFromArgs(args: Record<string, unknown>): SimConfig {
  return {
    ...DEFAULT_CONFIG,
    seed: num(args.seed, DEFAULT_CONFIG.seed),
    years: num(args.years, DEFAULT_CONFIG.years),
    settlementCount: num(args.settlements, DEFAULT_CONFIG.settlementCount),
    foundingHouseholds: num(args.households, DEFAULT_CONFIG.foundingHouseholds),
    overrides: parseOverrides(args.set),
  };
}

/** --set "houses.fadePctPerYear=20,houses.cadetPct=5" → overrides map. */
export function parseOverrides(v: unknown): Record<string, number> | undefined {
  if (typeof v !== "string") return undefined;
  const out: Record<string, number> = {};
  for (const part of v.split(",")) {
    const [k, val] = part.split("=");
    if (!k || val === undefined || Number.isNaN(Number(val))) throw new Error(`bad --set entry: ${part}`);
    out[k.trim()] = Number(val);
  }
  return out;
}

export function writeJson(path: string, data: unknown, pretty = true): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, pretty ? 1 : undefined) + "\n");
}

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

export function hashHistory(h: History): string {
  return createHash("sha256").update(JSON.stringify(h)).digest("hex").slice(0, 16);
}

export function fmt(x: number | undefined): string {
  if (x === undefined || Number.isNaN(x)) return "—";
  if (Number.isInteger(x)) return String(x);
  return Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2);
}

const BARS = "▁▂▃▄▅▆▇█";
export function sparkline(xs: number[]): string {
  const max = Math.max(...xs);
  const min = Math.min(0, ...xs);
  if (max === min) return BARS[0].repeat(xs.length);
  return xs.map((x) => BARS[Math.round(((x - min) / (max - min)) * (BARS.length - 1))]).join("");
}

export function table(headers: string[], rows: string[][]): string {
  const lines = [`| ${headers.join(" | ")} |`, `|${headers.map(() => "---").join("|")}|`];
  for (const r of rows) lines.push(`| ${r.join(" | ")} |`);
  return lines.join("\n");
}
