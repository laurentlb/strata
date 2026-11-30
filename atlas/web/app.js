// Strata Atlas — static client. Loads small files up front, everything else in chunks on demand.

const BUILD = "__BUILD__"; // replaced at build time: busts browser caches after a redeploy
const $ = (sel) => document.querySelector(sel);
const content = $("#content");
const cache = new Map();
function load(path) {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch("data/" + path + "?v=" + BUILD).then((r) => {
        if (!r.ok) throw new Error(`${path}: ${r.status}`);
        return r.json();
      }),
    );
  }
  return cache.get(path);
}

const S = { world: null, index: null, year: 0, highlight: [], path: [], dig: false, mode: "realms" };
const CULTURE_INKS = ["#8a5a2b", "#3d6d9e", "#4f7f3a", "#a8434f", "#7a5c99", "#c08a1e"];
const REALM_INKS = ["#9b2d20", "#2c4a7a", "#3f6b3a", "#b07a1c", "#6b3f7a", "#2f7470", "#7a4a2a", "#4a4a4a", "#a0522d", "#556b2f"];
const ARCH = {
  blood_feud: "Blood feud", tragic_misunderstanding: "Tragic misunderstanding", hidden_crime: "Unsolved murder",
  usurpation: "Usurpation", war: "War", rise_and_fall: "Rise and fall", hidden_parentage: "Secret blood", betrayal: "Betrayal",
  fortune: "Fortune", ruin: "Ruin",
  forbidden_love: "Forbidden love", lost_love: "Lost love", rebellion: "Rebellion", scheming_mother: "A mother's crime", queen: "Women in power",
};
const TRAITS = [["ambition", "content", "ambitious"], ["vengefulness", "forgiving", "vengeful"], ["greed", "generous", "greedy"], ["boldness", "cautious", "bold"], ["piety", "worldly", "pious"], ["honesty", "deceitful", "honest"]];
const TRAIT_SIGN = [1, 1, 1, 1, 1, 1];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function figName(id) {
  const r = S.index[id];
  return r ? `${r[0]} ${S.world.houses[r[1]].name}${r[6] ? " " + r[6] : ""}` : "?";
}
function lifespan(id) {
  const r = S.index[id];
  return `${r[2]}–${r[3] ?? (r[5] & 8 ? "?" : "")}`;
}
const figLink = (id) => `<a href="#/figure/${id}">${esc(figName(id))}</a>`;
const houseLink = (id) => `<a href="#/house/${id}">House ${esc(S.world.houses[id].name)}</a>`;
const placeLink = (id) => `<a href="#/place/${id}">${esc(S.world.settlements[id].name)}</a>`;
const villageLink = (id) => `<a href="#/village/${id}">${esc(S.world.villages[id].name)}</a>`;
/** Is a village inhabited in a year? "settled" | "ruin" | null (not yet founded). */
function villageAt(v, year) {
  if (!v.periods.length || year < v.periods[0][0]) return null;
  for (const [a, b] of v.periods) if (year >= a && (b === null || year < b)) return "settled";
  return "ruin";
}
const siteLink = (id) => `<a href="#/site/${id}">${esc(S.world.sites[id].name)}</a>`;

/** Text markup → HTML: {{f:ID|Name}}, {{s:ID|Name}}, {{h:ID|Name}}, [[secret]]. */
function markup(text) {
  let html = esc(text);
  html = html.replace(/\{\{([fshavt]):(\d+)\|([^}]*)\}\}/g, (_m, k, id, name) => {
    const route = { f: "figure", s: "place", h: "house", a: "artifact", v: "village", t: "story" }[k];
    return `<a href="#/${route}/${id}">${name}</a>`;
  });
  html = html.replace(/\[\[(.+?)\]\](?!\])/g, (_m, inner) => `<span class="secret${S.dig ? " revealed" : ""}">${inner}</span>`);
  return html;
}
function prose(text) {
  return `<div class="prose">${text.split(/\n\n+/).filter((p) => p.trim()).map((p) => `<p>${markup(p)}</p>`).join("")}</div>`;
}
function holderAt(holders, year) {
  let h = null;
  for (const [fig, from] of holders) if (from <= year) h = fig;
  return h;
}
function realmAt(sid, year) {
  const l = S.world.lordships[sid];
  let r = null;
  for (const [realmId, from] of l.lieges) if (from <= year) r = realmId;
  return r;
}
const realmIndex = (realmId) => S.world.realms.findIndex((r) => r.id === realmId);
function cultureAt(s, year) {
  const d = Math.max(0, Math.min(s.cult.length - 1, Math.floor((year - S.world.meta.startYear) / 10)));
  return s.cult[d];
}
function popAt(s, year) {
  const d = Math.max(0, Math.min(s.pop.length - 1, Math.floor((year - S.world.meta.startYear) / 10)));
  return s.pop[d];
}
async function figure(id) {
  const c = await load(`fig/${Math.floor(id / S.world.meta.figChunk)}.json`);
  return c[id % S.world.meta.figChunk];
}
async function event(id) {
  const c = await load(`ev/${Math.floor(id / S.world.meta.evChunk)}.json`);
  return c[id % S.world.meta.evChunk];
}
const events = (ids) => Promise.all(ids.map(event));
const uniq = (xs) => [...new Set(xs)];
const small = () => window.matchMedia("(max-width: 900px)").matches;
function setView(opts) {
  S.highlight = opts.highlight ?? [];
  S.highlightVillage = opts.village ?? null;
  S.path = opts.path ?? [];
  focusOn(S.highlight);
  if (opts.year !== undefined) setYear(opts.year);
  else drawMap();
}

// ---------- map ----------
const canvas = $("#map");
const ctx = canvas.getContext("2d");
let terrainImg = null;
let view = { scale: 1, ox: 0, oy: 0 };

function buildTerrain() {
  const t = S.world.terrain;
  const dec = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  const biome = dec(t.biome);
  const elev = dec(t.elev);
  const river = dec(t.river);
  const off = document.createElement("canvas");
  off.width = t.w;
  off.height = t.h;
  const g = off.getContext("2d");
  const img = g.createImageData(t.w, t.h);
  const COL = { 0: [176, 196, 190], 1: [233, 221, 182], 2: [186, 192, 146], 3: [214, 194, 146], 4: [170, 152, 124] };
  for (let i = 0; i < t.w * t.h; i++) {
    let [r, gg, b] = COL[biome[i]];
    const e = elev[i];
    const shade = biome[i] === 0 ? (e - 60) * 0.25 : (e - 140) * 0.18;
    r += shade; gg += shade; b += shade;
    if (river[i] && biome[i] !== 0) [r, gg, b] = [128, 160, 168];
    // Coast line darkening.
    if (biome[i] === 0) {
      const x = i % t.w, y = (i / t.w) | 0;
      const land = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nx = x + dx, ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < t.w && ny < t.h && biome[ny * t.w + nx] !== 0;
      });
      if (land) [r, gg, b] = [140, 158, 150];
    }
    const grain = ((i * 2654435761) >>> 24) / 255 - 0.5;
    img.data[i * 4] = r + grain * 8;
    img.data[i * 4 + 1] = gg + grain * 8;
    img.data[i * 4 + 2] = b + grain * 6;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  terrainImg = off;
}

const Z = { k: 1, cx: null, cy: null }; // zoom factor and center (map units)
const mapwrap = $("#mapwrap");

function resizeMap() {
  // The canvas is absolutely positioned: its pixel size never feeds back into the layout.
  const r = mapwrap.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(r.width * dpr));
  canvas.height = Math.max(1, Math.round(r.height * dpr));
  drawMap();
}

function mapSize() {
  const t = S.world.terrain;
  return t.w * t.cell;
}

function clampView() {
  const size = mapSize();
  Z.k = Math.max(1, Math.min(8, Z.k));
  if (Z.cx === null) [Z.cx, Z.cy] = [size / 2, size / 2];
  const half = size / 2 / Z.k;
  Z.cx = Math.max(half, Math.min(size - half, Z.cx));
  Z.cy = Math.max(half, Math.min(size - half, Z.cy));
}

/** Center the map on some settlements (only when zoomed in; at full view everything is visible). */
function focusOn(sids) {
  if (Z.k <= 1.01 || !sids.length) return;
  const ss = S.world.settlements;
  Z.cx = sids.reduce((a, s) => a + ss[s].x, 0) / sids.length;
  Z.cy = sids.reduce((a, s) => a + ss[s].y, 0) / sids.length;
}

