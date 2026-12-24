// The forest, in numbers. Used by this mod and by the 3D renderer in
// app\scene.js, so what you see and where people walk always match.
// After moving anything here, run: node app\bake.mjs
//
// Ground coordinates: u goes right, v comes toward the viewer. One person is about 2.4 tall.

export const VIEW = {
  px: 36,                       // map pixels per ground unit
  pitch: 40,                    // camera height angle, degrees
  safe: { w: 1600, h: 1000, cy: -44 }, // always visible; cy: its middle, from the map's
  full: { w: 2400, h: 1440 },   // painted, so wide or tall windows have forest at the edges
  wide: { x: -1880, y: -1400, w: 3760, h: 2160 },   // more woods around it, at lower detail, for the camera that follows someone
};
const RAD = Math.PI / 180;
export const SIN = Math.sin(VIEW.pitch * RAD);
export const COS = Math.cos(VIEW.pitch * RAD);
/** Ground point (and height) to map pixels, from the middle of the map. */
export const project = (u, v, y = 0) => ({ x: u * VIEW.px, y: (v * SIN - y * COS) * VIEW.px });

export const COLS = 4;
export const ROWS = 4;
/** The front desk stands on the free side, by the red circle. It counts as row 4. */
export const RECEPTION = { u: 10.2, v: 7.3 };
export const station = (row, col) => row === ROWS ? RECEPTION : ({ u: -18.4 + col * 4.75 + row * 0.5, v: -12.6 + row * 7.0 - col * 0.55 });

const river = (v) => 1.6 + Math.sin(v * 0.21) * 0.7;
export const RIVER = { at: river, width: 2.2 };
export const BRIDGE = { v: 2.6, u: river(2.6) };
export const POND = { u: 17.2, v: -8.2, ru: 3.0, rv: 2.7 };
export const FIRE = { u: 11.4, v: 0.4 };
export const PLAZA = { u: 7.2, v: 13.4, ru: 4.3, rv: 3.1 };
export const CABIN = { u: 7.4, v: -15.2 };

// Walkways: name -> [u, v]. Links are both ways.
const N = {};
const L = [];
const link = (...names) => { for (let i = 1; i < names.length; i++) L.push([names[i - 1], names[i]]); };
for (let r = 0; r < ROWS; r++) {
  const row = [];
  for (let c = 0; c < COLS; c++) {
    const s = station(r, c);
    N[`a${r}${c}`] = [s.u + 1.9, s.v - 1.7];
    N[`s${r}${c}`] = [s.u, s.v];
    row.push(`a${r}${c}`);
    link(`a${r}${c}`, `s${r}${c}`);
  }
  link(...row);
}
// The camp's main street runs down its right side to the gate.
for (let r = 0; r < ROWS; r++) if (r) link(`a${r - 1}3`, `a${r}3`);
N.gate = [-0.5, 2.6];
link("a13", "gate"); link("a23", "gate");
N.bridgeW = [BRIDGE.u - 1.5, 2.6]; N.bridgeE = [BRIDGE.u + 1.9, 2.6];
link("gate", "bridgeW", "bridgeE");
N.fork = [5.6, 2.2]; link("bridgeE", "fork");
for (let i = 0; i < 8; i++) {
  const a = i * Math.PI / 4;
  N[`f${i}`] = [FIRE.u + Math.cos(a) * 3.9, FIRE.v + Math.sin(a) * 3.7];
}
for (let i = 0; i < 8; i++) link(`f${i}`, `f${(i + 1) % 8}`);
link("fork", "f3"); link("fork", "f4");
N.n1 = [6.2, -4.2]; N.n2 = [5.4, -9.4]; N.n3 = [10.2, -9.6]; N.n4 = [13.2, -7.4]; N.n5 = [12.6, -12.4]; N.n6 = [15.6, -13.0]; N.n7 = [19.6, -12.2];
link("fork", "n1", "n2", "n3", "n4", "f6"); link("n3", "n5", "n6", "n7"); link("n1", "f5");
N.e1 = [17.8, 0.2]; N.e2 = [20.0, -4.0]; N.e3 = [18.8, 5.4]; N.e4 = [19.6, 10.0]; N.e5 = [16.0, 14.2]; N.e6 = [13.6, 9.0];
link("f0", "e1", "e2"); link("e1", "e3", "e4", "e5", "e6", "f2"); link("e3", "e6");
N.p1 = [6.6, 8.6]; N.p2 = [12.6, 13.6];
link("fork", "p1"); link("p1", "f3"); link("p1", "p2"); link("p2", "e5");
for (let i = 0; i < 6; i++) { N[`h${i}`] = [PLAZA.u - 2.7 + (i % 3) * 2.7, PLAZA.v - 1.2 + Math.floor(i / 3) * 2.5]; link("p1", `h${i}`); }
N.a40 = [10.0, 5.6]; N.s40 = [RECEPTION.u, RECEPTION.v]; link("f2", "a40", "s40");
export const NODES = N;

