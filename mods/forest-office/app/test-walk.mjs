// Runs the mod's walking code without Herdr: random status changes for 16 people over 10 simulated minutes.
//   node app\test-walk.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const mod = fileURLToPath(new URL("..", import.meta.url)), dir = fs.mkdtempSync(path.join(os.tmpdir(), "walk-"));
for (const f of ["world.js", "crew.js", "art.js"]) fs.copyFileSync(path.join(mod, f), path.join(dir, f));
fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
fs.writeFileSync(path.join(dir, "kit.js"), "export class View{}; export const div=0,svg=0,image=0,v_flex=0,h_flex=0;");
fs.writeFileSync(path.join(dir, "herdr.js"), `export const S={tabs:[],agents:[]};const n=()=>null;export const agents=()=>S.agents,spaces=()=>[{id:"o",name:"forest: x",machine:null,folder:"x",tabs:S.tabs}];export const layouts=()=>[];export {agents as terminals,n as panes,n as run,n as theme,n as window,n as settings,n as layout,n as exec,n as home,n as notify,n as props,n as setShared,n as pickFolder,n as openOverlay,n as closeOverlay};export const shared=()=>"x";`);
fs.writeFileSync(path.join(dir, "main.js"), fs.readFileSync(path.join(mod, "main.js"), "utf8").replace(/"gpui-(kit|base)"/g, '"./kit.js"').replace('"herdr"', '"./herdr.js"'));
const load = (f) => import(pathToFileURL(path.join(dir, f)).href);
const { default: Office } = await load("main.js"), { S } = await load("herdr.js"), { CREW } = await load("crew.js"), W = await load("world.js");
let now = 1e6; Date.now = () => now;
const o = new Office(); Object.assign(o, { actors: new Map() });
const want = new Map(), since = new Map(); let changes = 0, bad = [], slowest = 0;
const set = (id, s) => { want.set(id, s); since.set(id, now); S.tabs = [...want].filter(([, v]) => v !== "off").map(([k]) => ({ id: "t" + k, name: k })); S.agents = [...want].filter(([, v]) => !["off", "open"].includes(v)).map(([k, v]) => ({ tab: "t" + k, status: v })); };
for (const m of CREW) set(m.id, "open");
const STATES = ["working", "blocked", "done", "idle", "open", "off"];
for (let i = 0; i < 6000; i++) {
  now += 100; if (i % 25 === 0) { set(CREW[(i * 7) % CREW.length].id, STATES[Math.floor(Math.random() * 6)]); changes++; }
  o.step();
  for (const m of CREW) {
    const a = o.actors.get(m.id), s = want.get(m.id);
    if (![a.u, a.v].every(Number.isFinite) || !a.pose) bad.push(`${m.id} lost at ${i}`);
    const inCamp = a.u < W.RIVER.at(a.v) - 1.2, st = W.station(m.row, m.col);
    const right = m.id === "front-desk" ? a.arrived && a.u === st.u && a.v === st.v && a.pose === ({ working: "work0", blocked: "wave0" }[s] ?? "idle0") : s === "working" ? a.arrived && a.pose === "work0" && Math.hypot(a.u - st.u, a.v - st.v) < 0.1 : s === "blocked" ? a.arrived && a.pose === "wave0" : s === "off" ? a.arrived && a.pose === "sleep0" : !inCamp;
    const late = now - since.get(m.id);
    if (right) { if (!since.get(m.id + "!") || since.get(m.id + "!") < since.get(m.id)) { slowest = Math.max(slowest, late); since.set(m.id + "!", now); } }
    else if (late > 45000) bad.push(`${m.id} ${s} but at ${a.u.toFixed(1)},${a.v.toFixed(1)} ${a.pose}`);
  }
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(`${changes} status changes, ${bad.length} problems, slowest to reach the right place ${(slowest / 1000).toFixed(1)}s`);
if (bad.length) { console.log([...new Set(bad)].slice(0, 8).join("\n")); process.exit(1); }
