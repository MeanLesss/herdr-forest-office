// Forest office: the crew as low-poly 3D people in a forest camp.
//   working   -> at their own desk, inside the fenced work camp
//   needs you -> waving on the red circle
//   done, idle, or terminal open without an agent -> strolling on the free side
//   desk not open -> resting by the cabin
// Click someone: their chat opens above their head and the camera follows them; "Full screen" fills the window. The pictures are rendered by
// app; places come from world.js, job descriptions from crew.js.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, spaces, panes, terminals, run, theme, window, settings, layout, layouts, exec, home, notify, props, shared, setShared, pickFolder, openOverlay, closeOverlay } from "herdr";
import { VIEW, project, station, NODES, STROLL, HELP, REST, route, facing } from "./world.js";
import { CREW, TEAMS } from "./crew.js";
import { PROPS } from "./art.js";

// One Herdr space per project, so the crews never mix and one project keeps working while you look at
// another. Desks are Claude Code sessions.
const SPACE = "forest: ";
const FRONT = "front-desk";
// The scripts are in the app folder here. A mod cannot see its own path, so Node finds them from Herdr's folder.
const FIND = `const p=require("path"),f=require("fs"),e=process.env,h=e.HERDR_APP_HOME||p.join(e.XDG_CONFIG_HOME||p.join(require("os").homedir(),".config"),"herdr-app"),t=p.join(h,"mods","forest-office","app",process.argv[1]);if(!f.existsSync(t)){console.error("Not found: "+t);process.exit(1)}process.argv[1]=t;import(require("url").pathToFileURL(t).href)`;
const tool = (name, args, timeout) => exec("node", ["-e", FIND, name, ...args], { cwd: home(), timeout });
const same = (a, b) => (a ?? "").replace(/[\\/]+$/, "").toLowerCase() === (b ?? "").replace(/[\\/]+$/, "").toLowerCase();
const base = (f) => f.split(/[\\/]/).filter(Boolean).at(-1) ?? f;
const forests = () => spaces().filter((s) => !s.machine && (s.name === "forest" || s.name.startsWith(SPACE)));   // "forest": opened before projects had their own
/** The chosen project's folder. Before the first choice: that of a crew already open, else null. */
const projectFolder = () => shared("forest.project") ?? forests()[0]?.folder ?? null;
const forestOf = (folder) => forests().find((s) => same(s.folder, folder));
/** Its space: the open one, or a free name for a new one. */
function spaceName(folder) {
  const name = SPACE + base(folder), open = forestOf(folder);
  return open?.name ?? (forests().some((s) => s.name === name) ? SPACE + folder : name);
}
function chooseProject(folder) {
  const seen = shared("forest.projects") ?? [];
  setShared("forest.projects", [folder, ...seen.filter((f) => !same(f, folder))].slice(0, 8));
  setShared("forest.project", folder); setShared("forest.chat", null);
  if (side() && !same(side().folder, folder)) shutSide();
  showMap();
}
const openMenu = () => openOverlay({ mod: "forest-office", kind: "popup", width: 380, height: 620, at: { x: 60 * (settings().zoom || 1), y: 46 * (settings().zoom || 1) }, props: { view: "projects" } });
const openArtifacts = (w) => openOverlay({ mod: "forest-office", kind: "popup", width: 480, height: 560, at: { x: Math.max(20, (w ?? 1600) - 700) * (settings().zoom || 1), y: 46 * (settings().zoom || 1) }, props: { view: "artifacts" } });
const VIEWS = { browser: "Browser", phone: "Phone" };   // tabs that are tools, not people
const ART = "mods/forest-office/art/";
const BY_ID = new Map(CREW.map((m) => [m.id, m]));
const RANK = { blocked: 5, working: 4, done: 3, idle: 2, open: 1, off: 0 };
const STATE = {
  blocked: { word: "Needs you", color: "#ff6257" },
  working: { word: "Working", color: "#ffd24a" },
  done: { word: "Finished", color: "#62d68a" },
  idle: { word: "Free", color: "#8fc7ff" },
  open: { word: "Claude not running", color: "#b8c0c8" },
  off: { word: "Desk not open", color: "#7f8a94" },
};
const WALK = 2.3, HURRY = 4.2;   // ground units a second
const BOX = { x: -52, y: -104, w: 104, h: 128 };
const PANEL = 316;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);

/** Everyone with a place on the map: each role, plus extra desks such as "reviewer-2". */
function people(folder = projectFolder()) {
  const tabs = [folder && forestOf(folder)].filter(Boolean).flatMap((s) => s.tabs.map((t) => ({ ...t, space: s.id, folder: s.folder })));
  const status = new Map(), busy = new Set();
  for (const g of agents()) { if (g.status === "working" || g.status === "blocked") busy.add(g.tab); const a = g.status === "error" ? { ...g, status: "blocked" } : g; if ((RANK[a.status] ?? 0) > (RANK[status.get(a.tab)] ?? -1)) status.set(a.tab, a.status); }
  const out = [];
  for (const m of CREW) {
    const mine = tabs.filter((t) => t.name === m.id || (t.name.startsWith(m.id + "-") && /^(\d+|live)$/.test(t.name.slice(m.id.length + 1))));
    if (!mine.length) out.push({ key: m.id, m, tab: null, state: "off", extra: 0 });
    mine.forEach((t, i) => out.push({
      key: i ? t.name : m.id, m, tab: t, extra: i, state: status.get(t.id) ?? "open", busy: busy.has(t.id),
    }));
  }
  return out;
}

