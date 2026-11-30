// Write the history book of an existing run: tsx scripts/history-book.ts runs/s7
import { readFileSync, writeFileSync } from "node:fs";
import { historyMarkdown } from "../src/cli/run";
const dir = process.argv[2];
const t0 = Date.now();
const h = JSON.parse(readFileSync(`${dir}/history.json`, "utf8"));
const t1 = Date.now();
writeFileSync(`${dir}/history.md`, historyMarkdown(h));
console.error(`load ${t1 - t0} ms, book ${Date.now() - t1} ms`);