function drawMap() {
  if (!S.world || !terrainImg) return;
  clampView();
  const size = mapSize();
  const W = canvas.width, H = canvas.height;
  const dpr = window.devicePixelRatio || 1;
  const scale = (Math.min(W, H) / size) * Z.k;
  view = { scale, ox: W / 2 - Z.cx * scale, oy: H / 2 - Z.cy * scale };
  const P = (x, y) => [view.ox + x * scale, view.oy + y * scale];
  ctx.fillStyle = "#b0c4be";
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = Z.k < 3;
  ctx.drawImage(terrainImg, view.ox, view.oy, size * scale, size * scale);
  const year = S.year;
  const ss = S.world.settlements;
  const small = W / dpr < 600; // phones: bigger type, fewer labels
  const fontPx = (small ? 12 : 11) * dpr;
  // Routes.
  ctx.lineWidth = 1.2 * dpr;
  for (const [a, b, sea] of S.world.routes) {
    ctx.strokeStyle = sea ? "rgba(60,90,110,0.45)" : "rgba(110,80,50,0.5)";
    ctx.setLineDash(sea ? [2 * dpr, 4 * dpr] : [5 * dpr, 3 * dpr]);
    ctx.beginPath();
    ctx.moveTo(...P(ss[a].x, ss[a].y));
    ctx.lineTo(...P(ss[b].x, ss[b].y));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Life path / story path.
  if (S.path.length > 1) {
    ctx.strokeStyle = "rgba(140,47,28,0.85)";
    ctx.lineWidth = 2.5 * dpr;
    ctx.beginPath();
    S.path.forEach((sid, i) => (i ? ctx.lineTo(...P(ss[sid].x, ss[sid].y)) : ctx.moveTo(...P(ss[sid].x, ss[sid].y))));
    ctx.stroke();
  }
  // Villages: small dots while inhabited, a cross once deserted.
  if (S.world.villages && (!small || Z.k >= 1.6)) {
    const vk = Math.max(0.8, Math.min(1.8, Math.sqrt(Z.k)));
    for (const v of S.world.villages) {
      const st = villageAt(v, year);
      if (!st) continue;
      const [x, y] = P(v.x, v.y);
      if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
      const ink = S.mode === "cultures" ? cultureColor(cultureAt(ss[v.t], year)) : realmColor(realmAt(v.t, year));
      const hl = S.highlightVillage === v.id;
      if (st === "settled") {
        ctx.beginPath();
        ctx.arc(x, y, (hl ? 3.2 : 1.9) * dpr * vk, 0, Math.PI * 2);
        ctx.fillStyle = ink;
        ctx.fill();
        ctx.strokeStyle = "rgba(43,33,24,0.55)";
        ctx.lineWidth = 0.8 * dpr;
        ctx.stroke();
      } else {
        const d = (hl ? 3.5 : 2.2) * dpr * vk;
        ctx.strokeStyle = hl ? "#8c2f1c" : "rgba(70,50,35,0.6)";
        ctx.lineWidth = (hl ? 2 : 1.2) * dpr;
        ctx.beginPath();
        ctx.moveTo(x - d, y - d);
        ctx.lineTo(x + d, y + d);
        ctx.moveTo(x + d, y - d);
        ctx.lineTo(x - d, y + d);
        ctx.stroke();
      }
      if (hl) {
        ctx.beginPath();
        ctx.arc(x, y, 8 * dpr, 0, Math.PI * 2);
        ctx.strokeStyle = "#8c2f1c";
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();
      }
      if (Z.k >= 3.5 || hl) {
        ctx.font = `italic ${fontPx * 0.9}px Georgia, serif`;
        ctx.lineJoin = "round";
        ctx.lineWidth = 3 * dpr;
        ctx.strokeStyle = "rgba(243,234,211,0.9)";
        ctx.strokeText(v.name, x, y - 5 * dpr);
        ctx.fillStyle = st === "ruin" ? "rgba(70,50,35,0.75)" : "#4a3a2c";
        ctx.fillText(v.name, x, y - 5 * dpr);
      }
    }
  }
  // Dot sizes follow the zoom (gently), so a zoomed map is not a cluster of blobs.
  const dotK = Math.max(0.6, Math.min(1.6, ((Math.min(W, H) / dpr) / 520) * Math.sqrt(Z.k)));
  const radius = (s) => (2.2 + Math.sqrt(popAt(s, year)) / 16) * dpr * dotK;
  // Sites standing this year (only when there is room).
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (!small || Z.k >= 2) {
    ctx.font = `${fontPx}px Georgia, serif`;
    const siteCount = new Map();
    for (const s of S.world.sites) {
      if (s.founded > year) continue;
      const ruined = s.ruined !== null && s.ruined <= year;
      const glyph = s.kind === "castle" ? (ruined ? "⌂" : "♜") : s.kind === "abbey" ? "✠" : s.kind === "convent" ? "✝" : s.kind === "battlefield" ? "⚔" : null;
      if (!glyph) continue;
      const k = siteCount.get(s.s) ?? 0;
      siteCount.set(s.s, k + 1);
      const [x, y] = P(ss[s.s].x, ss[s.s].y);
      ctx.fillStyle = ruined ? "rgba(90,70,50,0.5)" : "rgba(60,40,25,0.85)";
      ctx.fillText(glyph, x + (k - 0.5) * 12 * dpr, y - radius(ss[s.s]) - 4 * dpr);
    }
  }
  // Settlements, biggest first; labels skip if they would overlap (more fit as you zoom in).
  const labelBoxes = [];
  // Label priority and position must not depend on the year, or names flicker as the slider moves:
  // rank by a fixed importance (capitals ever, then land capacity), place below the largest the dot ever gets.
  const seats = new Set(S.world.realms.map((r) => r.seat));
  const importance = (s) => (seats.has(s.id) ? 1e9 : 0) + s.cap;
  const order = ss.slice().sort((a, b) => (S.highlight.includes(b.id) ? 1 : 0) - (S.highlight.includes(a.id) ? 1 : 0) || importance(b) - importance(a) || a.id - b.id);
  const maxRadius = (s) => (2.2 + Math.sqrt(Math.max(...s.pop)) / 16) * dpr * dotK;
  const dots = [];
  for (const s of order) {
    const [x, y] = P(s.x, s.y);
    if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
    const r = radius(s);
    const ri = realmIndex(realmAt(s.id, year));
    const ink =
      S.mode === "cultures"
        ? cultureColor(cultureAt(s, year))
        : realmColor(realmAt(s.id, year));
    ctx.beginPath();
    ctx.arc(x, y, r + 2.5 * dpr, 0, Math.PI * 2);
    ctx.fillStyle = ink + "55";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
    const isSeat = S.world.realms.some((rl) => rl.seat === s.id);
    if (isSeat) {
      ctx.strokeStyle = "#2b2118";
      ctx.lineWidth = 1.5 * dpr;
      ctx.stroke();
    }
    if (S.highlight.includes(s.id)) {
      ctx.beginPath();
      ctx.arc(x, y, r + 7 * dpr, 0, Math.PI * 2);
      ctx.strokeStyle = "#8c2f1c";
      ctx.lineWidth = 2.5 * dpr;
      ctx.stroke();
    }
    dots.push([s, x, y, maxRadius(s), isSeat]);
  }
  for (const [s, x, y, r, isSeat] of dots) {
    ctx.font = `${isSeat ? "bold " : ""}${fontPx * (isSeat ? 1.1 : 1)}px Georgia, serif`;
    const tw = ctx.measureText(s.name).width;
    const box = [x - tw / 2 - 3, y + r + 1 * dpr, x + tw / 2 + 3, y + r + fontPx + 3 * dpr];
    const hit = labelBoxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
    if (hit && !S.highlight.includes(s.id)) continue;
    labelBoxes.push(box);
    // A parchment halo keeps names readable over terrain and routes.
    ctx.lineJoin = "round";
    ctx.lineWidth = 3 * dpr;
    ctx.strokeStyle = "rgba(243,234,211,0.92)";
    ctx.strokeText(s.name, x, y + r + fontPx);
    ctx.fillStyle = "#2b2118";
    ctx.fillText(s.name, x, y + r + fontPx);
  }
}

function canvasPoint(ev) {
  const r = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  return [(ev.clientX - r.left) * dpr, (ev.clientY - r.top) * dpr];
}

function nearestSettlement(ev, touch = false) {
  const [mx, my] = canvasPoint(ev);
  const dpr = window.devicePixelRatio || 1;
  let best = null, bd = (touch ? 28 : 18) * dpr;
  for (const s of S.world.settlements) {
    const x = view.ox + s.x * view.scale, y = view.oy + s.y * view.scale;
    const d = Math.hypot(x - mx, y - my);
    if (d < bd) [best, bd] = [s, d];
  }
  return best;
}

/** Zoom by a factor around a canvas point (keeps that point under the finger/cursor). */
function zoomAt(px, py, factor) {
  const before = [(px - view.ox) / view.scale, (py - view.oy) / view.scale];
  Z.k = Math.max(1, Math.min(8, Z.k * factor));
  const size = mapSize();
  const scale = (Math.min(canvas.width, canvas.height) / size) * Z.k;
  Z.cx = before[0] - (px - canvas.width / 2) / scale;
  Z.cy = before[1] - (py - canvas.height / 2) / scale;
  drawMap();
}

function showTip(s, ev) {
  const tip = $("#maptip");
  if (!s) return (tip.style.display = "none");
  const lord = holderAt(S.world.lordships[s.id].holders, S.year);
  const realm = S.world.realms.find((r) => r.id === realmAt(s.id, S.year));
  tip.innerHTML = `<b>${esc(s.name)}</b> · ~${popAt(s, S.year)} souls<br>${realm ? esc(realm.name) : ""}${lord !== null ? `<br>Lord: ${esc(figName(lord))}` : ""}`;
  const r = canvas.getBoundingClientRect();
  tip.style.left = Math.max(4, Math.min(r.width - 210, ev.clientX - r.left + 14)) + "px";
  tip.style.top = Math.min(r.height - 70, ev.clientY - r.top + 10) + "px";
  tip.style.display = "block";
}

// Pointer gestures: drag to pan, pinch or wheel to zoom, tap to open a place, double-tap to zoom.
const pointers = new Map();
let gesture = null;
let lastTap = 0;
canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, t0: performance.now() });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { pinch: Math.hypot(a.x - b.x, a.y - b.y), k: Z.k };
  }
});
canvas.addEventListener("pointermove", (ev) => {
  const p = pointers.get(ev.pointerId);
  if (!p) {
    if (ev.pointerType === "mouse") showTip(S.world && nearestSettlement(ev), ev);
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
  p.x = ev.clientX;
  p.y = ev.clientY;
  if (pointers.size === 2 && gesture) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const r = canvas.getBoundingClientRect();
    const mid = [((a.x + b.x) / 2 - r.left) * dpr, ((a.y + b.y) / 2 - r.top) * dpr];
    zoomAt(mid[0], mid[1], (gesture.k * (d / gesture.pinch)) / Z.k);
  } else if (pointers.size === 1 && Z.k > 1) {
    Z.cx -= (dx * dpr) / view.scale;
    Z.cy -= (dy * dpr) / view.scale;
    drawMap();
  }
});
function endPointer(ev) {
  const p = pointers.get(ev.pointerId);
  pointers.delete(ev.pointerId);
  if (pointers.size < 2) gesture = null;
  if (!p || pointers.size > 0) return;
  const moved = Math.hypot(ev.clientX - p.x0, ev.clientY - p.y0);
  if (moved > 8 || performance.now() - p.t0 > 600) return;
  const now = performance.now();
  const touch = ev.pointerType !== "mouse";
  if (touch && now - lastTap < 300) {
    // Double tap: zoom in here.
    lastTap = 0;
    const [px, py] = canvasPoint(ev);
    zoomAt(px, py, 2);
    return;
  }
  lastTap = now;
  const s = nearestSettlement(ev, touch);
  if (!s) return;
  if (touch) {
    // On touch screens, wait a moment so a double tap can zoom instead.
    setTimeout(() => {
      if (lastTap === now) location.hash = `#/place/${s.id}`;
    }, 300);
  } else location.hash = `#/place/${s.id}`;
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", (ev) => {
  pointers.delete(ev.pointerId);
  gesture = null;
});
canvas.addEventListener("wheel", (ev) => {
  ev.preventDefault();
  const [px, py] = canvasPoint(ev);
  zoomAt(px, py, ev.deltaY < 0 ? 1.25 : 0.8);
}, { passive: false });
canvas.addEventListener("mouseleave", () => ($("#maptip").style.display = "none"));
$("#zin").addEventListener("click", () => zoomAt(canvas.width / 2, canvas.height / 2, 1.6));
$("#zout").addEventListener("click", () => zoomAt(canvas.width / 2, canvas.height / 2, 1 / 1.6));
$("#mapmode").addEventListener("click", () => {
  S.mode = S.mode === "realms" ? "cultures" : "realms";
  setYear(S.year);
});
$("#zfit").addEventListener("click", () => {
  Z.k = 1;
  Z.cx = Z.cy = null;
  drawMap();
});