const near = new Map(Object.keys(N).map((k) => [k, []]));
for (const [a, b] of L) {
  const d = Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]);
  near.get(a).push([b, d]); near.get(b).push([a, d]);
}
export const LINKS = L;
/** Shortest way along the paths, without the starting point. Null when there is none. */
export function route(from, to) {
  if (from === to) return [];
  const dist = new Map([[from, 0]]), prev = new Map(), open = new Set([from]);
  while (open.size) {
    let k = null;
    for (const o of open) if (k === null || dist.get(o) < dist.get(k)) k = o;
    open.delete(k);
    if (k === to) { const out = []; for (let p = to; p !== from; p = prev.get(p)) out.unshift(p); return out; }
    for (const [b, d] of near.get(k)) {
      // Desks and help spots are places to be, not shortcuts.
      if (b !== to && /^[sh]\d/.test(b)) continue;
      const nd = dist.get(k) + d;
      if (nd < (dist.get(b) ?? Infinity)) { dist.set(b, nd); prev.set(b, k); open.add(b); }
    }
  }
  return null;
}
/** Where free people stroll to. */
export const STROLL = ["f0", "f1", "f2", "f3", "f5", "f6", "f7", "n1", "n2", "n3", "n4", "n5", "n6", "n7", "e1", "e2", "e3", "e4", "e5", "e6", "p2"];
export const HELP = ["h0", "h1", "h2", "h3", "h4", "h5"];
/** Where desks that are not open sit: mats by the cabin, then around the fire. `via` is the path beside it. */
export const REST = [...Array.from({ length: 8 }, (_, i) => ({ u: 4.2 + (i % 4) * 2.1, v: i < 4 ? -13.4 : -11.4, via: "n2" })),
  ...Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4 + 0.35; return { u: FIRE.u + Math.cos(a) * 2.9, v: FIRE.v + Math.sin(a) * 2.75, via: `f${i}` }; })];

/** Which of 8 ways someone faces when moving by (du, dv): 0 toward the viewer, then anticlockwise as seen. */
export const facing = (du, dv) => (Math.round(Math.atan2(du, dv) / (Math.PI / 4)) + 8) % 8;

// Trees and rocks: kind, u, v, size, turn. "front" ones are drawn over people who walk behind them.
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const clear = (u, v, r) => Object.values(N).every(([a, b]) => Math.hypot(a - u, b - v) > r)
  && L.every(([p, q]) => segment(u, v, N[p], N[q]) > r);
function segment(u, v, [a, b], [c, d]) {
  const l = (c - a) ** 2 + (d - b) ** 2 || 1;
  const t = Math.max(0, Math.min(1, ((u - a) * (c - a) + (v - b) * (d - b)) / l));
  return Math.hypot(u - a - t * (c - a), v - b - t * (d - b));
}
export const TREES = [];
const put = (kind, u, v, s, front) => TREES.push({ kind, u, v, s, turn: rnd() * 6.28, front: !!front });
// Behind and beside everything.
for (let i = 0; i < 26; i++) put(rnd() < 0.72 ? "pine" : "leaf", -24 + i * 1.95 + rnd() - 0.5, -18.4 - rnd() * 4.5 - (i % 2) * 2, 0.95 + rnd() * 0.55);
for (let i = 0; i < 9; i++) { put(rnd() < 0.7 ? "pine" : "leaf", -23.4 - rnd() * 3.4, -14 + i * 3.7, 0.85 + rnd() * 0.5); put(rnd() < 0.6 ? "pine" : "leaf", 23.4 + rnd() * 3.4, -14.5 + i * 3.7, 0.85 + rnd() * 0.5); }
// Around the work camp, outside its fence.
for (const [k, u, v, s] of [["pine", -20.4, 16.2, 0.85], ["leaf", -17.2, 17.4, 0.8], ["pine", -14.0, 16.0, 0.7], ["pine", -12.6, 18.4, 0.95], ["leaf", -9.2, 16.6, 0.7],
  ["pine", -6.0, 17.6, 0.9], ["pine", -4.3, 16.0, 0.65], ["leaf", -1.4, 17.8, 0.75], ["pine", -22.8, 9, 1.0], ["pine", -22.9, 1.5, 1.1], ["leaf", -23, -5, 0.9], ["pine", -22.8, -11, 1.05],
  ["pine", 13.6, -17.0, 1.0], ["pine", 15.8, -16.2, 0.85], ["leaf", 18.4, -16.4, 0.9], ["pine", 20.8, -15.6, 1.05], ["pine", 3.7, -17.6, 0.95]]) put(k, u, v, s);
// The free side's own trees, off the paths.
for (const [k, u, v, s] of [["pine", 9.0, -6.3, 0.85], ["pine", 10.6, -5.9, 0.7], ["leaf", 15.8, -3.6, 0.72], ["pine", 21.4, -7.6, 0.95],
  ["pine", 15.7, 3.4, 0.72], ["leaf", 21.8, 2.2, 0.85], ["pine", 16.6, 8.2, 0.85], ["pine", 17.4, 10.4, 0.7],
  ["leaf", 3.9, 5.9, 0.6], ["pine", 3.8, -2.6, 0.72], ["leaf", 21.6, 13.2, 0.9], ["pine", 19.4, 15.6, 0.8], ["pine", 13.0, 17.6, 0.62], ["leaf", 21.5, 7.6, 0.7]]) put(k, u, v, s, true);
export const ROCKS = [];
for (let i = 0, tries = 0; i < 34 && tries < 600; tries++) {
  const u = 3.5 + rnd() * 19, v = -16 + rnd() * 33;
  if (!clear(u, v, 1.0) || Math.hypot((u - POND.u) / POND.ru, (v - POND.v) / POND.rv) < 1.25 || Math.hypot(u - PLAZA.u, v - PLAZA.v) < 5.2
    || Math.hypot(u - RECEPTION.u, v - RECEPTION.v) < 3.2 || Math.hypot(u - FIRE.u, v - FIRE.v) < 3 || Math.hypot(u - CABIN.u, v - CABIN.v) < 5.4) continue;
  ROCKS.push({ kind: ["rock", "bush", "flower", "stump"][i % 4], u, v, s: 0.6 + rnd() * 0.6, turn: rnd() * 6.28 }); i++;
}
