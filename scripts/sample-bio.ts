// Print the biography of the first figure involved in an event of a given type.
import { readFileSync } from "node:fs";
import { Narrator, biography } from "../src/narrate/biography";
const [dir, type, role] = process.argv.slice(2);
const h = JSON.parse(readFileSync(`${dir}/history.json`, "utf8"));
const e = h.events.find((x: any) => x.type === type && x.participants.some((p: any) => p.role === role));
const id = e.participants.find((p: any) => p.role === role).id;
console.log(biography(new Narrator(h, false), id));