// ---------- timeline ----------
const yearInput = $("#year");
function setYear(y) {
  S.year = Math.max(S.world.meta.startYear, Math.min(S.world.meta.endYear, y));
  yearInput.value = S.year;
  $("#yearlabel").textContent = `Anno ${S.year}`;
  document.querySelectorAll(".chart").forEach((c) => c._placeNow && c._placeNow());
  document.querySelectorAll(".mind li").forEach((li) => li.classList.toggle("now", S.year >= +li.dataset.a && S.year <= +li.dataset.b));
  const key = S.mode === "cultures"
    ? S.world.cultures
        .map((c) => {
          const towns = S.world.settlements.filter((s) => cultureAt(s, S.year) === c.id).length;
          return towns ? `<span class="sw" style="background:${cultureColor(c.id)}"></span>${esc(c.name)} <span class="muted kname">(${towns} towns)</span>` : "";
        })
        .join("")
    : S.world.realms
    .map((r, i) => {
      const owned = S.world.lordships.some((l) => realmAt(l.id, S.year) === r.id);
      if (!owned) return "";
      const k = holderAt(r.holders, S.year);
      return `<span class="sw" style="background:${realmColor(r.id)}"></span>${esc(r.name.replace("Kingdom of ", ""))}${k !== null ? ` <span class="muted kname">(${esc(figName(k))})</span>` : ""}`;
    })
    .join("");
  $("#realmkey").innerHTML = key;
  drawMap();
}
yearInput.addEventListener("input", () => setYear(Number(yearInput.value)));
function drawDensity() {
  const c = $("#density");
  const dpr = window.devicePixelRatio || 1;
  const r = c.getBoundingClientRect();
  c.width = r.width * dpr;
  c.height = r.height * dpr;
  const g = c.getContext("2d");
  const d = S.world.density;
  const max = Math.max(1, ...d);
  const w = c.width / d.length;
  g.fillStyle = "rgba(140,47,28,0.55)";
  d.forEach((v, i) => {
    const h = (v / max) * (c.height - 2);
    g.fillRect(i * w + 1, c.height - h, Math.max(1, w - 2), h);
  });
}

// ---------- pages ----------
async function pageHome() {
  const stories = await load("stories.json");
  const legends = await load("legends.json");
  const m = S.world.meta;
  setView({ highlight: [], year: S.year || m.endYear });
  const great = S.world.houses
    .map((h) => ({ h, n: h.heads.length }))
    .filter((x) => x.n >= 3)
    .sort((a, b) => b.n - a.n)
    .slice(0, 16);
  const arches = [...new Set(stories.map((s) => s.arch))];
  content.innerHTML = `
    <h1>The Chronicle of a Lost Realm</h1>
    <div class="meta">${m.startYear}–${m.endYear} · ${m.counts.figures.toLocaleString()} recorded lives · ${m.counts.events.toLocaleString()} events · ${m.counts.legends} legends</div>
    <div class="intro">
      <p>You are an archaeologist. Before you lie the records of a land that is no more: its houses and lords, its wars and feuds, its saints and ghosts.
      The chronicles do not always tell the truth. Where you see <span class="secret">hidden</span>, dig, and the truth will be revealed.</p>
      <p>Drag the timeline under the map to watch the kingdoms change. Click any town on the map.</p>
    </div>
    <h2>Open cases</h2>
    <div id="casehome"></div>
    <h2>Chronicles</h2>
    <div class="filters" id="archf"><button class="on" data-a="">All</button>${arches.map((a) => `<button data-a="${a}">${ARCH[a] ?? a}</button>`).join("")}</div>
    <div class="cards" id="storycards"></div>
    <h2>Legends</h2>
    <div class="cards">${legends
      .slice()
      .sort((a, b) => b.versions.length - a.versions.length)
      .slice(0, 9)
      .map((l) => `<a class="card" href="#/legend/${l.id}"><span class="t">${markup(l.subject).replace(/<[^>]+>/g, "")}</span><span class="s"><span class="badge">${l.kind.replace("_", " ")}</span> ${esc(S.world.settlements[l.place].name)}, c. ${l.versions[0][0]}</span></a>`)
      .join("")}</div>
    <p><a href="#/legends">All ${legends.length} legends →</a></p>
    <h2>Treasures</h2>
    <div class="cards" id="treasurecards"></div>
    <p><a href="#/treasures">All treasures →</a></p>
    <h2>The ages</h2>
    <div class="filters" id="ages"></div>
    <h2>Great houses</h2>
    <div class="cols">${great.map(({ h, n }) => `<div>${houseLink(h.id)} <span class="muted">${n} heads, ${h.founded}–${h.ext ?? ""}</span></div>`).join("")}</div>
    <h2>Kingdoms</h2>
    ${S.world.realms.map((r) => `<div>${esc(r.name)}: <span class="muted">${r.founded > m.startYear ? `proclaimed ${r.founded}, ` : ""}${r.law === "male_preference" ? "daughters may inherit, " : r.law === "elective" ? "the ablest kinsman is chosen, " : ""}${r.holders.length} rulers</span> — ${r.holders.slice(-3).map(([f, y]) => `${figLink(f)} (${y})`).join(", ")}</div>`).join("")}
  `;
  const renderCards = (a) => {
    $("#storycards").innerHTML = (a ? stories.filter((s) => s.arch === a) : varied(stories))
      .slice(0, 24)
      .map((s) => `<a class="card" href="#/story/${s.id}"><span class="t">${esc(s.title)}</span><span class="s"><span class="badge">${ARCH[s.arch] ?? s.arch}</span> ${s.from}–${s.to}</span><span class="x">${esc(s.hook ?? excerpt(s.text))}</span></a>`)
      .join("");
  };
  renderCards("");
  load("cases.json").then((cases) => {
    const log = caseLog();
    const open = cases.filter((c) => !log[c.id]);
    const solved = cases.filter((c) => log[c.id]?.correct).length;
    $("#casehome").innerHTML = `<p class="muted">${solved} of ${cases.length} solved. Crimes the chronicles never solved, waiting for you.</p>
      <div class="cards">${open.slice(0, 3).map((c) => `<a class="card" href="#/case/${c.id}"><span class="t">${esc(plain(c.question))}</span><span class="s"><span class="badge">${CASE_KIND[c.kind]}</span> ${c.year}</span></a>`).join("")}</div>
      <p><a href="#/cases">All cases →</a></p>`;
  });
  load("artifacts.json").then((arts) => {
    $("#treasurecards").innerHTML = arts
      .slice()
      .sort((a, b) => b.score - a.score || a.id - b.id)
      .slice(0, 6)
      .map((a) => `<a class="card" href="#/artifact/${a.id}"><span class="t">${esc(cap(a.name))}</span><span class="s"><span class="badge">${a.kind}</span> ${a.made} · ${a.owners.length} owners</span></a>`)
      .join("");
  });
  load("eras.json").then((eras) => {
    $("#ages").innerHTML = eras.map((e) => `<a class="badge" style="font-size:13px" href="#/era/${e.from}">${e.from}–${e.to}</a>`).join(" ");
  });
  $("#archf").addEventListener("click", (e) => {
    if (e.target.tagName !== "BUTTON") return;
    document.querySelectorAll("#archf button").forEach((b) => b.classList.toggle("on", b === e.target));
    renderCards(e.target.dataset.a);
  });
}

async function pageStory(id) {
  const stories = await load("stories.json");
  const s = stories.find((x) => x.id === id);
  if (!s) return notFound();
  setView({ highlight: s.places, year: s.from });
  const related = stories
    .filter((x) => x.id !== s.id && x.people.some((p) => s.people.includes(p)))
    .slice(0, 6);
  content.innerHTML = `
    <h1>${esc(s.title)}</h1>
    <div class="meta"><span class="badge">${ARCH[s.arch] ?? s.arch}</span> ${s.from}–${s.to}</div>
    <div class="tour"><button id="tprev">◀</button> <button id="tplay">Follow on the map</button> <button id="tnext">▶</button> <span id="tpos" class="muted"></span></div>
    ${s.hook ? `<p class="hook">${esc(s.hook)}</p>` : ""}
    ${prose(s.text)}
    ${s.source ? `<p class="source">${esc(s.source)}</p>` : ""}
    <h2>People</h2>
    <div class="cols">${uniq(s.people).map((p) => `<div>${figLink(p)} <span class="muted">${lifespan(p)}</span></div>`).join("")}</div>
    <h2>The record, event by event</h2>
    <ul class="timeline" id="evlist"><li class="loading">…</li></ul>`;
  const evs = await events(s.events);
  $("#evlist").innerHTML = evs.map((e, i) => `<li class="notable" data-i="${i}"><span class="y">${e.y}</span><a href="#/event/${e.id}" class="muted">§</a> ${markup(e.text)}</li>`).join("");
  if (related.length)
    $("#evlist").insertAdjacentHTML("afterend", `<h2>Related stories</h2>${related.map((x) => `<div><span class="badge">${ARCH[x.arch] ?? x.arch}</span> <a href="#/story/${x.id}">${esc(x.title)}</a></div>`).join("")}`);
  // Guided tour: step through the events on the map.
  let step = -1;
  const show = (i) => {
    step = Math.max(0, Math.min(evs.length - 1, i));
    const e = evs[step];
    setView({ highlight: e.place !== null ? [e.place] : s.places, year: e.y });
    document.querySelectorAll("#evlist li").forEach((li) => li.classList.toggle("current", Number(li.dataset.i) === step));
    const li = document.querySelector(`#evlist li[data-i="${step}"]`);
    if (li) li.scrollIntoView({ block: "center", behavior: "smooth" });
    $("#tpos").textContent = `${step + 1} / ${evs.length} · ${e.y}`;
  };
  $("#tplay").addEventListener("click", () => show(step < 0 ? 0 : step));
  $("#tnext").addEventListener("click", () => show(step + 1));
  $("#tprev").addEventListener("click", () => show(step - 1));
}

