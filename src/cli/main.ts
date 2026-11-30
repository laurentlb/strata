import { cmdAtlas } from "./atlas";
import { parseArgs } from "./common";
import { cmdCompare } from "./compare";
import { cmdEval } from "./eval";
import { cmdInspect } from "./inspect";
import { cmdRun } from "./run";
import { cmdStories } from "./stories";
import { cmdSweep } from "./sweep";

const USAGE = `strata <command> [options]

  run      [--seed N] [--years N] [--settlements N] [--households N] [--out DIR]
           Simulate one world → runs/seed-N/{history.json, stats.json, report.md}
  eval     [--seeds N] [--seed-start N] [--years N] [--update-baseline] [--strict]
           Multi-seed evaluation: invariants, determinism, plausibility targets,
           diff vs eval/baseline.json → runs/eval/latest.md
  compare  A B [--threshold PCT]
           Metric diff between two runs or evals
  inspect  [RUN_DIR] [--figure ID | --event ID | --year Y | --house ID |
                      --random N [--adults] [--pick SEED] | --busiest N | --bio ID,ID]
           Read lives and events (no option: overview)
  stories  [RUN_DIR] [--top N] [--type ARCHETYPE]   Sifted stories told as prose
  atlas    [--from RUN_DIR | --seed N --years Y ...] [--out DIR]   Build the static web Atlas
  sweep    --param KEY --values a,b,c | --variants "A:k=v,k=v;B:k=v"
           [--seeds N] [--metrics m1,m2]   Compare design variants
  (run/eval/sweep accept --set "section.key=value,..." to override tunables;
   every command accepts --setting NAME|PATH to use another content folder)
`;

const args = parseArgs(process.argv.slice(2));
// --setting NAME|PATH: use another content folder (names, cultures, rates) for every command.
if (typeof args.setting === "string") process.env.STRATA_SETTING = args.setting;
const cmd = args._.shift();
const commands: Record<string, (a: typeof args) => number> = {
  run: cmdRun,
  eval: cmdEval,
  compare: cmdCompare,
  inspect: cmdInspect,
  sweep: cmdSweep,
  stories: cmdStories,
  atlas: cmdAtlas,
};
if (!cmd || !commands[cmd]) {
  console.log(USAGE);
  process.exit(cmd ? 2 : 0);
}
process.exit(commands[cmd](args));
