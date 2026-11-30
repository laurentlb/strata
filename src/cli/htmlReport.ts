// Self-contained HTML eval report: per-decade charts (current vs baseline),
// death causes, plausibility targets, all metrics with deltas.
// Palette: dataviz reference palette (blue = current, gray dashed = baseline).

import type { EvalResult } from "./eval";

interface Target {
  min?: number;
  max?: number;
  why: string;
}

export function htmlReport(r: EvalResult, baseline: EvalResult | null, targets: Record<string, Target>, startYear: number): string {
  const data = { r, baseline, targets, startYear };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Strata eval — ${r.commit}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
.viz-root {
  color-scheme: light;
  --surface-0: #f4f3f0; --surface-1: #fcfcfb; --border: #e3e2dd;
  --text-primary: #0b0b0b; --text-secondary: #52514e; --text-muted: #7a7973;
  --grid: #ecebe7; --series-1: #2a78d6; --series-2: #eb6834; --baseline: #9a9993;
  --good: #0a7d32; --critical: #c42b2b; --warning: #a76a00;
}
@media (prefers-color-scheme: dark) {
  .viz-root {
    color-scheme: dark;
    --surface-0: #121211; --surface-1: #1a1a19; --border: #2e2e2c;
    --text-primary: #f0efec; --text-secondary: #c3c2b7; --text-muted: #8f8e86;
    --grid: #262624; --series-1: #3987e5; --series-2: #d95926; --baseline: #77766f;
    --good: #3fb763; --critical: #ef6b6b; --warning: #e0a030;
  }
}
* { box-sizing: border-box; }
body { margin: 0; }
.viz-root { background: var(--surface-0); color: var(--text-primary); font: 14px/1.45 system-ui, sans-serif; padding: 24px; min-height: 100vh; }
h1 { font-size: 20px; margin: 0 0 4px; }
h2 { font-size: 15px; margin: 28px 0 10px; }
.sub { color: var(--text-secondary); margin-bottom: 16px; }
.tiles { display: flex; gap: 12px; flex-wrap: wrap; }
.tile { background: var(--surface-1); border: 1px solid var(--border); border-radius: 8px; padding: 10px 14px; min-width: 150px; }
.tile .k { color: var(--text-secondary); font-size: 12px; }
.tile .v { font-size: 20px; font-weight: 600; }
.ok { color: var(--good); } .bad { color: var(--critical); } .warn { color: var(--warning); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 12px; }
.card { background: var(--surface-1); border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; position: relative; }
.card h3 { margin: 0 0 2px; font-size: 13px; }
.legend { display: flex; gap: 14px; font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; }
.sw { display: inline-block; width: 14px; height: 0; border-top: 2px solid; vertical-align: middle; margin-right: 5px; }
svg text { fill: var(--text-muted); font-size: 11px; }
.tip { position: absolute; pointer-events: none; background: var(--surface-1); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; font-size: 12px; box-shadow: 0 2px 8px rgba(0,0,0,.15); display: none; white-space: nowrap; }
table { border-collapse: collapse; width: 100%; background: var(--surface-1); border: 1px solid var(--border); border-radius: 8px; font-size: 13px; }
th, td { text-align: left; padding: 5px 10px; border-bottom: 1px solid var(--grid); }
th { color: var(--text-secondary); font-weight: 600; position: sticky; top: 0; background: var(--surface-1); }
td.num { text-align: right; font-variant-numeric: tabular-nums; }
.why { color: var(--text-secondary); }
input { background: var(--surface-1); color: var(--text-primary); border: 1px solid var(--border); border-radius: 6px; padding: 5px 8px; margin-bottom: 8px; width: 260px; }
</style></head>
<body><div class="viz-root">
<h1>Strata eval — ${r.config.seeds.length} seeds × ${r.config.years} years</h1>
<div class="sub">commit ${r.commit} · ${r.date.slice(0, 16).replace("T", " ")} · baseline: ${baseline ? `${baseline.commit} (${baseline.date.slice(0, 10)})` : "none"}</div>
<div class="tiles" id="tiles"></div>
<h2>Per decade (mean across seeds)</h2>
<div class="grid" id="charts"></div>
<h2>Death causes (% of deaths)</h2>
<div class="card" id="causes"></div>
<h2>Plausibility targets</h2>
<table id="targets"></table>
<h2>All metrics</h2>
<input id="filter" placeholder="Filter metrics…">
<table id="metrics"></table>
</div>
<script>
const D = ${JSON.stringify(data)};
const fmt = (x) => x === undefined || x === null || Number.isNaN(x) ? "—" : Number.isInteger(x) ? String(x) : Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2);
const el = (tag, attrs = {}, html = "") => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.innerHTML = html; return e; };
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