async function pageFigure(id) {
  const f = await figure(id);
  if (!f) return notFound();
  const r = S.index[id];
  const evs = await events(f.events);
  const places = [];
  for (const e of evs) if (e.place !== null && places[places.length - 1] !== e.place) places.push(e.place);
  setView({ highlight: [...new Set(places)], path: places, year: r[2] });
  const house = S.world.houses[r[1]];
  const fam = (label, ids) => (ids.length ? `<dt>${label}</dt><dd>${ids.map((c) => `${figLink(c)} <span class="muted">${lifespan(c)}</span>`).join(", ")}</dd>` : "");
  const traits = TRAITS.map(([k, lo, hi], i) => {
    const v = f.traits[i] * TRAIT_SIGN[i];
    return `<span>${lo}</span><span class="bar"><i style="left:calc(${(v + 100) / 2}% - 2px)"></i></span><span class="r">${hi}</span>`;
  }).join("");
  content.innerHTML = `
    <h1>${esc(figName(id))}</h1>
    <div class="meta">${lifespan(id)}${f.style ? ` · ${esc(f.style)}` : ""}${f.office ? ` · ${esc(f.office)}` : ""} · ${esc(S.world.cultures[f.culture].adjective)} · ${houseLink(r[1])}${house.parent !== null ? ` (branch of ${houseLink(house.parent)})` : ""}</div>
    <dl class="facts">
      ${f.father !== null ? fam("Father", [f.father]) : ""}${f.mother !== null ? fam("Mother", [f.mother]) : ""}
      ${f.bioFather !== null ? `<dt>True father</dt><dd><span class="secret${S.dig ? " revealed" : ""}">${figLink(f.bioFather)}</span></dd>` : ""}
      ${fam(f.spouses.length > 1 ? "Spouses" : "Spouse", f.spouses)}
      ${fam("Children", f.children)}
      <dt>Born at</dt><dd>${placeLink(f.place)}</dd>
      ${f.burial !== null ? `<dt>Buried</dt><dd>${siteLink(f.burial)}</dd>` : ""}
    </dl>
    <div class="traits">${traits}</div>
    <h2>Life</h2>
    ${prose(f.bio)}
    ${mindSection(f.goals, `What drove ${r[4] ? "her" : "him"}`)}
    ${mindSection(f.knows, `What ${r[4] ? "she" : "he"} knew`)}
    <div id="related"></div>
    <div id="owned"></div>
    <h2>Family tree</h2>
    <div id="tree" class="loading">…</div>
    <h2>Every recorded event</h2>
    <ul class="timeline">${evs
      .map((e) => `<li class="${["birth", "marriage", "death"].includes(e.type) ? "" : "notable"}"><span class="y">${e.y}</span><a href="#/event/${e.id}" class="muted">§</a> ${markup(e.text)}</li>`)
      .join("")}</ul>`;
  relatedFor(id).then((html) => ($("#related").innerHTML = html));
  if (f.owned && f.owned.length)
    load("artifacts.json").then((arts) => {
      $("#owned").innerHTML = `<h2>Treasures</h2>${f.owned.map((aid) => `<div>${artifactLink(arts[aid])} <span class="muted">${arts[aid].kind}${arts[aid].owners.at(-1)[1] === id ? ", held at the end" : ""}</span></div>`).join("")}`;
    });
  familyTree(id, f).then((html) => {
    const t = $("#tree");
    t.classList.remove("loading");
    t.innerHTML = html;
  });
}

/** Goals or knowledge, oldest first; the ones true at the timeline's year are marked. */
function mindSection(lines, title) {
  if (!lines || !lines.length) return "";
  const end = S.world.meta.endYear;
  return `<h2>${title}</h2><ul class="timeline mind">${lines
    .map(([a, b, text]) => {
      const now = S.year >= a && S.year <= (b ?? end);
      return `<li class="${now ? "now" : ""}" data-a="${a}" data-b="${b ?? end}"><span class="y">${a}${b !== null && b !== a ? "–" + b : ""}</span>${markup(text)}</li>`;
    })
    .join("")}</ul>`;
}

/** Stories and legends a figure appears in. */
async function relatedFor(id) {
  const [stories, legends] = await Promise.all([load("stories.json"), load("legends.json")]);
  const st = stories.filter((s) => s.people.includes(id)).slice(0, 12);
  const lg = legends.filter((l) => l.subjectKind === "figure" && l.subjectId === id);
  if (!st.length && !lg.length) return "";
  return `<h2>In the chronicles</h2>
    ${st.map((s) => `<div><span class="badge">${ARCH[s.arch] ?? s.arch}</span> <a href="#/story/${s.id}">${esc(s.title)}</a></div>`).join("")}
    ${lg.map((l) => `<div><span class="badge">legend</span> <a href="#/legend/${l.id}">The legend of ${esc(figName(id))}</a> <span class="muted">(${l.kind.replace("_", " ")})</span></div>`).join("")}`;
}

function personBox(id, extra = "") {
  if (id === null || id === undefined) return `<div class="pbox empty">unknown</div>`;
  const r = S.index[id];
  return `<div class="pbox${r[4] ? " f" : " m"}">${figLink(id)}<span class="muted">${lifespan(id)}</span>${extra}</div>`;
}

/** Pedigree (two generations up) and descendants (two generations down). */
async function familyTree(id, f) {
  const parents = [f.father, f.mother];
  const precs = await Promise.all(parents.map((p) => (p === null ? null : figure(p))));
  const grand = precs.flatMap((p) => (p ? [p.father, p.mother] : [null, null]));
  const secretFather = f.bioFather !== null ? `<span class="secret${S.dig ? " revealed" : ""}"> true father: ${figLink(f.bioFather)}</span>` : "";
  const up = `<div class="tree">
    <div class="gen">${grand.map((g) => personBox(g)).join("")}</div>
    <div class="gen">${parents.map((p, i) => personBox(p, i === 0 ? secretFather : "")).join("")}</div>
    <div class="gen">${personBox(f.id)}${f.spouses.map((s) => `<div class="spouse">⚭ ${personBox(s)}</div>`).join("")}</div>
  </div>`;
  if (!f.children.length) return up;
  const kids = await Promise.all(f.children.map(figure));
  const down = kids
    .map((k) => `<li>${figLink(k.id)} <span class="muted">${lifespan(k.id)}</span>${k.children.length ? `<ul>${k.children.map((g) => `<li>${figLink(g)} <span class="muted">${lifespan(g)}</span></li>`).join("")}</ul>` : ""}</li>`)
    .join("");
  return `${up}<h3>Descendants</h3><ul class="desc">${down}</ul>`;
}

async function pageHouse(id) {
  const h = S.world.houses[id];
  if (!h) return notFound();
  const members = [];
  S.index.forEach((r, fid) => r[1] === id && members.push(fid));
  const seats = new Set();
  for (const l of S.world.lordships) for (const [f] of l.holders) if (S.index[f][1] === id) seats.add(l.seat);
  setView({ highlight: [...seats], year: h.founded });
  const branches = S.world.houses.filter((x) => x.parent === id);
  const chapels = S.world.sites.filter((s) => s.house === id);
  const titles = [];
  for (const t of [...S.world.lordships, ...S.world.realms]) for (const [f, y] of t.holders) if (S.index[f][1] === id) titles.push([y, f, t.name]);
  titles.sort((a, b) => a[0] - b[0]);
  content.innerHTML = `
    <h1>House ${esc(h.name)}</h1>
    <div class="meta">${{ founder: "An old house", upstart: "A family risen from the common folk", commoner: "A family of common origin", cadet: "A cadet branch" }[h.origin] ?? h.origin} · founded ${h.founded} by ${figLink(h.founder)}${h.ext ? ` · died out ${h.ext}` : ""}</div>
    ${h.parent !== null ? `<p>A branch of ${houseLink(h.parent)}.</p>` : ""}
    ${h.wealth ? `<p>${OCC[h.occ] ?? h.occ} · fortune by decade ${sparkline(h.wealth.filter((x) => x !== null).map((x) => Math.max(0, x)))} <span class="muted">${h.ext ? "at the end" : "now"} ${h.wealth.at(-1) ?? 0} marks (${tierWord(h.wealth.at(-1) ?? 0)})</span></p>` : ""}
    ${branches.length ? `<p>Branches: ${branches.map((b) => houseLink(b.id)).join(", ")}</p>` : ""}
    <h2>Heads of the house</h2>
    <ul class="timeline">${h.heads.map(([f, y]) => `<li class="notable"><span class="y">${y}</span>${figLink(f)} <span class="muted">${lifespan(f)}</span></li>`).join("") || "<li class='muted'>No recorded heads.</li>"}</ul>
    ${titles.length ? `<h2>Titles held</h2><ul class="timeline">${titles.map(([y, f, n]) => `<li><span class="y">${y}</span>${esc(n)}: ${figLink(f)}</li>`).join("")}</ul>` : ""}
    ${chapels.length ? `<h2>Places</h2>${chapels.map((s) => `<div>${siteLink(s.id)} <span class="muted">${s.burials.length} burials</span></div>`).join("")}` : ""}
    <div id="hstories"></div>
    <h2>Members (${members.length})</h2>
    <div class="cols">${members.map((m) => `<div>${figLink(m)} <span class="muted">${lifespan(m)}</span></div>`).join("")}</div>`;
  const memberSet = new Set(members);
  load("stories.json").then((stories) => {
    const st = stories.filter((s) => s.people.some((p) => memberSet.has(p))).slice(0, 15);
    if (st.length) $("#hstories").innerHTML = `<h2>In the chronicles</h2>${st.map((s) => `<div><span class="badge">${ARCH[s.arch] ?? s.arch}</span> <a href="#/story/${s.id}">${esc(s.title)}</a></div>`).join("")}`;
  });
}

async function pageEra(from) {
  const eras = await load("eras.json");
  const i = Math.max(0, eras.findIndex((e) => e.from === from));
  const era = eras[i];
  if (!era) return notFound();
  setView({ highlight: [], year: era.from });
  const evs = await events(era.events);
  const byRealm = new Map();
  for (const [realm, fig, y] of era.rulers) {
    if (!byRealm.has(realm)) byRealm.set(realm, []);
    byRealm.get(realm).push([fig, y]);
  }
  const nav = `<p>${i > 0 ? `<a href="#/era/${eras[i - 1].from}">← ${eras[i - 1].from}–${eras[i - 1].to}</a>` : ""} ${i < eras.length - 1 ? ` · <a href="#/era/${eras[i + 1].from}">${eras[i + 1].from}–${eras[i + 1].to} →</a>` : ""}</p>`;
  const c = era.counts;
  content.innerHTML = `
    <h1>The years ${era.from}–${era.to}</h1>
    <div class="meta">${c.births} births · ${c.marriages} marriages · ${c.deaths} deaths · ${c.battles} battles · ${c.murders} murders · ${c.legends} new legends</div>
    ${nav}
    <h2>Rulers</h2>
    ${[...byRealm.entries()].map(([realm, list]) => `<div><b>${esc(S.world.realms.find((r) => r.id === realm).name)}</b>: ${list.map(([f, y]) => `${figLink(f)} <span class="muted">(${y})</span>`).join(", ")}</div>`).join("")}
    <h2>Chronicle of the age</h2>
    <ul class="timeline">${evs.map((e) => `<li class="notable"><span class="y">${e.y}</span><a href="#/event/${e.id}" class="muted">§</a> ${markup(e.text)}</li>`).join("")}</ul>
    ${nav}`;
}

function cultureHistory(s) {
  const parts = [];
  s.cult.forEach((c, i) => {
    if (i === 0 || c !== s.cult[i - 1]) parts.push(`${esc(S.world.cultures[c].name)}${i ? ` from ${S.world.meta.startYear + i * 10}` : ""}`);
  });
  return parts.join(", then ");
}