/** The part of the window that is showing: "map" or "desk". */
function shownPart() {
  let found = "map";
  const walk = (n) => { if (!n) return; if (n.id === "stage") found = n.active ?? "map"; (n.children ?? []).forEach(walk); };
  walk(layout()); return found;
}
/** A named part of the layout, as it stands with your clicks. */
function part(id, n = layout()) { if (!n) return null; if (n.id === id) return n; for (const c of n.children ?? []) { const f = part(id, c); if (f) return f; } return null; }
/** What the side panel shows: { kind, terminal, space, full }, or null when it is shut. */
function side() {
  const s = part("side"), terminal = part("side-screen")?.content?.terminal; if (!s || s.hidden || !terminal) return null;
  const t = terminals().find((x) => (x.terminal ?? x.address) === terminal);
  return { kind: t?.state !== "finished" ? t?.labels?.["forest.view"] ?? null : null, terminal, folder: t?.labels?.["forest.folder"], full: !!part("stage")?.hidden };
}
function shutSide() { const s = side(); if (!s) return; if (!s.full) keepWidth(s.kind); run("layout.show", { id: "stage" }); run("layout.hide", { id: "side" }); }
const keepWidth = (kind) => { const px = part("side")?.size?.px; if (px && kind) setShared(`forest.width.${kind}`, px); };
function openSide(kind, terminal, width) {
  const was = side(); if (was?.kind && !was.full) keepWidth(was.kind);
  const tree = JSON.parse(JSON.stringify(layout())), s = part("side", tree), stage = part("stage", tree);
  // Herdr takes a terminal's block out of the layout when it ends, so build the panel anew.
  s.children = [{ id: "side-bar", type: "block", size: { px: 38 }, content: { mod: "forest-office", props: { view: "side" } } },
    { id: "side-screen", type: "block", background: "background", radius: 10, border: { width: 1, color: "border" }, focus: { border: { width: 1, color: "accent" } }, content: { terminal } }];
  s.hidden = false; delete stage.hidden;
  s.size = { px: Math.round(shared(`forest.width.${kind}`) ?? (kind === "phone" ? 500 : Math.max(480, width * 0.48))) };
  run("layout.set", { layout: tree }); run("pane.focus", { terminal });
}
const showMap = () => run("layout.select", { stack: "stage", child: "map" });
/** Open someone's chat above their head. The map keeps the window; every view can ask for it. */
function talk(p) { setShared("forest.chat", p.key); showMap(); }
function openDesk(p) {
  setShared("forest.chat", null);
  run("space.select", { id: p.tab.space });
  run("tab.select", { id: p.tab.id });
  run("layout.select", { stack: "stage", child: "desk" });
  const pane = panes().find((x) => x.tab === p.tab.id && x.terminal);
  if (pane) run("pane.focus", { pane: pane.pane });
}

export default class ForestOffice extends View {
  init(_props, cx) {
    this.size = null;
    this.actors = new Map();
    this.hover = null;
    this.pinned = null;
    this.busy = new Set();
    this.confirm = false;
    // The map holds the keyboard while it shows, so typing never lands in a terminal you can't see.
    this.keys = cx.focus_handle();
    if (props()?.view === "projects") { this.listProjects(cx); return; }
    if (props()?.view === "artifacts") { this.listMade(cx); return; }
    cx.timer.every(300, () => {
      if (props()?.view === "bar") { const s = side(), empty = s ? !s.kind : part("side") && !part("side").hidden; if (empty && this.lost) { run("layout.show", { id: "stage" }); run("layout.hide", { id: "side" }); } this.lost = empty && !this.lost; }   // closed with its own Close button
      if (props()?.view === "bar" && window()?.visible !== false) this.askUsage(cx);
      if (!this.opening) return;
      const p = people().find((x) => x.tab?.name === this.opening.id);
      if (p) (shownPart() === "map" ? talk : openDesk)(p);
      if (p || Date.now() > this.opening.until) this.opening = null;
    });
    if (props()?.view !== "map") return;
    try { if (shared("forest.chat.window")) closeOverlay(shared("forest.chat.window")); } catch { /* it closed with the last run */ }
    setShared("forest.chat", null); setShared("forest.chat.window", null);
    cx.timer.every(100, (c) => {
      if (window()?.visible === false) return;
      const here = shownPart() === "map";
      if (here && !this.here) this.keys.focus();
      this.here = here;
      if (this.chat(here && !part("stage")?.hidden)) c.notify();
      if (here && this.step()) c.notify();
    });
  }

  // --- where everyone goes ---------------------------------------------------
  goal(p, taken) {
    // The front desk never leaves the reception, so you always know where to go.
    if (p.m.id === FRONT) return { node: "s40", pose: { working: "work0", blocked: "wave0" }[p.state] ?? "idle0" };
    if (p.state === "working" && !p.extra) return { node: `s${p.m.row}${p.m.col}`, pose: "work0" };
    if (p.state === "working") { const s = station(p.m.row, p.m.col); return { node: `a${p.m.row}${p.m.col}`, end: { u: s.u + 1.5 + 0.3 * p.extra, v: s.v - 0.2 }, pose: "idle0" }; }
    if (p.state === "blocked") return { node: HELP.find((h) => !taken.has(h)) ?? HELP[0], pose: "wave0" };
    return null;
  }

  step() {
    if (this.shown !== projectFolder()) { this.shown = projectFolder(); this.actors.clear(); this.pinned = null; }   // another project, another crew
    const now = Date.now(), list = people(), taken = new Set();
    let changed = false, off = 0;
    for (const [k, a] of this.actors) { if (!list.some((p) => p.key === k)) { this.actors.delete(k); changed = true; } else if (a.goal) taken.add(a.goal); }
    for (const p of list) {
      let a = this.actors.get(p.key);
      const fresh = !a;
      if (fresh) { a = { node: null, u: 0, v: 0, path: [], until: 0, wait: 0, state: null, goal: null, pose: "idle0", dur: 0 }; this.actors.set(p.key, a); changed = true; }
      const rest = p.state === "off" && p.m.id !== FRONT ? REST[off++ % REST.length] : null;
      if (a.state !== p.state || (rest && a.rest !== rest)) {
        // Something about this person changed: pick the place that shows it.
        if (a.goal) taken.delete(a.goal);
        const strolling = (s) => s === "idle" || s === "done" || s === "open";
        if (fresh || p.m.id === FRONT || !(strolling(a.state) && strolling(p.state))) {
          const g = rest ? { node: rest.via, end: rest, pose: "sleep0" } : this.goal(p, taken);
          a.plan = g; a.goal = g?.node ?? null; a.rest = rest; a.wait = 0;
          if (g) taken.add(g.node);
          if (fresh) {
            const free = STROLL.filter((n) => !taken.has(n));
            const n = g?.node ?? pick(free.length ? free : STROLL), at = g?.end ?? { u: NODES[n][0], v: NODES[n][1] };
            Object.assign(a, { node: n, u: at.u, v: at.v, pose: g?.pose ?? pick(["idle0", "idle1", "idle7"]), dur: 0, arrived: true, wait: now + between(300, 5000) });
            if (!g) { a.goal = n; taken.add(n); }
          } else { a.arrived = !g; a.path = null; }   // nowhere special: start strolling at once
        }
        a.state = p.state; changed = true;
      }
      if (now < a.until - 40) continue;                 // still on this stretch
      if (!a.arrived) {
        if (!a.path) {
          a.path = (route(a.node, a.goal) ?? [a.goal]).map((n) => ({ n, u: NODES[n][0], v: NODES[n][1] }));
          if (a.plan?.end) a.path.push({ n: a.goal, u: a.plan.end.u, v: a.plan.end.v });
          const [u, v] = NODES[a.node];                 // off a mat or an extra seat, back to the path first
          if (Math.hypot(u - a.u, v - a.v) > 0.2) a.path.unshift({ n: a.node, u, v });
        }
        const to = a.path.shift();
        if (to) {
          const du = to.u - a.u, dv = to.v - a.v, d = Math.hypot(du, dv);
          a.dur = Math.max(120, d / (a.plan ? HURRY : WALK) * 1000);
          a.pose = `walk${facing(du, dv)}`; a.mid = (a.v + to.v) / 2;
          a.u = to.u; a.v = to.v; a.node = to.n; a.until = now + a.dur; changed = true; continue;
        }
        a.arrived = true; a.mid = null; a.pose = a.plan?.pose ?? pick(["idle0", "idle1", "idle7"]); a.wait = now + between(2500, 9000); changed = true;
      } else if (!a.plan && now > a.wait) {
        const free = STROLL.filter((n) => !taken.has(n) && n !== a.node);
        taken.delete(a.goal); a.goal = pick(free.length ? free : STROLL); taken.add(a.goal); a.path = null; a.arrived = false;
      }
    }
    return changed;
  }