// Tiles
const tf = Object.entries(D.targets).filter(([m, t]) => { const v = D.r.aggregate[m]?.mean; return !(v !== undefined && (t.min === undefined || v >= t.min) && (t.max === undefined || v <= t.max)); }).length;
const nt = Object.keys(D.targets).length;
const tiles = [
  ["Invariants", D.r.violations.length === 0 ? "✓ OK" : "✗ " + D.r.violations.length, D.r.violations.length === 0 ? "ok" : "bad"],
  ["Determinism", D.r.deterministic ? "✓ OK" : "✗ failed", D.r.deterministic ? "ok" : "bad"],
  ["Targets", (nt - tf) + " / " + nt, tf === 0 ? "ok" : "warn"],
  ["Sim time / seed", (D.r.totalSimMs / D.r.config.seeds.length).toFixed(0) + " ms", ""],
];
for (const [k, v, c] of tiles) document.getElementById("tiles").append(el("div", { class: "tile" }, '<div class="k">' + k + '</div><div class="v ' + c + '">' + v + "</div>"));

// Line charts
function lineChart(name, cur, base) {
  const card = el("div", { class: "card" });
  card.append(el("h3", {}, name));
  card.append(el("div", { class: "legend" }, '<span><span class="sw" style="border-color:var(--series-1)"></span>this run</span>' + (base ? '<span><span class="sw" style="border-color:var(--baseline);border-top-style:dashed"></span>baseline</span>' : "")));
  const W = 360, H = 170, L = 44, R = 10, T = 8, B = 22;
  const svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: "100%" });
  const n = Math.max(cur.length, base ? base.length : 0);
  const all = cur.concat(base || []);
  const max = Math.max(1, ...all) * 1.05;
  const x = (i) => L + (i / Math.max(1, n - 1)) * (W - L - R);
  const y = (v) => T + (1 - v / max) * (H - T - B);
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    svg.append(svgEl("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "var(--grid)", "stroke-width": 1 }));
    const t = svgEl("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end" }); t.textContent = fmt(Math.round(v)); svg.append(t);
  }
  const step = Math.max(1, Math.ceil(n / 6));
  for (let i = 0; i < n; i += step) { const t = svgEl("text", { x: x(i), y: H - 6, "text-anchor": "middle" }); t.textContent = D.startYear + i * 10; svg.append(t); }
  const path = (xs) => xs.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + "," + y(v).toFixed(1)).join("");
  if (base) svg.append(svgEl("path", { d: path(base), fill: "none", stroke: "var(--baseline)", "stroke-width": 2, "stroke-dasharray": "4 3" }));
  svg.append(svgEl("path", { d: path(cur), fill: "none", stroke: "var(--series-1)", "stroke-width": 2, "stroke-linejoin": "round" }));
  const cross = svgEl("line", { y1: T, y2: H - B, stroke: "var(--text-muted)", "stroke-width": 1, visibility: "hidden" });
  const dot = svgEl("circle", { r: 4, fill: "var(--series-1)", stroke: "var(--surface-1)", "stroke-width": 2, visibility: "hidden" });
  svg.append(cross, dot);
  const tip = el("div", { class: "tip" });
  const hit = svgEl("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "transparent" });
  hit.addEventListener("mousemove", (ev) => {
    const box = svg.getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1))));
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    if (cur[i] !== undefined) { dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(cur[i])); dot.setAttribute("visibility", "visible"); }
    tip.innerHTML = "<b>" + (D.startYear + i * 10) + "</b><br>this run: " + fmt(cur[i]) + (base ? "<br>baseline: " + fmt(base[i]) : "");
    tip.style.display = "block";
    const cb = card.getBoundingClientRect();
    tip.style.left = Math.min(cb.width - 130, ev.clientX - cb.left + 12) + "px";
    tip.style.top = (ev.clientY - cb.top - 10) + "px";
  });
  hit.addEventListener("mouseleave", () => { cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); tip.style.display = "none"; });
  svg.append(hit);
  card.append(svg, tip);
  return card;
}
for (const [name, xs] of Object.entries(D.r.series)) document.getElementById("charts").append(lineChart(name, xs, D.baseline?.series?.[name]));