function sparkline(values, w = 220, h = 36) {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`).join(" ");
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="#8c2f1c" stroke-width="2"/></svg>`;
}

async function pagePlace(id) {
  const s = S.world.settlements[id];
  if (!s) return notFound();
  setView({ highlight: [id] });
  const l = S.world.lordships[id];
  const sites = S.world.sites.filter((x) => x.s === id);
  const pf = await load(`place/${id}.json`);
  const evs = await events(pf.events.slice(-120));
  content.innerHTML = `
    <h1>${esc(s.name)}</h1>
    <div class="meta">${esc(l.name)} · land for ~${s.cap} souls</div>
    <p>Population by decade ${sparkline(s.pop)} <span class="muted">${s.pop[0]} → ${s.pop[s.pop.length - 1]}</span></p>
    <p>Wealth produced (rents and trade) ${sparkline(s.prosperity)} <span class="muted">${s.prosperity.at(-1)} marks a year · trade ${s.trade}</span></p>
    <p>${s.res.length ? `Resources: ${s.res.join(", ")}.` : "No notable resources."}</p>
    <p>People: ${cultureHistory(s)}</p>
    <h2>Allegiance</h2>
    <ul class="timeline">${l.lieges.map(([r, y]) => `<li><span class="y">${y}</span>${esc(S.world.realms.find((x) => x.id === r).name)}</li>`).join("")}</ul>
    <h2>Lords</h2>
    <ul class="timeline">${l.holders.map(([f, y, how]) => `<li class="${how === "inheritance" ? "" : "notable"}"><span class="y">${y}</span>${figLink(f)} <span class="muted">${how.replace("_", " ")}</span></li>`).join("")}</ul>
    ${villagesOf(id)}
    ${sites.length ? `<h2>Places of note</h2>${sites.map((x) => `<div>${siteLink(x.id)} <span class="muted">${x.kind}, ${x.founded}${x.ruined ? `, ruined ${x.ruined}` : ""}</span></div>`).join("")}` : ""}
    <h2>Chronicle of ${esc(s.name)}</h2>
    <p class="muted">${pf.events.length} notable events${pf.events.length > 120 ? " (the last 120 shown)" : ""}.</p>
    <ul class="timeline">${evs.map((e) => `<li class="notable"><span class="y">${e.y}</span><a href="#/event/${e.id}" class="muted">§</a> ${markup(e.text)}</li>`).join("")}</ul>`;
}

function villagesOf(town) {
  const vs = (S.world.villages ?? []).filter((v) => v.t === town);
  if (!vs.length) return "";
  return `<h2>Villages</h2>${vs
    .map((v) => {
      const st = villageAt(v, S.year);
      const last = v.periods.at(-1);
      const life = v.periods.map(([a, b]) => `${a}–${b ?? ""}`).join(", ");
      return `<div>${villageLink(v.id)} <span class="muted">${life}${last[1] !== null ? ` · deserted (${esc(v.cause ?? "")})` : ""}${st === null ? " · not yet founded in " + S.year : ""}</span></div>`;
    })
    .join("")}`;
}

const CAUSE_TEXT = {
  plague: "emptied by the plague",
  famine: "abandoned after a famine",
  war: "never rebuilt after it was burned",
  drift: "its people drifted back to better land in town",
  "poor soil": "its thin soil could not feed it",
  enclosure: "its people were turned off the land for sheep",
};

/** A village: founding, life, desertion — and what a dig would find. */
async function pageVillage(id) {
  const v = S.world.villages[id];
  if (!v) return notFound();
  setView({ highlight: [v.t], year: v.periods[0][0], village: id });
  const evs = await events(v.ev);
  const last = v.periods.at(-1);
  const deserted = last[1] !== null;
  const burned = evs.filter((e) => e.type === "village" && /burned/.test(e.text));
  const land = v.q >= 70 ? "good land" : v.q >= 45 ? "middling land" : "poor, thin land";
  // The archaeology, bottom layer first.
  const layers = [];
  layers.push(`A first layer of post-holes and hearths: the clearing of ${v.periods[0][0]}.`);
  for (const e of burned) layers.push(`A band of ash and charred timber: the burning of ${e.y}.`);
  v.periods.forEach(([a, b, c], i) => {
    if (i > 0) layers.push(`New floors laid over the ruins: the resettlement of ${a}.`);
    if (b !== null) {
      layers.push(
        c === "plague"
          ? `Hasty graves at the edge of the fields, then nothing: deserted in ${b}.`
          : c === "enclosure"
            ? `House platforms under sheep pasture, the ridge-and-furrow grassed over: cleared in ${b}.`
            : c === "war"
              ? `The ash is never built over: abandoned in ${b}.`
              : c === "famine"
                ? `Empty storage pits, small graves: given up in the hunger of ${b}.`
              : `The floors thin out, the last pottery is dated to about ${b}.`,
      );
    }
  });
  content.innerHTML = `
    <h1>${esc(v.name)}</h1>
    <div class="meta">A village of ${placeLink(v.t)} · ${land} · ${deserted ? `deserted since ${last[1]}` : "inhabited at the end of the record"}</div>
    <p>${v.founder !== null ? `Founded in ${v.periods[0][0]} by ${figLink(v.founder)}${v.named ? ", whose name it bears" : ""}.` : `Founded in ${v.periods[0][0]} by settlers from ${placeLink(v.t)}.`}
    ${v.periods.filter((p) => p[1] !== null).map(([, b, c], i) => `${i ? "Again in" : "In"} ${b} it was ${CAUSE_TEXT[c] ?? "deserted"}.`).join(" ")}</p>
    <p>Population by decade ${sparkline(v.pop.map((x) => x ?? 0))} <span class="muted">at most ${Math.max(...v.pop.map((x) => x ?? 0))}</span></p>
    <h2>What a dig would find</h2>
    <ol class="layers">${layers.map((l) => `<li>${esc(l)}</li>`).join("")}</ol>
    <h2>In the record</h2>
    <ul class="timeline">${evs.map((e) => `<li class="notable"><span class="y">${e.y}</span><a href="#/event/${e.id}" class="muted">§</a> ${markup(e.text)}</li>`).join("")}</ul>`;
}

function pageSite(id) {
  const s = S.world.sites[id];
  if (!s) return notFound();
  setView({ highlight: [s.s], year: s.founded });
  const kind = { chapel: "A family chapel", abbey: "An abbey", castle: "A castle", battlefield: "A battlefield" }[s.kind];
  content.innerHTML = `
    <h1>${esc(s.name)}</h1>
    <div class="meta">${kind} at ${placeLink(s.s)} · ${s.founder !== null ? `founded ${s.founded} by ${figLink(s.founder)}` : `since ${s.founded}`}${s.ruined ? ` · ruined ${s.ruined}` : ""}</div>
    ${s.house !== null ? `<p>Belongs to ${houseLink(s.house)}.</p>` : ""}
    <h2>${s.kind === "battlefield" ? "The fallen" : "Tombs"} (${s.burials.length})</h2>
    ${s.burials.length ? `<ul class="timeline">${s.burials.map(([f, y]) => `<li><span class="y">${y}</span>${figLink(f)} <span class="muted">${lifespan(f)}</span></li>`).join("")}</ul>` : "<p class='muted'>No one is known to lie here.</p>"}
    <div id="sitefinds"></div>`;
  load("artifacts.json").then((arts) => {
    const here = arts.filter((a) => (a.fate.siteId === id && ["buried", "treasury", "lost"].includes(a.fate.kind)));
    if (here.length) $("#sitefinds").innerHTML = `<h2>Finds</h2>${here.map((a) => `<div>${artifactLink(a)} <span class="muted">${a.fate.kind === "buried" ? `in the tomb of ${esc(figName(a.fate.withFigure))}` : a.fate.kind === "treasury" ? "in the treasury" : "lost on this field"}</span></div>`).join("")}`;
  });
}

async function pageLegend(id) {
  const legends = await load("legends.json");
  const l = legends.find((x) => x.id === id);
  if (!l) return notFound();
  setView({ highlight: [l.place], year: l.versions[0][0] });
  content.innerHTML = `
    <h1>The legend of ${markup(l.subject)}</h1>
    <div class="meta"><span class="badge">${l.kind.replace("_", " ")}</span> told at ${placeLink(l.place)}</div>
    <h2>As it was told</h2>
    <ul class="versions timeline">${l.versions
      .map(([y, text, truth]) => `<li class="notable"><span class="y">c. ${y}</span>“${esc(text)}” <span class="secret${S.dig ? " revealed" : ""}"><span class="badge ${truth}">${truth}</span></span></li>`)
      .join("")}</ul>
    <h2>What the record shows</h2>
    <div class="secret${S.dig ? " revealed" : ""}" style="display:block;padding:6px 10px">${l.record.map((r) => `<div>${markup(r)}</div>`).join("")}</div>`;
}

async function pageLegends() {
  const legends = await load("legends.json");
  setView({ highlight: [] });
  content.innerHTML = `<h1>Legends</h1><div class="meta">${legends.length} tales told across the land</div>
    <div class="cards">${legends.map((l) => `<a class="card" href="#/legend/${l.id}"><span class="t">${markup(l.subject).replace(/<[^>]+>/g, "")}</span><span class="s"><span class="badge">${l.kind.replace("_", " ")}</span> ${esc(S.world.settlements[l.place].name)}, c. ${l.versions[0][0]} · ${l.versions.length} tellings</span></a>`).join("")}</div>`;
}

async function pageEvent(id) {
  const e = await event(id);
  if (!e) return notFound();
  setView({ highlight: e.place !== null ? [e.place] : [], year: e.y });
  const why = async (ids, depth) => {
    if (!ids.length || depth > 7) return "";
    const evs = await events(ids);
    const parts = [];
    for (const c of evs) parts.push(`<div class="why"><span class="y muted">${c.y}</span> <a href="#/event/${c.id}" class="muted">§</a> ${markup(c.text)}${await why(c.causes, depth + 1)}</div>`);
    return parts.join("");
  };
  const cons = await events(e.cons.slice(0, 40));
  content.innerHTML = `
    <h1>${MONTHS[e.m]} ${e.y}</h1>
    <div class="meta">${e.type}${e.place !== null ? ` at ${placeLink(e.place)}` : ""}</div>
    <p class="lead">${markup(e.text)}</p>
    <h2>Why did this happen?</h2>
    ${e.causes.length ? await why(e.causes, 0) : "<p class='muted'>The record names no cause.</p>"}
    <h2>What followed</h2>
    ${cons.length ? `<ul class="timeline">${cons.map((c) => `<li class="notable"><span class="y">${c.y}</span><a href="#/event/${c.id}" class="muted">§</a> ${markup(c.text)}</li>`).join("")}</ul>` : "<p class='muted'>Nothing the record links to it.</p>"}
    ${e.people.length ? `<h2>People</h2><div class="cols">${uniq(e.people).map((p) => `<div>${figLink(p)} <span class="muted">${lifespan(p)}</span></div>`).join("")}</div>` : ""}`;
}