  // --- the chat above someone's head ----------------------------------------------
  /** Where it sits on the map, and the spot under it where the person stands. */
  spot(w, h, k) {
    const free = w - 536 >= 700 ? 536 : 12, room = w - free - 12, pw = Math.round(Math.min(980, room)), ph = Math.round(Math.max(240, Math.min(780, h - 12 - 118 * k - 66)));
    const x = Math.round(free + (room - pw) / 2); return { x, y: 12, w: pw, h: ph, tx: x + pw / 2, ty: 12 + ph + 118 * k + 24 };
  }
  /** Opens, replaces and closes the chat window. The window stays put, so text stays readable and typing is safe: the camera moves. */
  chat(here) {
    const key = shared("forest.chat"), now = Date.now(), p = here && key ? people().find((x) => x.key === key && x.tab) : null;
    if (here && key && !p) setShared("forest.chat", null);
    const terminal = p && panes().find((x) => x.tab === p.tab.id && x.terminal)?.terminal, v = this.view_ && terminal ? this.spot(...this.view_) : null;
    const sig = v ? [key, terminal, v.x, v.w, v.h].join("|") : null;
    if (sig !== this.want) { this.want = sig; this.wantAt = now + (sig && this.win && sig.split("|")[1] === this.win.terminal ? 300 : 0); }   // resizing the window: wait until it settles
    if (this.win && sig === this.win.sig) return false;
    if (!this.win && !sig || now < this.wantAt) return false;
    const old = this.win; this.win = null;
    if (v) {
      const z = settings().zoom || 1, id = openOverlay({ kind: "window", width: v.w, height: v.h, at: { x: v.x * z, y: (v.y + 48) * z }, layout: { type: "column", background: "background", children: [
        { type: "block", size: { px: 42 }, content: { mod: "forest-office", props: { view: "chat", key } } }, { type: "block", padding: [6, 10], content: { terminal } }] } });
      this.win = { id, sig, terminal };
    }
    if (old) try { closeOverlay(old.id); } catch { /* it closes by itself when its chat ends */ }
    setShared("forest.chat.window", this.win?.id ?? null); if (here) this.keys.focus();
    return true;
  }
  /** A new window does not get the keyboard until it is clicked, so until then the map passes your keys on to it. */
  pass(e) {
    if (!this.win) return; const m = e.modifiers ?? {}, held = m.control || m.alt || m.platform, keys = !held && e.key_char && e.key_char.trim() ? e.key_char : e.keystroke;
    if (e.keystroke === "ctrl-v" || e.keystroke === "shift-insert") { notify({ title: "Click inside the chat first, then paste", level: "info" }); return; }
    try { run("terminal.send_key", { terminal: this.win.terminal, keys }); } catch { /* a key alone, such as Shift */ }
  }
  /** The bar on top of it. */
  chatBar() {
    const t = theme(), p = people().find((x) => x.key === props()?.key), row = h_flex().id("chat-bar").size_full().px(10).gap(9).items_center().bg(t.chrome).text_color(t.foreground).border_b(1).border_color(t.border).on_mouse_down("left", (_e, c) => c.stop_propagation());
    if (!p?.tab) return row;
    return row.child(image(`${ART}${p.m.id}.face.webp`).size(30)).child(div().flex_none().font_semibold().text_size(14).child(p.m.name + (p.extra ? ` ${p.extra + 1}` : ""))).child(this.chip(p.state))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(p.m.job))
      .children([p.state === "open" ? this.button("start", this.busy.has(p.tab.name) ? "Starting…" : "Start Claude", (_e, c) => this.start([p.tab.name], c), { icon: "▶" }) : this.stopper("stop-chat", "Stop", p.busy, [p.tab.name], true)])
      .child(this.button("full", "Full screen", () => openDesk(p))).child(this.button("shut", "✕", () => setShared("forest.chat", null)));
  }

  // --- actions ------------------------------------------------------------------
  choose(p, cx) {
    this.chose = Date.now();
    if (p.tab) { this.pinned = null; this.hover = null; if (shared("forest.chat") === p.key) setShared("forest.chat", null); else talk(p); } else { setShared("forest.chat", null); this.pinned = this.pinned === p.key ? null : p.key; }
    cx.notify();
  }

  listProjects(cx) {
    this.found = [];
    cx.spawn(async (cx) => {
      try { const r = await tool("projects.mjs", [], 8000); if (r.code === 0) ({ folder: this.foundIn, found: this.found } = JSON.parse(r.stdout)); } catch { /* the folder button still works */ }
      cx.notify();
    });
  }

  start(ids, cx) {
    const folder = projectFolder();
    if (!folder) { openMenu(); return; }
    const key = ids.join(",") || "all";
    if (this.busy.has(key)) return;
    this.busy.add(key); this.confirm = false; cx.notify();
    cx.spawn(async (cx) => {
      const what = ids.length ? BY_ID.get(ids[0].replace(/-\d+$/, "")).name : "The crew";
      try {
        const args = ["--space", spaceName(folder), "--folder", folder];
        if (ids.length) args.push("--only", ids.join(","));
        const r = await tool("crew-up.mjs", args, 180000);
        if (r.code !== 0) throw new Error((r.stderr || r.stdout).replace(/\u001b\[[0-9;]*m/g, "").trim().split(/\r?\n/).filter(Boolean).slice(0, 3).join(" ").slice(0, 260));
        this.pinned = null;
        // Herdr lists the new tab a moment later; the timer shows it then.
        if (ids.length === 1) this.opening = { id: ids[0], until: Date.now() + 8000 }; else notify({ title: `${what} is open`, level: "success" });
      } catch (e) { notify({ title: `${what} could not start`, body: String(e.message ?? e), level: "error", timeout: 15000 }); }
      this.busy.delete(key); cx.notify();
    });
  }

  /** Claude's own usage report, for the board: every 5 minutes, or at once after a click on it. Costs no usage. */
  askUsage(cx) {
    const tried = shared("forest.usage")?.tried ?? 0, now = Date.now();
    if (this.asking || (now - tried < 300000 && (shared("forest.usage.ask") ?? 0) <= tried)) return;
    this.asking = true;
    cx.spawn(async () => {
      let next;
      try {
        const r = await tool("usage.mjs", [], 60000); if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split(/\r?\n/)[0]);
        next = { ...JSON.parse(r.stdout), at: Date.now() };
      } catch (e) { next = { ...(shared("forest.usage") ?? {}), error: String(e.message ?? e).slice(0, 160) }; }
      setShared("forest.usage", { ...next, tried: Date.now() }); this.asking = false;
    });
  }

  /** Press Esc for these people (no names: everyone busy in this project). Their chats stay open. */
  halt(names, cx) {
    const key = "stop:" + (names.join(",") || "all"), folder = projectFolder(); if (!folder || this.busy.has(key)) return;
    this.busy.add(key); cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await tool("stop.mjs", ["--folder", folder, ...names], 40000);
        if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split(/\r?\n/).slice(0, 3).join(". "));
      } catch (e) { notify({ title: "Not everyone has stopped", body: String(e.message ?? e), level: "error", timeout: 15000 }); }
      this.busy.delete(key); cx.notify();
    });
  }
  /** Red while there is something to stop, else grey. */
  stopper(id, label, on, names, small) {
    const t = theme(), going = this.busy.has("stop:" + (names.join(",") || "all"));
    return h_flex().id(id).flex_none().h(small ? 24 : 30).px(small ? 9 : 11).gap(6).items_center().rounded(small ? 7 : 8).text_size(small ? 12 : 13)
      .bg(on ? "#c8423a" : t.raised).text_color(on ? "#ffffff" : t.muted).when(on, (el) => el.cursor_pointer().hover((s) => s.bg("#df5148"))).when(!on, (el) => el.opacity(0.55))
      .on_mouse_down("left", (_e, c) => c.stop_propagation()).on_click((_e, c) => { c.stop_propagation(); if (on) this.halt(names, c); })
      .child(div().size(8).rounded(2).bg(on ? "#ffffff" : t.muted)).child(going ? "Stopping…" : label);
  }
  stopAll(list) { const n = list.filter((p) => p.busy).length; return this.stopper("stop-all", n ? `Stop all (${n})` : "Stop all", n > 0, []); }

  /** The project's browser or phone, in its own tab. */
  view(kind, cx) {
    const folder = projectFolder(); if (!folder) { openMenu(); return; }
    if (side()?.kind === kind) { shutSide(); cx.notify(); return; }
    if (this.busy.has(kind)) return; this.busy.add(kind); cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await tool("view-up.mjs", [kind, "--folder", folder], 60000);
        if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split(/\r?\n/)[0]);
        const terminal = r.stdout.trim().split(/\s+/).at(-1);
        openSide(kind, terminal, this.barW ?? 1600);
      } catch (e) { notify({ title: `${VIEWS[kind]} could not open`, body: String(e.message ?? e), level: "error", timeout: 15000 }); }
      this.busy.delete(kind); cx.notify();
    });
  }
  views(row) { const now = side()?.kind; for (const k of Object.keys(VIEWS)) row.child(this.button(k, this.busy.has(k) ? "Opening…" : VIEWS[k], (_e, c) => this.view(k, c), { strong: k === now })); row.child(this.button("artifacts", "Artifacts", () => projectFolder() ? openArtifacts(this.barW) : openMenu())); }
  /** The strip above the side panel. */
  sideBar() {
    const t = theme(), s = side(), row = h_flex().size_full().px(4).pb(6).gap(8).items_center().text_color(t.foreground).text_size(13); if (!s) return row;
    return row.child(div().font_semibold().child(VIEWS[s.kind] ?? "")).child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(s.folder ? base(s.folder) : ""))
      .child(this.button("full", s.full ? "Beside the chat" : "Full screen", () => { if (s.full) { run("layout.resize", { id: "side", px: shared(`forest.width.${s.kind}`) ?? 640 }); run("layout.show", { id: "stage" }); } else { keepWidth(s.kind); run("layout.resize", { id: "side", weight: 1 }); run("layout.hide", { id: "stage" }); } run("pane.focus", { terminal: s.terminal }); }))
      .child(this.button("hide", "Hide", () => shutSide()));
  }

  render(cx) { const v = props()?.view; return v === "bar" ? this.bar(cx) : v === "side" ? this.sideBar(cx) : v === "chat" ? this.chatBar(cx) : v === "nothing" ? div() : v === "projects" ? this.projects(cx) : v === "artifacts" ? this.artifacts(cx) : this.map(cx); }

  // --- choosing a project -----------------------------------------------------------
  projects() {
    const t = theme(), now = projectFolder(), done = () => { if (props()?.overlay) closeOverlay(props().overlay); };
    const open = forests().map((s) => s.folder), recent = (shared("forest.projects") ?? []).filter((f) => !open.some((o) => same(o, f)));
    const rest = (this.found ?? []).filter((f) => ![...open, ...recent].some((o) => same(o, f)));
    const row = (f, i, group) => {
      const list = group === "open" ? people(f) : [], n = (s) => list.filter((p) => p.state === s).length;
      const says = [n("blocked") && [`${n("blocked")} need you`, STATE.blocked.color], n("working") && [`${n("working")} working`, STATE.working.color], group === "open" && !n("blocked") && !n("working") && [`${list.filter((p) => p.tab).length} open`, t.muted]].filter(Boolean);
      return h_flex().id(`${group}-${i}`).px(10).py(6).gap(8).items_center().rounded(8).cursor_pointer().when(same(f, now), (el) => el.bg(t.raised)).hover((s) => s.bg(t.hover))
        .on_click(() => { chooseProject(f); done(); })
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().truncate().child(base(f))).when(group !== "found", (el) => el.child(div().text_size(11).text_color(t.muted).truncate().child(f))))
        .children(says.map(([text, color]) => div().flex_none().text_size(11).text_color(color).child(text)))
        .when(same(f, now), (el) => el.child(div().flex_none().text_color("#7fd08f").child("✓")));
    };
    const group = (name, list, key) => list.length ? [div().px(10).pt(8).pb(3).text_size(12).text_color(t.muted).font_semibold().child(name), ...list.map((f, i) => row(f, i, key))] : [];
    return v_flex().size_full().p(8).gap(6).text_color(t.foreground)
      .child(div().px(10).pt(4).font_semibold().text_size(14).child("Which project should the crew work on?"))
      .child(v_flex().id("list").flex_1().min_h(0).overflow_y_scrollbar().children([...group("Crews open now", open, "open"), ...group("Recent", recent, "recent"), ...(rest.length ? group(this.foundIn, rest, "found") : [])]))
      .child(h_flex().child(this.button("browse", "Choose another folder…", () => pickFolder({ prompt: "Use this project" }).then((f) => { if (f) chooseProject(f); done(); }), { strong: true })));
  }

  // --- what the crew made -------------------------------------------------------------
  listMade(cx) {
    this.made = null; this.failed = null;
    cx.spawn(async (cx) => {
      try { const r = await tool("artifacts.mjs", ["--folder", projectFolder()], 40000); if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split(/\r?\n/)[0]); this.made = JSON.parse(r.stdout); }
      catch (e) { this.made = []; this.failed = String(e.message ?? e).slice(0, 200); }
      cx.notify();
    });
  }
  showMade(x, how, cx) {
    const folder = projectFolder(), overlay = props()?.overlay;
    cx.spawn(async () => {
      try {
        const r = await tool("artifacts.mjs", ["--folder", folder, how, x.file ?? x.url], 60000);
        if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split(/\r?\n/)[0]);
        const terminal = r.stdout.trim(); if (terminal) openSide("browser", terminal, (window()?.width ?? 1600) / (settings().zoom || 1));
        if (how === "--open" && overlay) closeOverlay(overlay);
      } catch (e) { notify({ title: `Could not open ${x.title}`, body: String(e.message ?? e), level: "error", timeout: 15000 }); }
    });
  }
  artifacts() {
    const t = theme(), two = (n) => String(n).padStart(2, "0"), list = this.made ?? [], pages = this.kinds !== "all" ? list.filter((x) => x.kind !== "Document") : list;
    const when = (ms) => { const d = new Date(ms), n = new Date(); return d.toDateString() === n.toDateString() ? `Today ${two(d.getHours())}:${two(d.getMinutes())}` : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
    const row = (x, i) => h_flex().id(`made-${i}`).px(10).py(7).gap(10).items_center().rounded(8).cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, c) => this.showMade(x, "--open", c))
      .child(div().flex_none().w(74).text_size(11).text_color(x.kind === "Document" ? t.muted : "#7fd08f").child(x.kind))
      .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().truncate().child(x.title)).child(div().text_size(11).text_color(t.muted).truncate().child(`${when(x.at)} · ${x.file ?? "claude.ai, opens in your browser"}`)))
      .when(!!x.file, (el) => el.child(this.button(`where-${i}`, "Folder", (e, c) => { c.stop_propagation(); this.showMade(x, "--reveal", c); })));
    const tab = (id, label) => this.button(id, label, (_e, c) => { this.kinds = id; c.notify(); }, { strong: (this.kinds ?? "visual") === id });
    const says = !this.made ? "Looking…" : this.failed ? `Could not look: ${this.failed}` : !pages.length ? "Nothing here yet. Pages, pictures and documents the crew makes for this project show up here, wherever they were saved." : null;
    return v_flex().size_full().p(8).gap(6).text_color(t.foreground)
      .child(h_flex().px(10).pt(4).gap(8).items_center().child(div().flex_1().min_w(0).truncate().font_semibold().text_size(14).child(`Made for ${base(projectFolder() ?? "")}`)).child(tab("visual", "Pages & pictures")).child(tab("all", `All (${list.length})`)))
      .children(says ? [div().px(10).py(8).text_size(13).text_color(t.muted).child(says)] : [])
      .child(v_flex().id("made").flex_1().min_h(0).overflow_y_scrollbar().children(pages.map(row)));
  }

  // --- top bar --------------------------------------------------------------------
  button(id, label, on, { icon, strong } = {}) {
    const t = theme();
    return h_flex().id(id).h(30).px(11).gap(7).items_center().rounded(8).cursor_pointer().text_size(13)
      .bg(strong ? "#3f8f4f" : t.raised).text_color(strong ? "#ffffff" : t.foreground)
      .hover((s) => s.bg(strong ? "#4ba65d" : t.hover))
      .on_mouse_down("left", (_e, c) => c.stop_propagation()).on_click(on)
      .when(!!icon, (el) => el.child(div().text_size(15).child(icon))).child(label);
  }

  bar() {
    const t = theme(), w = window(), list = people(), desk = shownPart() === "desk";
    const small = this.barW && this.barW < 1500;
    const row = h_flex().id("bar").on_size_change((s, c) => { const w = s.width / (settings().zoom || 1); if (w !== this.barW) { this.barW = w; c.notify(); } }).size_full().px(12).gap(10).items_center().bg(t.chrome).text_color(t.foreground).text_size(13);
    const stop = (el) => el.on_mouse_down("left", (_e, c) => c.stop_propagation());
    if (desk) {
      const space = spaces().find((s) => s.active), tab = space?.tabs.find((x) => x.active), p = list.find((x) => x.tab?.id === tab?.id);
      row.child(this.button("back", "Back to the forest", () => showMap(), { icon: "←", strong: true }));
      if (p) {
        row.child(image(`${ART}${p.m.id}.face.webp`).size(38)).child(v_flex().flex_1().min_w(0).overflow_hidden()
          .child(h_flex().gap(8).items_center().child(div().font_semibold().text_size(14).child(p.m.name + (p.extra ? ` ${p.extra + 1}` : ""))).child(this.chip(p.state)).child(div().text_size(12).text_color(t.muted).truncate().child(base(projectFolder()))))
          .child(div().text_size(12).text_color(t.muted).truncate().child(p.m.job)));
        if (p.state === "open") row.child(this.button("start", this.busy.has(p.tab.name) ? "Starting…" : "Start Claude", (_e, c) => this.start([p.tab.name], c), { icon: "▶" }));
        row.child(this.stopper("stop-one", "Stop", p.busy, [p.tab.name]));
        const open = list.filter((x) => x.tab), i = open.indexOf(p), go = (d) => openDesk(open[(i + d + open.length) % open.length]);
        if (open.length > 1) row.child(this.button("prev", "‹", () => go(-1))).child(this.button("next", "›", () => go(1)));
      } else row.child(h_flex().flex_1().min_w(0).gap(8).items_center().child(div().font_semibold().text_size(14).child(VIEWS[tab?.name] ?? tab?.name ?? "")).child(div().text_color(t.muted).truncate().child(space?.folder ? base(space.folder) : space?.name ?? "")));
      row.child(this.stopAll(list)); this.views(row);
    } else {
      const n = (s) => list.filter((p) => p.state === s).length;
      row.child(image("mods/forest-office/art/git-master.face.webp").size(36)).when(!small, (el) => el.child(div().font_semibold().text_size(15).child("Forest office")))
        .child(this.button("project", projectFolder() ? `Project: ${base(projectFolder())}  ▾` : "Choose a project  ▾", openMenu, { strong: !projectFolder() }));
      const others = forests().filter((s) => !same(s.folder, projectFolder())).filter((s) => people(s.folder).some((p) => p.state === "blocked"));
      if (others.length) row.child(h_flex().id("elsewhere").cursor_pointer().gap(6).items_center().text_color(STATE.blocked.color).on_mouse_down("left", (_e, c) => c.stop_propagation()).on_click(() => chooseProject(others[0].folder)).child(`${base(others[0].folder)} needs you`));
      row.child(div().flex_1());
      for (const s of ["blocked", "working", "done", "idle", "open"]) if (n(s) || s === "working" || s === "blocked") row.child(h_flex().gap(6).items_center().px(9).h(26).rounded(13).bg(t.raised)
        .child(div().size(8).rounded(4).bg(STATE[s].color)).child(`${n(s)} ${s === "blocked" ? "need you" : s === "open" ? "standing by" : STATE[s].word.toLowerCase()}`));
      row.child(this.stopAll(list));
      const front = list.find((p) => p.m.id === FRONT);
      row.child(this.button("chat", this.busy.has(FRONT) ? "Opening…" : "Chat with Front Desk", (_e, c) => { if (front.state === "off" || front.state === "open") this.start([FRONT], c); else talk(front); }, { strong: true }));
      this.views(row);
      row.child(this.button("crew", this.busy.has("all") ? "Starting…" : this.confirm ? `Yes, open ${CREW.filter((m) => !m.onCall).length} Claude desks` : "Start the crew", (_e, c) => {
        if (!this.confirm) { this.confirm = true; c.notify(); return; }
        this.start([], c);
      }, { icon: "▶", strong: this.confirm }));
      if (this.confirm) row.child(this.button("no", "Cancel", (_e, c) => { this.confirm = false; c.notify(); }));
      if (!small && layouts().includes("office")) row.child(this.button("old", "Old office", () => run("layout.switch", { name: "office" })));
    }
    const ctl = (id, icon, cmd) => stop(h_flex().id(id).size(30).items_center().justify_center().rounded(6).cursor_pointer().text_color(t.muted).hover((s) => s.bg(t.hover)).on_click(() => run(cmd)).child(svg(`mods/tabs/${icon}.svg`).size(16)));
    if (w?.buttons) row.child(ctl("min", "win-min", "window.minimize")).child(ctl("max", w.maximized ? "win-restore" : "win-max", "window.maximize")).child(ctl("close", "win-close", "window.close"));
    return row;
  }

  chip(state) {
    const s = STATE[state];
    return h_flex().flex_none().gap(5).items_center().px(7).h(18).rounded(9).bg("#00000040").text_size(11).text_color(s.color).child(div().size(6).rounded(3).bg(s.color)).child(s.word);
  }

  // --- the map ----------------------------------------------------------------------
  map(cx) {
    const list = people(), root = h_flex().id("forest").track_focus(this.keys).on_key_down((e, c) => { c.stop_propagation(); this.pass(e); }).size_full().min_w(0).overflow_hidden().bg("#4a9150").on_size_change((s, c) => { const z = settings().zoom || 1; this.size = { w: s.width / z, h: s.height / z }; c.notify(); });
    if (!this.size) return root;
    if (list.some((p) => !this.actors.has(p.key))) this.step();
    const wide = this.size.w >= 1240, w = this.size.w - (wide ? PANEL : 0), h = this.size.h;
    const k = Math.max(0.2, Math.min(w / VIEW.safe.w, h / VIEW.safe.h));
    this.view_ = [w, h, k];
    const X = (x) => w / 2 + x * k, Y = (y) => h / 2 + (y - VIEW.safe.cy) * k;
    const at = (el, x, y, ww, hh) => el.absolute().left(X(x)).top(Y(y)).w(ww * k).h(hh * k);
    // While you talk to someone the camera follows them: the whole forest slides, in step with their walk.
    const outer = div().id("outside").relative().w(w).h(h).flex_none().overflow_hidden()
      .on_click(() => { if (shared("forest.chat") && Date.now() - (this.chose ?? 0) > 250) setShared("forest.chat", null); }),   // beside the chat: hide it; on a person: that click is theirs
       talking = shared("forest.chat"), star = talking && list.some((p) => p.key === talking && p.tab) ? this.actors.get(talking) : null, sp = star && this.spot(w, h, k);
    { const g = star && project(star.u, star.v), x = g ? Math.round(sp.tx - X(g.x)) : 0, y = g ? Math.round(sp.ty - Y(g.y)) : 0, left = star ? star.until - Date.now() : 0;
      if (!this.cam || this.cam.x !== x || this.cam.y !== y) this.cam = { x, y, who: talking, dur: this.cam?.who !== talking ? Math.max(450, left) : left > 60 ? left : 250 }; }
    const slide = { duration: this.cam.dur, easing: "linear" }, scene = div().id("world").absolute().left(this.cam.x).top(this.cam.y).w(w).h(h).transition("left", slide).transition("top", slide);
    scene.child(at(image(ART + "wide.webp"), VIEW.wide.x, VIEW.wide.y, VIEW.wide.w, VIEW.wide.h));
    scene.child(at(image(ART + "map.webp"), -VIEW.full.w / 2, -VIEW.full.h / 2, VIEW.full.w, VIEW.full.h));

    // Lights on the ground: gold under a working desk, red under someone waiting for you.
    for (const p of list) {
      if (p.state !== "working" && p.state !== "blocked") continue;
      const a = this.actors.get(p.key); if (!a?.arrived) continue;
      const g = project(a.u, a.v + (p.state === "working" ? 0.5 : 0));
      scene.child(at(image(ART + (p.state === "working" ? "glow" : "alarm") + ".webp"), g.x - 108, g.y - 72, 216, 144).loop("opacity", { from: 0.45, to: 1, period: 1500 }));
    }
    const shown = this.hover ?? this.pinned, ring = shown ?? talking;
    { const shown = ring, a = shown && this.actors.get(shown); if (a) { const g = project(a.u, a.v); scene.child(at(image(ART + "pick.webp"), g.x - 54, g.y - 36, 108, 72)); } }

    const things = PROPS.map((p) => ({ v: p.v, el: () => at(image(`${ART}${p.name}.webp`), p.x, p.y, p.w, p.h) }));
    for (const p of list) { const a = this.actors.get(p.key); if (a) things.push({ v: a.mid ?? a.v, el: () => this.person(p, a, k, X, Y) }); }
    things.sort((a, b) => a.v - b.v);
    scene.children(things.map((t) => t.el()));
    this.signs(scene, list, k, X, Y);
    for (const p of list) { const a = this.actors.get(p.key); if (a) scene.child(this.tag(p, a, k, X, Y)); }
    const who = list.find((p) => p.key === shown), a = who && this.actors.get(shown);
    if (a && !star) scene.child(this.card(who, a, w, h, X, Y, k));
    outer.child(scene).child(this.board(w));
    if (star) outer.child(div().absolute().left(sp.tx - 11).top(sp.y + sp.h - 9).text_size(22).text_color(theme().chrome).child("▼"));
    return root.child(outer).when(wide, (el) => el.child(this.crew(list)));
  }

  /** Slides between two places without this script running. */
  moving(el, a) { return a.dur ? el.transition("left", { duration: a.dur, easing: "linear" }).transition("top", { duration: a.dur, easing: "linear" }) : el; }

  person(p, a, k, X, Y) {
    const g = project(a.u, a.v, a.pose === "work0" ? 0.14 : 0);
    const el = div().id(`p-${p.key}`).absolute().left(X(g.x + BOX.x)).top(Y(g.y + BOX.y)).w(BOX.w * k).h(BOX.h * k);
    const face = div().id(`hit-${p.key}`).absolute().left(24 * k).top(14 * k).w(56 * k).h(100 * k).cursor_pointer()
      .on_click((_e, c) => this.choose(p, c))
      .on_hover((on, c) => { if (on) this.hover = p.key; else if (this.hover === p.key) this.hover = null; c.notify(); });
    return this.moving(el, a).child(image(`${ART}${p.m.id}.${a.pose}.webp`).size_full()).child(face);
  }

  tag(p, a, k, X, Y) {
    const g = project(a.u, a.v), s = STATE[p.state], work = a.pose === "work0", ww = 128;
    const quiet = p.state === "off" || p.state === "open";
    const el = div().id(`t-${p.key}`).absolute().left(X(g.x) - ww / 2).top(Y(g.y + (work ? 48 : 12))).w(ww).h(20);
    const mark = { blocked: "!", done: "✓" }[p.state];
    if (mark && a.arrived) el.child(div().absolute().left(ww / 2 - 11).top(-140 * k).loop("top", { from: -140 * k, to: -148 * k, period: 700 })
      .child(h_flex().size(22).rounded(11).items_center().justify_center().bg(s.color).text_color("#ffffff").font_semibold().text_size(14).child(mark)));
    if (work) el.child(div().absolute().left(ww / 2 + 24 * k).top(-146 * k).child(h_flex().w(34).h(18).rounded(9).items_center().justify_center().bg("#fff8dc").text_color("#7a5a10").font_semibold().text_size(12).child(div().frames(["•", "• •", "• • •"], 320))));
    return this.moving(el, a).child(h_flex().size_full().justify_center().child(
      h_flex().h(18).px(7).gap(5).rounded(9).items_center().bg(quiet ? "#10201599" : "#102015d9").text_size(11).text_color(quiet ? "#dbe4dc" : "#ffffff")
        .child(div().size(7).rounded(4).bg(s.color)).child(p.m.short + (p.extra ? ` ${p.extra + 1}` : ""))));
  }

  signs(scene, list, k, X, Y) {
    const n = (...s) => list.filter((p) => p.m.id !== FRONT && s.includes(p.state)).length;
    const sign = (u, v, text, bg, fg = "#ffffff") => { const g = project(u, v); scene.child(div().absolute().left(X(g.x)).top(Y(g.y)).child(h_flex().h(24).px(10).rounded(6).items_center().bg(bg).text_color(fg).font_semibold().text_size(12).child(text))); };
    sign(-6.6, -19.4, `Work camp: ${n("working")} working now`, "#7a4d2aee");
    sign(PLAZA_SIGN.u, PLAZA_SIGN.v, `Needs you: ${n("blocked")}`, n("blocked") ? "#d8433aee" : "#7a3a34cc");
    sign(14.2, -10.9, `Free side: ${n("idle", "done", "open")}`, "#2f6b3dee");
    if (n("off")) sign(2.9, -9.3, `Not open: ${n("off")}`, "#46525ccc");
    TEAMS.slice(0, 4).forEach((name, r) => { const s = station(r, 0), g = project(s.u + 1.75, s.v + 1.95); scene.child(div().absolute().left(X(g.x)).top(Y(g.y)).text_size(Math.max(10, 13 * k)).font_semibold().text_color("#4c3a22").child(name)); });
  }

  /** The wooden board above the work camp: how much of the Claude plan is used and left. Click: look again. */
  board(w) {
    const u = shared("forest.usage"), wide = Math.min(500, w - 24), limits = (u?.limits ?? []).slice(0, 3), waiting = (shared("forest.usage.ask") ?? 0) > (u?.tried ?? 0);
    const title = (n) => n === "session" ? "Now (5 hours)" : n === "week (all models)" ? "This week" : n.charAt(0).toUpperCase() + n.slice(1);
    const clock = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
    const cell = (wide - 34 - 18 * (limits.length - 1)) / Math.max(1, limits.length);
    const meter = (l) => {
      const used = Math.max(0, Math.min(100, Math.round(l.used))), color = used >= 90 ? "#ff8a80" : used >= 70 ? "#ffd24a" : "#8be39a";
      return v_flex().w(cell).flex_none().gap(4)
        .child(h_flex().items_center().child(div().flex_1().min_w(0).truncate().text_size(12).text_color("#f3dfc0").child(title(l.name))).child(div().flex_none().text_size(16).font_semibold().text_color(color).child(`${100 - used}% left`)))
        .child(div().relative().w(cell).h(9).rounded(5).bg("#3a2412").overflow_hidden().child(div().absolute().left(0).top(0).h(9).rounded(5).w(cell * used / 100).bg(color)))
        .child(div().truncate().text_size(11).text_color("#e2c69c").child(`${used}% used${l.resets ? ` · resets ${l.resets}` : ""}`));
    };
    const note = waiting || !u ? "Checking…" : u.error ? `Could not check: ${u.error}` : `${u.day ? `Last 24 hours: ${u.day} · ` : ""}checked ${clock(u.at)}`;
    return v_flex().id("board").absolute().left(12).top(12).w(wide).px(14).py(9).gap(7).rounded(10).bg("#74491ff2").border(3).border_color("#54331a").shadow_md().cursor_pointer().hover((s) => s.bg("#80532af2"))
      .on_click(() => setShared("forest.usage.ask", Date.now()))
      .child(h_flex().gap(10).items_center().child(div().flex_none().text_size(13).font_semibold().text_color("#fff3da").child("Claude usage")).child(div().flex_1().min_w(0).truncate().text_size(11).text_color("#e2c69c").child(note)))
      .children(limits.length ? [h_flex().gap(18).children(limits.map(meter))] : []);
  }

  jobText(m, t) {
    return v_flex().gap(5).text_size(12)
      .child(div().text_size(13).child(m.job))
      .children(m.does.map((d) => h_flex().gap(7).items_start().child(div().flex_none().text_color("#7fd08f").child("✓")).child(div().flex_1().min_w(0).child(d))))
      .child(h_flex().gap(7).items_start().child(div().flex_none().text_color("#ff8a7f").child("✕")).child(div().flex_1().min_w(0).child(`Never: ${m.never.charAt(0).toLowerCase()}${m.never.slice(1)}`)))
      .child(div().text_color(t.muted).child(`Reports to: ${m.reports}`));
  }

  card(p, a, w, h, X, Y, k) {
    const t = theme(), g = project(a.u, a.v), cw = 290, ch = p.tab ? 232 : 268, right = X(g.x) + 44 * k + 10;
    const left = right + cw < w - 8 ? right : X(g.x) - 44 * k - 10 - cw;
    const top = Math.max(8, Math.min(h - ch - 8, Y(g.y) - ch * 0.7));
    return v_flex().id("card").absolute().left(Math.max(8, left)).top(top).w(cw).p(13).gap(9).rounded(12).bg(t.popover).border(1).border_color(t.border).text_color(t.foreground)
      .child(h_flex().gap(10).items_center().child(image(`${ART}${p.m.id}.face.webp`).size(42)).child(v_flex().gap(3).child(div().font_semibold().text_size(14).child(p.m.name)).child(h_flex().child(this.chip(p.state)))))
      .child(this.jobText(p.m, t))
      .child(p.tab ? div().text_size(12).font_semibold().text_color("#7fd08f").child("Click to chat")
        : this.pinned === p.key ? h_flex().gap(8).child(this.button("open-one", this.busy.has(p.m.id) ? "Starting…" : "Open this desk", (_e, c) => this.start([p.m.id], c), { strong: true })).child(this.button("shut", "Close", (_e, c) => { this.pinned = null; c.notify(); }))
          : div().text_size(12).text_color(t.muted).child("Click to open this desk"));
  }

  crew(list) {
    const t = theme();
    const row = (p) => h_flex().id(`c-${p.key}`).px(10).py(4).gap(10).items_center().rounded(8).cursor_pointer()
      .when((this.hover ?? this.pinned ?? shared("forest.chat")) === p.key, (el) => el.bg(t.hover)).hover((s) => s.bg(t.hover))
      .on_click((_e, c) => this.choose(p, c))
      .on_hover((on, c) => { if (on) this.hover = p.key; else if (this.hover === p.key) this.hover = null; c.notify(); })
      .child(div().flex_none().size(40).rounded(8).overflow_hidden().bg(p.m.color + "44").child(image(`${ART}${p.m.id}.face.webp`).size(40)))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(6).items_center().child(div().flex_none().size(8).rounded(4).bg(STATE[p.state].color)).child(div().truncate().text_size(13).font_semibold().child(p.m.name + (p.extra ? ` ${p.extra + 1}` : ""))))
        .child(div().text_size(11).text_color(t.muted).truncate().child(p.m.job)))
      .when(!!p.tab, (el) => el.child(this.stopper(`x-${p.key}`, "Stop", p.busy, [p.tab.name], true)));
    return v_flex().id("crew").w(PANEL).h_full().flex_none().bg(t.chrome).border_l(1).border_color(t.border).text_color(t.foreground).overflow_y_scrollbar().p(8)
      .children([4, 0, 1, 2, 3].map((r) => [TEAMS[r], r]).map(([name, r]) => v_flex().pb(8).child(div().px(10).pt(4).pb(3).text_size(12).text_color(t.muted).font_semibold().child(name)).children(list.filter((p) => p.m.row === r).map(row))));
  }
}
const PLAZA_SIGN = { u: 5.4, v: 16.9 };