// Death causes: horizontal bars, baseline as a tick
(() => {
  const cur = D.r.distributions?.deathCausesPct || {};
  const base = D.baseline?.distributions?.deathCausesPct || null;
  const rows = Object.entries(cur).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map((r) => r[1]), ...(base ? Object.values(base) : []));
  const box = document.getElementById("causes");
  if (base) box.append(el("div", { class: "legend" }, '<span><span class="sw" style="border-color:var(--series-1);border-top-width:8px"></span>this run</span><span><span class="sw" style="border-color:var(--baseline)"></span>baseline (tick)</span>'));
  const W = 700, rowH = 22, L = 130, H = rows.length * rowH + 4;
  const svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", style: "max-width:" + W + "px" });
  rows.forEach(([k, v], i) => {
    const yy = i * rowH + 4, w = (v / max) * (W - L - 60);
    const t = svgEl("text", { x: L - 8, y: yy + 12, "text-anchor": "end" }); t.textContent = k; t.style.fill = "var(--text-secondary)"; svg.append(t);
    const bar = svgEl("rect", { x: L, y: yy + 2, width: Math.max(1, w), height: 12, rx: 3, fill: "var(--series-1)" });
    const ti = svgEl("title", {}); ti.textContent = k + ": " + fmt(v) + "%" + (base ? " (baseline " + fmt(base[k] ?? 0) + "%)" : ""); bar.append(ti); svg.append(bar);
    if (base && base[k] !== undefined) { const bx = L + (base[k] / max) * (W - L - 60); svg.append(svgEl("line", { x1: bx, x2: bx, y1: yy, y2: yy + 16, stroke: "var(--baseline)", "stroke-width": 2 })); }
    const vl = svgEl("text", { x: L + w + 6, y: yy + 12 }); vl.textContent = fmt(v) + "%"; svg.append(vl);
  });
  box.append(svg);
})();

// Targets table
(() => {
  const t = document.getElementById("targets");
  t.innerHTML = "<tr><th>status</th><th>metric</th><th>mean</th><th>seed range</th><th>target</th><th>why</th></tr>";
  for (const [m, tg] of Object.entries(D.targets)) {
    const a = D.r.aggregate[m]; const v = a?.mean;
    const ok = v !== undefined && (tg.min === undefined || v >= tg.min) && (tg.max === undefined || v <= tg.max);
    t.append(el("tr", {}, '<td class="' + (ok ? "ok" : "bad") + '">' + (ok ? "✓ ok" : "✗ out") + "</td><td>" + m + '</td><td class="num">' + fmt(v) + '</td><td class="num">' + (a ? fmt(a.min) + "–" + fmt(a.max) : "—") + '</td><td class="num">' + fmt(tg.min) + "–" + fmt(tg.max) + '</td><td class="why">' + tg.why + "</td>"));
  }
})();

// Metrics table
function renderMetrics(q) {
  const t = document.getElementById("metrics");
  t.innerHTML = "<tr><th>metric</th><th>mean</th><th>range</th><th>baseline</th><th>Δ</th></tr>";
  for (const [m, a] of Object.entries(D.r.aggregate)) {
    if (q && !m.includes(q)) continue;
    const b = D.baseline?.aggregate?.[m];
    let delta = "", cls = "";
    if (b) {
      const d = a.mean - b.mean; const pct = b.mean !== 0 ? (100 * d) / Math.abs(b.mean) : d === 0 ? 0 : Infinity;
      delta = d === 0 ? "=" : (d > 0 ? "+" : "") + fmt(d) + " (" + (pct > 0 ? "+" : "") + fmt(pct) + "%)";
      if (Math.abs(pct) >= 10 && !m.startsWith("perf.")) { cls = "warn"; delta = "⚠ " + delta; }
    } else if (D.baseline) delta = "new";
    t.append(el("tr", {}, "<td>" + m + '</td><td class="num">' + fmt(a.mean) + '</td><td class="num">' + fmt(a.min) + "–" + fmt(a.max) + '</td><td class="num">' + (b ? fmt(b.mean) : "") + '</td><td class="num ' + cls + '">' + delta + "</td>"));
  }
}
renderMetrics("");
document.getElementById("filter").addEventListener("input", (e) => renderMetrics(e.target.value));
</script></body></html>
`;
}