function pageSearch(q) {
  const needle = q.trim().toLowerCase();
  setView({ highlight: [] });
  if (!needle) return pageHome();
  const people = [];
  S.index.forEach((r, id) => {
    const name = `${r[0]} ${S.world.houses[r[1]].name}`.toLowerCase();
    if (name.includes(needle)) people.push(id);
  });
  // Rank: lords, people in stories, legends first.
  people.sort((a, b) => (S.index[b][5] & 7) - (S.index[a][5] & 7) || a - b);
  const houses = S.world.houses.filter((h) => h.name.toLowerCase().includes(needle) && h.heads.length > 0);
  const places = S.world.settlements.filter((s) => s.name.toLowerCase().includes(needle));
  content.innerHTML = `<h1>“${esc(q)}”</h1>
    ${places.length ? `<h2>Places</h2>${places.map((s) => `<div>${placeLink(s.id)}</div>`).join("")}` : ""}
    ${houses.length ? `<h2>Houses</h2><div class="cols">${houses.slice(0, 40).map((h) => `<div>${houseLink(h.id)} <span class="muted">${h.founded}–${h.ext ?? ""}</span></div>`).join("")}</div>` : ""}
    <h2>People (${people.length})</h2>
    <div class="cols">${people.slice(0, 200).map((p) => `<div>${figLink(p)} <span class="muted">${lifespan(p)}</span></div>`).join("")}</div>`;
}

const OCC = { landed: "A landed house", knight: "A knightly house", merchant: "A merchant house", craftsman: "A house of craftsmen", steward: "A house of stewards", yeoman: "A yeoman family", peasant: "A peasant family" };
function tierWord(wl) {
  return wl < 0 ? "in debt" : wl < 15 ? "poor" : wl < 80 ? "modest" : wl < 250 ? "comfortable" : wl < 800 ? "rich" : "very rich";
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const artifactLink = (a) => `<a href="#/artifact/${a.id}">${esc(cap(a.name))}</a>`;
const HOW = { made: "made for", inherited: "inherited by", regalia: "passed with the crown to", dowry: "brought as dowry by", gift: "given to", looted: "looted by", stolen: "stolen by", sold: "sold to", donated: "given to", seized: "seized by" };

async function pageArtifact(id) {
  const arts = await load("artifacts.json");
  const a = arts[id];
  if (!a) return notFound();
  const places = [a.at];
  for (const [, fig, site] of a.owners) {
    if (site !== null) places.push(S.world.sites[site].s);
  }
  setView({ highlight: [...new Set(places)], year: a.made });
  const owners = a.owners
    .map(([y, fig, site, how, ev]) => {
      const who = fig !== null ? figLink(fig) : site !== null ? siteLink(site) : "unknown hands";
      const text = `${HOW[how] ?? how} ${who}`;
      return `<li class="${["looted", "stolen", "sold", "seized"].includes(how) ? "notable" : ""}"><span class="y">${y}</span>${how === "stolen" ? `<span class="secret${S.dig ? " revealed" : ""}">${text}</span>` : text}${ev !== null ? ` <a href="#/event/${ev}" class="muted">§</a>` : ""}</li>`;
    })
    .join("");
  const f = a.fate;
  const where =
    f.kind === "held" ? `Held by ${figLink(f.figureId)} when the record ends.`
    : f.kind === "buried" ? `Buried with ${figLink(f.withFigure)} in the ${siteLink(f.siteId)}.`
    : f.kind === "treasury" ? `In the treasury of the ${siteLink(f.siteId)}.`
    : f.kind === "lost" ? `Lost: ${esc(f.how)}${f.siteId !== null ? ` — somewhere on the ${siteLink(f.siteId)}` : ""}.`
    : f.kind === "hoard" ? `<span class="secret${S.dig ? " revealed" : ""}">Hidden by ${figLink(f.hiddenBy)} near ${placeLink(f.settlementId)} in a time of danger. ${S.index[f.hiddenBy][4] ? "She" : "He"} died with the secret: the hoard has never been found.</span>`
    : "Its fate is unknown.";
  content.innerHTML = `
    <h1>${esc(cap(a.name))}</h1>
    <div class="meta"><span class="badge">${a.kind}</span> ${esc(a.material)} · worth ${a.value} marks · made ${a.made} at ${placeLink(a.at)}${a.maker !== null ? ` by ${figLink(a.maker)}` : ""}</div>
    <p class="lead">${markup(a.desc)}</p>
    ${a.cursed !== null ? `<p>⚠ <a href="#/legend/${a.cursed}">It is said to be cursed.</a></p>` : ""}
    <h2>Where it is now</h2>
    <p>${where}</p>
    <h2>Owners</h2>
    <ul class="timeline">${owners}</ul>`;
}

async function pageTreasures() {
  const arts = await load("artifacts.json");
  setView({ highlight: [] });
  const top = arts.slice().sort((a, b) => b.score - a.score || a.id - b.id);
  const lost = arts.filter((a) => a.fate.kind === "lost" || a.fate.kind === "hoard");
  content.innerHTML = `<h1>Treasures</h1><div class="meta">${arts.length} objects with a history · ${lost.length} lost or hidden</div>
    <h2>Most storied</h2>
    <div class="cards">${top.slice(0, 18).map((a) => `<a class="card" href="#/artifact/${a.id}"><span class="t">${esc(cap(a.name))}</span><span class="s"><span class="badge">${a.kind}</span> ${a.made} · ${a.owners.length} owners${a.fate.kind === "hoard" ? " · hidden" : a.fate.kind === "lost" ? " · lost" : a.fate.kind === "buried" ? " · in a tomb" : ""}</span></a>`).join("")}</div>
    <h2>Lost and buried</h2>
    <div class="cols">${arts.filter((a) => ["lost", "buried", "treasury"].includes(a.fate.kind)).map((a) => `<div>${artifactLink(a)} <span class="muted">${a.fate.kind}</span></div>`).join("")}</div>`;
}

/** Best stories, taking each type in turn so the front page is varied. */
function varied(stories) {
  const byArch = new Map();
  for (const s of stories) {
    if (!byArch.has(s.arch)) byArch.set(s.arch, []);
    byArch.get(s.arch).push(s);
  }
  const queues = [...byArch.values()];
  const out = [];
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift());
  return out;
}

/** First sentence of a story, without markup. */
function excerpt(text) {
  const plain = text.replace(/\{\{.:\d+\|([^}]*)\}\}/g, "$1").replace(/\[\[.*?\]\]/g, "…");
  const m = plain.match(/^(.{40,180}?[.!?])\s/);
  return m ? m[1] : plain.slice(0, 160) + "…";
}

// ---------- open cases ----------
const CASE_KIND = { murder: "Unsolved death", parentage: "Secret blood", theft: "Theft" };
function caseLog() {
  try {
    return JSON.parse(localStorage.getItem(`strata.cases.${S.world.meta.seed}`) ?? "{}");
  } catch {
    return {};
  }
}
function saveCaseLog(log) {
  localStorage.setItem(`strata.cases.${S.world.meta.seed}`, JSON.stringify(log));
}
const plain = (t) => t.replace(/\{\{.:\d+\|([^}]*)\}\}/g, "$1");

async function pageCases() {
  const cases = await load("cases.json");
  const log = caseLog();
  setView({ highlight: [] });
  const solved = cases.filter((c) => log[c.id]?.correct).length;
  const tried = cases.filter((c) => log[c.id]).length;
  content.innerHTML = `<h1>Open cases</h1>
    <div class="meta">${solved} solved · ${tried - solved} wrongly judged · ${cases.length - tried} open</div>
    <p class="intro">The chronicles hide crimes and secrets. For each case, read the evidence — follow the links, dig through the lives — then name the guilty. Your verdicts are kept in this browser.</p>
    <div class="cards">${cases
      .map((c) => {
        const st = log[c.id];
        const mark = st ? (st.correct ? `<span class="badge true">solved</span>` : `<span class="badge distorted">wrong</span>`) : `<span class="badge">open</span>`;
        return `<a class="card" href="#/case/${c.id}"><span class="t">${esc(plain(c.title))}</span><span class="s"><span class="badge">${CASE_KIND[c.kind]}</span> ${c.year} ${mark}</span></a>`;
      })
      .join("")}</div>`;
}

async function pageCase(id) {
  const cases = await load("cases.json");
  const c = cases.find((x) => x.id === id);
  if (!c) return notFound();
  setView({ highlight: c.place !== null ? [c.place] : [], year: c.year });
  const log = caseLog();
  const done = log[c.id];
  const verdict = (choice) => {
    const right = choice === c.answer;
    return `<div class="verdict ${right ? "right" : "wrong"}">
      <h2>${right ? "You saw the truth." : "The record proves you wrong."}</h2>
      ${right ? "" : `<p>You named ${figLink(choice)}.</p>`}
      <p class="lead">${markup(c.reveal)}</p>
      <p><a href="#/event/${c.storyEvent}">See the record of it →</a> · <a href="#/cases">Other cases →</a></p>
    </div>`;
  };
  content.innerHTML = `
    <h1>${markup(c.title)}</h1>
    <div class="meta"><span class="badge">${CASE_KIND[c.kind]}</span> ${c.year}${c.place !== null ? ` · ${placeLink(c.place)}` : ""}</div>
    <p class="lead">${markup(c.intro)}</p>
    <h2>The evidence</h2>
    <ol class="clues">${c.clues.map((t) => `<li>${markup(t)}</li>`).join("")}</ol>
    <p class="muted">Follow the names: their lives, rivalries and fortunes may tell you more.</p>
    <h2>${esc(plain(c.question))}</h2>
    <div class="suspects">${c.suspects
      .map((s) => `<button class="suspect" data-id="${s}"${done ? " disabled" : ""}><b>${esc(figName(s))}</b><span>${lifespan(s)}</span></button>`)
      .join("")}</div>
    <div id="verdict">${done ? verdict(done.choice) : ""}</div>`;
  if (done) document.querySelectorAll(".suspect").forEach((b) => b.classList.toggle("chosen", Number(b.dataset.id) === done.choice));
  document.querySelectorAll(".suspect").forEach((b) =>
    b.addEventListener("click", () => {
      const choice = Number(b.dataset.id);
      const l = caseLog();
      l[c.id] = { choice, correct: choice === c.answer };
      saveCaseLog(l);
      document.querySelectorAll(".suspect").forEach((x) => {
        x.disabled = true;
        x.classList.toggle("chosen", x === b);
        x.classList.toggle("guilty", Number(x.dataset.id) === c.answer);
      });
      $("#verdict").innerHTML = verdict(choice);
      $("#verdict").scrollIntoView({ behavior: "smooth", block: "start" });
    }),
  );
}

// ---------- charts (World in numbers) ----------
// Validated categorical palette (dataviz reference, checked on the parchment surface):
// identity colors in fixed order; pale slots always come with labels or a table view.
const PALETTE = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];
const OTHER = "#9a9993";
const SEQ = "#2a78d6";

/** Realm colors: each realm keeps one slot; realms that never coexist may share a slot. */
let realmColorMap = new Map();
function computeRealmColors() {
  const w = S.world;
  const life = new Map(); // realm id → [firstYear, lastYear] with at least one town
  for (let y = w.meta.startYear; y <= w.meta.endYear; y += 10)
    for (const l of w.lordships) {
      const r = realmAt(l.id, y);
      if (r === null) continue;
      const span = life.get(r) ?? [y, y];
      span[0] = Math.min(span[0], y);
      span[1] = Math.max(span[1], y);
      life.set(r, span);
    }
  const order = [...life.entries()].sort((a, b) => a[1][0] - b[1][0] || a[0] - b[0]);
  const taken = []; // [slot, from, to]
  for (const [rid, [from, to]] of order) {
    let slot = 0;
    while (slot < PALETTE.length && taken.some(([s, f, t]) => s === slot && f <= to && t >= from)) slot++;
    realmColorMap.set(rid, slot < PALETTE.length ? PALETTE[slot] : OTHER);
    taken.push([slot, from, to]);
  }
}
const realmColor = (rid) => realmColorMap.get(rid) ?? OTHER;
const CULTURE_COLORS = [PALETTE[6], PALETTE[5], PALETTE[4], PALETTE[3]];
const cultureColor = (cid) => CULTURE_COLORS[cid % CULTURE_COLORS.length];

const fmtN = (x) => (x === null || x === undefined ? "—" : Math.abs(x) >= 10000 ? `${Math.round(x / 1000)}k` : Number.isInteger(x) ? String(x) : x.toFixed(x < 10 ? 2 : 1));

/**
 * A time chart. series: [{name, color, values}] (values per decade, aligned with years).
 * kind: "line" or "stack". One y axis. Hover: crosshair + tooltip; click: move the timeline.
 */
function timeChart(title, years, series, { kind = "line", unit = "", note = "" } = {}) {
  const id = `ch${Math.random().toString(36).slice(2, 8)}`;
  const W = 640, H = 220, L = 46, R = kind === "line" && series.length <= 4 ? 96 : 12, T = 10, B = 24;
  const n = years.length;
  const x = (i) => L + (i / Math.max(1, n - 1)) * (W - L - R);
  let max = 0;
  if (kind === "stack") for (let i = 0; i < n; i++) max = Math.max(max, series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  else for (const s of series) for (const v of s.values) if (v !== null && v > max) max = v;
  max = max <= 0 ? 1 : max * 1.08;
  const y = (v) => T + (1 - v / max) * (H - T - B);
  let g = "";
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gridl"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="axis">${max <= 5 ? v.toFixed(2) : fmtN(Math.round(v))}</text>`;
  }
  const step = Math.max(1, Math.ceil(n / 7));
  for (let i = 0; i < n; i += step) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="axis">${years[i]}</text>`;
  let marks = "";
  if (kind === "stack") {
    const base = new Array(n).fill(0);
    for (const s of series) {
      const top = s.values.map((v, i) => base[i] + (v ?? 0));
      const pts = top.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
      const back = base.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).reverse().join(" ");
      marks += `<polygon points="${pts} ${back}" fill="${s.color}" fill-opacity="0.85" stroke="#f3ead3" stroke-width="1"/>`;
      top.forEach((v, i) => (base[i] = v));
    }
  } else {
    for (const s of series) {
      let d = "";
      let pen = false;
      s.values.forEach((v, i) => {
        if (v === null || v === undefined) {
          pen = false;
          return;
        }
        d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
        pen = true;
      });
      marks += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`;
    }
    // Direct labels at the line ends (≤ 4 series).
    if (series.length <= 4) {
      const ends = series.map((s) => {
        let i = s.values.length - 1;
        while (i > 0 && (s.values[i] === null || s.values[i] === undefined)) i--;
        return { s, yy: y(s.values[i] ?? 0) };
      }).sort((a, b) => a.yy - b.yy);
      for (let k = 1; k < ends.length; k++) if (ends[k].yy - ends[k - 1].yy < 13) ends[k].yy = ends[k - 1].yy + 13;
      for (const e of ends) marks += `<text x="${W - R + 6}" y="${e.yy + 4}" class="dlabel">${esc(e.s.name)}</text>`;
    }
  }
  const legend = series.length >= 2 ? `<div class="clegend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>` : "";
  const table = `<details class="ctable"><summary>Table</summary><div class="tscroll"><table><tr><th>Year</th>${series.map((s) => `<th>${esc(s.name)}</th>`).join("")}</tr>${years
    .map((yr, i) => `<tr><td>${yr}</td>${series.map((s) => `<td class="num">${fmtN(s.values[i])}</td>`).join("")}</tr>`)
    .join("")}</table></div></details>`;
  const html = `<div class="chart" id="${id}"><h3>${esc(title)}${unit ? ` <span class="muted">(${esc(unit)})</span>` : ""}</h3>${legend}
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(title)}">${g}${marks}<line class="nowline" y1="${T}" y2="${H - B}"/><line class="cross" y1="${T}" y2="${H - B}" visibility="hidden"/><rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/></svg>
    <div class="ctip"></div>${note ? `<p class="muted cnote">${note}</p>` : ""}${table}</div>`;
  // Wire interactivity after insertion.
  queueMicrotask(() => {
    const root = document.getElementById(id);
    if (!root) return;
    const svg = root.querySelector("svg");
    const cross = root.querySelector(".cross");
    const tip = root.querySelector(".ctip");
    const now = root.querySelector(".nowline");
    const placeNow = () => {
      const i = Math.round((S.year - years[0]) / 10);
      now.setAttribute("x1", x(i));
      now.setAttribute("x2", x(i));
    };
    placeNow();
    root._placeNow = placeNow;
    const at = (ev) => {
      const box = svg.getBoundingClientRect();
      const px = ((ev.clientX - box.left) / box.width) * W;
      return Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1))));
    };
    const hit = root.querySelector(".hit");
    hit.addEventListener("pointermove", (ev) => {
      const i = at(ev);
      cross.setAttribute("x1", x(i));
      cross.setAttribute("x2", x(i));
      cross.setAttribute("visibility", "visible");
      const rows = series
        .map((s) => [s, s.values[i]])
        .filter(([, v]) => v !== null && v !== undefined && (kind !== "stack" || v > 0))
        .sort((a, b) => (kind === "stack" ? b[1] - a[1] : 0))
        .slice(0, 9)
        .map(([s, v]) => `<div><i style="background:${s.color}"></i>${esc(s.name)} <b>${fmtN(v)}</b></div>`)
        .join("");
      tip.innerHTML = `<b>${years[i]}s</b>${rows}`;
      tip.style.display = "block";
      const rb = root.getBoundingClientRect();
      tip.style.left = Math.min(rb.width - 170, Math.max(0, ev.clientX - rb.left + 12)) + "px";
      tip.style.top = ev.clientY - rb.top + 12 + "px";
    });
    hit.addEventListener("pointerleave", () => {
      cross.setAttribute("visibility", "hidden");
      tip.style.display = "none";
    });
    hit.addEventListener("click", (ev) => setYear(years[at(ev)]));
  });
  return html;
}

function statTile(label, value, delta) {
  return `<div class="tile"><div class="k">${esc(label)}</div><div class="v">${value}</div>${delta ? `<div class="d muted">${delta}</div>` : ""}</div>`;
}

/** The history book: the world at the scale of centuries. */
async function pageHistory() {
  const b = await load("history.json");
  setView({ year: S.world.meta.startYear });
  content.innerHTML = `
    <h1>${esc(b.title)}</h1>
    <div class="meta">The history of the world, as a history book would tell it — kingdoms, wars, plagues, the land and its peoples.</div>
    <ol class="toc">${b.chapters.map((c, i) => `<li><a href="#" data-ch="${i}">${esc(c.title.replace(/^[IVXL]+\. /, ""))}</a> <span class="muted">${c.from}–${c.to}</span></li>`).join("")}<li><a href="#" data-ch="end">Epilogue</a></li></ol>
    ${b.preface.map((p) => `<p>${markup(p)}</p>`).join("")}
    ${b.chapters
      .map(
        (c, i) => `<section class="chapter" id="ch${i}" data-from="${c.from}"><h2>${esc(c.title)} <span class="muted years">${c.from}–${c.to}</span></h2>
        ${c.paras.map((p, j) => `<p class="${j === 0 ? "topic" : ""}">${markup(p)}</p>`).join("")}</section>`,
      )
      .join("")}
    <section class="chapter" id="chend" data-from="${S.world.meta.endYear}"><h2>Epilogue</h2>${b.epilogue.map((p) => `<p>${markup(p)}</p>`).join("")}<p class="source">${esc(b.note)}</p></section>`;
  content.querySelectorAll("[data-ch]").forEach((a) =>
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      document.getElementById(`ch${a.dataset.ch}`).scrollIntoView({ behavior: "smooth" });
    }),
  );
  // The timeline follows the chapter being read.
  const io = new IntersectionObserver(
    (entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
      if (vis) setYear(Number(vis.target.dataset.from));
    },
    { rootMargin: "0px 0px -60% 0px" },
  );
  content.querySelectorAll(".chapter").forEach((s) => io.observe(s));
}

async function pageNumbers() {
  const st = await load("stats.json");
  setView({ highlight: [] });
  const Y = st.years;
  const d = Math.max(0, Math.min(Y.length - 1, Math.round((S.year - Y[0]) / 10)));
  const d50 = Math.max(0, d - 5);
  const delta = (arr) => {
    const a = arr[d50], b = arr[d];
    if (a === null || b === null || d === d50) return "";
    const pct = a ? Math.round((100 * (b - a)) / Math.abs(a)) : 0;
    return `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}% in 50 years`;
  };
  const liveRealms = st.realms.filter((r) => r.towns[d] > 0).sort((a, b) => b.population[d] - a.population[d]);
  const keep = (arr) => arr.filter((s) => s.values.some((v) => v));
  const realmSeries = (field) => keep(st.realms.map((r) => ({ name: r.name, color: realmColor(r.id), values: r[field] })));
  const cultureSeries = (field) => keep(st.cultures.map((c) => ({ name: c.name, color: cultureColor(c.id), values: c[field] })));
  const occName = { landed: "Lords", knight: "Knights", merchant: "Merchants", craftsman: "Craftsmen", steward: "Stewards", yeoman: "Yeomen", peasant: "Peasants" };
  const classes = Object.keys(occName).map((o, i) => ({ name: occName[o], color: PALETTE[i], values: st.wealth.byClass[o] }));
  content.innerHTML = `
    <h1>The world in numbers</h1>
    <div class="meta">Decade by decade, ${Y[0]}–${Y[Y.length - 1]}. Tap or drag on a chart to move the timeline; the red line marks the year on the map.</div>
    <h2>In the ${Y[d]}s</h2>
    <div class="tiles">
      ${statTile("People", fmtN(st.population.background[d]), delta(st.population.background))}
      ${statTile("Recorded lives", fmtN(st.population.notables[d]), delta(st.population.notables))}
      ${statTile("Kingdoms", liveRealms.length, "")}
      ${statTile("Inequality (Gini)", st.wealth.gini[d].toFixed(2), "")}
      ${statTile("Adult age at death", fmtN(st.life.adultAgeAtDeath[d]), "")}
    </div>
    <h2>The kingdoms in the ${Y[d]}s</h2>
    <div class="tscroll"><table class="rank"><tr><th>#</th><th>Kingdom</th><th>Ruler</th><th class="num">Towns</th><th class="num">People</th><th class="num">Income</th></tr>
      ${liveRealms
        .map((r, i) => {
          const realm = S.world.realms.find((x) => x.id === r.id);
          const k = realm ? holderAt(realm.holders, Y[d] + 5) : null;
          return `<tr><td>${i + 1}</td><td><i class="sw" style="background:${realmColor(r.id)}"></i>${esc(r.name)}</td><td>${k !== null ? figLink(k) : "—"}</td><td class="num">${r.towns[d]}</td><td class="num">${fmtN(r.population[d])}</td><td class="num">${fmtN(r.income[d])}</td></tr>`;
        })
        .join("")}</table></div>
    <h2>Population and life</h2>
    ${timeChart("People in the land", Y, [{ name: "People", color: SEQ, values: st.population.background }], { note: "The whole population, common folk included." })}
    ${timeChart("Births and deaths among recorded lives", Y, [
      { name: "Births", color: PALETTE[0], values: st.population.births },
      { name: "Deaths", color: PALETTE[1], values: st.population.deaths },
    ], { unit: "per decade" })}
    ${timeChart("Adult age at death", Y, [{ name: "Age", color: SEQ, values: st.life.adultAgeAtDeath }], { unit: "years", note: "Mean age at death of those who reached 15." })}
    ${timeChart("Infant mortality", Y, [{ name: "Infant mortality", color: SEQ, values: st.life.infantMortalityPct }], { unit: "% of births" })}
    ${timeChart("Causes of death", Y, [
      { name: "Natural", color: PALETTE[0], values: st.causes.natural },
      { name: "Violence", color: PALETTE[1], values: st.causes.violence },
      { name: "Famine", color: PALETTE[2], values: st.causes.famine },
      { name: "Plague", color: PALETTE[3], values: st.causes.plague },
    ], { kind: "stack", unit: "deaths per decade" })}
    <h2>Wealth</h2>
    ${timeChart("Wealth by class", Y, classes, { kind: "stack", unit: "marks held by living houses" })}
    ${timeChart("Inequality", Y, [{ name: "Gini", color: SEQ, values: st.wealth.gini }], { note: "0 = all houses equally rich, 1 = one house holds everything." })}
    ${timeChart("Share of the richest tenth", Y, [{ name: "Top 10%", color: SEQ, values: st.wealth.top10 }], { unit: "% of all wealth" })}
    ${timeChart("Wealth produced each year", Y, [{ name: "Income", color: SEQ, values: st.wealth.income }], { unit: "marks: rents and trade" })}
    <h2>Kingdoms</h2>
    ${timeChart("Towns held by each kingdom", Y, realmSeries("towns"), { kind: "stack" })}
    ${timeChart("People ruled by each kingdom", Y, realmSeries("population"), { kind: "stack" })}
    ${timeChart("Wealth produced in each kingdom", Y, realmSeries("income"), { kind: "stack", unit: "marks a year" })}
    <h2>Peoples</h2>
    ${timeChart("Towns of each people", Y, cultureSeries("towns"), { kind: "stack" })}
    ${timeChart("Population of each people", Y, cultureSeries("population"), { kind: "stack" })}
    <h2>War and turmoil</h2>
    ${timeChart("Wars, battles and rebellions", Y, [
      { name: "Battles", color: PALETTE[0], values: st.turmoil.battle },
      { name: "Wars", color: PALETTE[1], values: st.turmoil.war },
      { name: "Rebellions", color: PALETTE[2], values: st.turmoil.rebellion },
    ], { unit: "per decade" })}
    ${timeChart("Murders, duels and executions", Y, [
      { name: "Duels", color: PALETTE[0], values: st.turmoil.duel },
      { name: "Murders", color: PALETTE[1], values: st.turmoil.murder },
      { name: "Executions", color: PALETTE[2], values: st.turmoil.execution },
    ], { unit: "per decade" })}
    ${timeChart("Famines and plagues", Y, [
      { name: "Famines", color: PALETTE[0], values: st.turmoil.famine },
      { name: "Plagues", color: PALETTE[1], values: st.turmoil.plague },
    ], { unit: "per decade" })}
    <h2>Families</h2>
    ${timeChart("Houses", Y, [{ name: "Living houses", color: SEQ, values: st.families.housesAlive }])}
    ${timeChart("Houses rising and dying out", Y, [
      { name: "Risen", color: PALETTE[0], values: st.families.rises },
      { name: "Died out", color: PALETTE[1], values: st.families.extinctions },
    ], { unit: "per decade" })}
    ${timeChart("Marriages", Y, [
      { name: "All marriages", color: PALETTE[0], values: st.families.marriages },
      { name: "Love matches", color: PALETTE[1], values: st.families.loveMatches },
    ], { unit: "per decade" })}
    <h2>Memory</h2>
    ${timeChart("Legends and treasures", Y, [
      { name: "New legends", color: PALETTE[0], values: st.culture.legendsBorn },
      { name: "Objects made", color: PALETTE[1], values: st.culture.artifactsMade },
    ], { unit: "per decade" })}
    <h2>Hall of records</h2>
    <dl class="facts">${st.records.map((r) => `<dt>${esc(r.label)}</dt><dd>${markup(r.text)}</dd>`).join("")}</dl>`;
}


function notFound() {
  content.innerHTML = `<h1>Lost to time</h1><p>No record survives here. <a href="#/">Return to the chronicle.</a></p>`;
}

// ---------- secrets ----------
content.addEventListener("click", (ev) => {
  const s = ev.target.closest(".secret");
  if (s && !s.classList.contains("revealed")) {
    ev.preventDefault();
    s.classList.add("revealed");
  }
});
$("#digall").addEventListener("change", (e) => {
  S.dig = e.target.checked;
  document.querySelectorAll(".secret").forEach((s) => s.classList.toggle("revealed", S.dig));
});

// ---------- router ----------
async function route() {
  const hash = location.hash.replace(/^#\/?/, "");
  const [page, arg] = hash.split("/");
  content.scrollTop = 0;
  if (small()) window.scrollTo(0, 0);
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", (a.getAttribute("href") ?? "").replace("#/", "").split("/")[0] === page));
  try {
    if (!page) await pageHome();
    else if (page === "story") await pageStory(Number(arg));
    else if (page === "figure") await pageFigure(Number(arg));
    else if (page === "house") await pageHouse(Number(arg));
    else if (page === "place") await pagePlace(Number(arg));
    else if (page === "site") pageSite(Number(arg));
    else if (page === "village") await pageVillage(Number(arg));
    else if (page === "legend") await pageLegend(Number(arg));
    else if (page === "legends") await pageLegends();
    else if (page === "event") await pageEvent(Number(arg));
    else if (page === "era") await pageEra(Number(arg));
    else if (page === "artifact") await pageArtifact(Number(arg));
    else if (page === "cases") await pageCases();
    else if (page === "numbers") await pageNumbers();
    else if (page === "history") await pageHistory();
    else if (page === "case") await pageCase(Number(arg));
    else if (page === "treasures") await pageTreasures();
    else if (page === "search") pageSearch(decodeURIComponent(arg ?? ""));
    else notFound();
  } catch (err) {
    console.error(err);
    content.innerHTML = `<h1>The page crumbles</h1><p class="muted">${esc(err.message)}</p>`;
  }
}
window.addEventListener("hashchange", route);
$("#search").addEventListener("submit", (e) => {
  e.preventDefault();
  location.hash = `#/search/${encodeURIComponent($("#q").value)}`;
});
$("#random").addEventListener("click", async () => {
  // Something worth reading: a story, a legend, a treasure, or a life that matters.
  const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
  const roll = Math.random();
  if (roll < 0.35) {
    const stories = await load("stories.json");
    location.hash = `#/story/${pick(stories.slice(0, 120)).id}`;
  } else if (roll < 0.5) {
    const legends = await load("legends.json");
    location.hash = `#/legend/${pick(legends).id}`;
  } else if (roll < 0.65) {
    const arts = await load("artifacts.json");
    location.hash = `#/artifact/${pick(arts.slice().sort((a, b) => b.score - a.score).slice(0, 60)).id}`;
  } else {
    const pool = [];
    S.index.forEach((r, id) => r[5] & 7 && pool.push(id));
    location.hash = `#/figure/${pick(pool)}`;
  }
});
// Phones: the map can be hidden to read; the choice is remembered.
if (localStorage.getItem("strata.nomap") === "1") document.body.classList.add("nomap");
$("#maptoggle").addEventListener("click", () => {
  const off = document.body.classList.toggle("nomap");
  localStorage.setItem("strata.nomap", off ? "1" : "0");
  if (!off) requestAnimationFrame(() => {
    resizeMap();
    drawDensity();
  });
});
$("#yearlabel").addEventListener("click", async () => {
  const eras = await load("eras.json");
  const era = eras.filter((e) => e.from <= S.year).pop() ?? eras[0];
  location.hash = `#/era/${era.from}`;
});

// ---------- boot ----------
(async () => {
  const [world, index] = await Promise.all([load("world.json"), load("index.json")]);
  S.world = world;
  S.index = index;
  $("#subtitle").textContent = `World ${world.meta.seed} · ${world.meta.startYear}–${world.meta.endYear}`;
  yearInput.min = world.meta.startYear;
  yearInput.max = world.meta.endYear;
  S.year = world.meta.startYear;
  computeRealmColors();
  buildTerrain();
  resizeMap();
  drawDensity();
  setYear(world.meta.startYear);
  let pending = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      resizeMap();
      drawDensity();
    });
  }).observe(mapwrap);
  route();
})();
