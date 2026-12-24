// ask.mjs - give one forest desk a job and print its answer. Used by the Front Desk, and by desks that need help.
//
//   node app\ask.mjs --status            every desk: state, and what it is for
//   node ...\ask.mjs <role> <<'JOB' ... JOB                         send the job on stdin, wait, print the answer
//   node ...\ask.mjs <role> --collect                               wait for work already under way, print its answer
//   node ...\ask.mjs <role>-2 <<'JOB' ... JOB                       hire a second (or third) person of that role; Front Desk only
//   node ...\ask.mjs <role>-2 --release                             close that extra desk once it is free
//   ... --minutes 60   how long to wait       --space forest        default: the space this runs in
//
// A closed desk is opened first; a busy one is waited for, so jobs queue.
// Between desks (not from the Front Desk): waits 9 minutes by default, so it fits in one command; no asking someone
// who is waiting for you; help for a helper stops at two steps; git-master and devops only take jobs from the Front Desk.
// Exit codes: 0 answered, 1 failed, 9 the desk needs the person, 10 still working when time ran out.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url"; import { createHash } from "node:crypto";
import { ALONE, CREW, MAX_BUSY, MAX_PER_ROLE, STATE, core, die, env, herdr, isClaude, person, spaces, terminal } from "./lib.mjs";

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf("--" + n); return i < 0 ? null : args[i + 1]; };
const me = process.env.HC_TERMINAL_ID, all = spaces();
const space = opt("space") ?? all.find((s) => me && s.tabs.some((t) => t.terminals.some((x) => x.terminal === me)))?.name ?? die("Say which project's crew: --space \"forest: <folder name>\"");
const tab = spaces().find((s) => s.name === space)?.tabs.find((t) => me && t.terminals.some((x) => x.terminal === me))?.name ?? "front-desk";
const caller = person(tab) ?? person("front-desk"), peer = caller.id !== "front-desk";
const desk = (id) => { for (const x of spaces().find((s) => s.name === space)?.tabs.find((t) => t.name === id)?.terminals ?? []) { const t = terminal(x.terminal); if (t?.state === "live" && isClaude(t)) return t; } return null; };
const word = (t) => !t ? "not open" : { working: "working", blocked: "needs the person", error: "stopped with an error" }[t.status?.state] ?? "free";

if (args.includes("--status")) {
  for (const m of CREW) if (m.id !== "front-desk") { const t = desk(m.id); console.log(`${m.id} | ${word(t)}${t?.status?.msg ? ` (${t.status.msg})` : ""} | ${m.job} Never: ${m.never}.`); if (!ALONE.includes(m.id)) for (let n = 2; n <= MAX_PER_ROLE; n++) { const x = desk(`${m.id}-${n}`); if (x) console.log(`${m.id}-${n} | ${word(x)} | extra ${m.name}`); } }
  process.exit(0);
}
const id = args[0], m = id === "front-desk" ? null : person(id); if (!m) die(`Which desk? Up to ${MAX_PER_ROLE} of a role as <role>-2, <role>-3, but only one of: ${ALONE.join(", ")}. Desks: ${CREW.filter((x) => x.id !== "front-desk").map((x) => x.id).join(", ")}`);
if (args.includes("--release")) {
  if (m.num < 2) die("Only extra desks, such as reviewer-2, are closed this way."); if (peer) die("Only the Front Desk closes extra desks.");
  const x = desk(id); if (!x) die(`${m.name} is not open.`); if (word(x) !== "free") die(`${m.name} is ${word(x)}, so it stays open.`);
  herdr("do", "tab.close", "--id", spaces().find((s) => s.name === space).tabs.find((t) => t.name === id).id, "--confirmed", "true"); console.log(`${m.name} went home.`); process.exit(0);
}
const collect = args.includes("--collect"), end = Date.now() + Number(opt("minutes") ?? (peer ? 9 : 60)) * 60000, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const job = collect ? "" : fs.readFileSync(0, "utf8").trim(); if (!collect && !job) die("Put the job on stdin."); if (job.length > 12000) die("That job is too long to paste. Put the details in a file and name its path.");

// Who is asking whom right now, one small file per running ask. A file whose program has ended does not count.
const notes = path.join(STATE, "forest-asks", createHash("sha256").update(space).digest("hex").slice(0, 12)); fs.mkdirSync(notes, { recursive: true });
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(notes, f), "utf8")); } catch { return null; } }, alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const asks = () => fs.readdirSync(notes).filter((f) => f.startsWith("ask-")).map((f) => [f, read(f)]).filter(([f, a]) => { if (a && alive(a.pid)) return true; if (a) fs.rmSync(path.join(notes, f), { force: true }); return false; }).map(([, a]) => a);
if (peer) {
  if (id === caller.id) die("That is your own desk.");
  if (m.num > 1 && !desk(id)) die("Only the Front Desk hires extra people. Say in your answer how you would split the work.");
  if (["git-master", "devops"].includes(id)) die(`Only the Front Desk gives jobs to ${m.name}. Say in your answer what is needed.`);
  const seen = new Set(), waits = (a) => a === caller.id || (!seen.has(a) && (seen.add(a), asks().some((x) => x.from === a && waits(x.to))));
  if (waits(id)) die(`${m.name} is waiting for your answer, so it cannot help you now. Finish with what you have and say what is missing.`);
  const above = asks().filter((x) => x.to === caller.id && x.from !== "front-desk").map((x) => x.from);
  if (above.some((a) => asks().some((x) => x.to === a && x.from !== "front-desk"))) die("This job has already been passed on twice. Finish with what you have and say what is missing.");
}
const mine = path.join(notes, `ask-${process.pid}.json`), lock = path.join(notes, `busy-${id}.json`), kept = path.join(notes, `job-${caller.id}-${id}.json`); let held = false;
fs.writeFileSync(mine, JSON.stringify({ from: caller.id, to: id, pid: process.pid }));
process.on("exit", () => { fs.rmSync(mine, { force: true }); if (held) fs.rmSync(lock, { force: true }); });
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => process.exit(1));
/** One sender at a time per desk, so two jobs never land in the same prompt. */
async function claim() {
  for (;;) {
    try { fs.writeFileSync(lock, JSON.stringify({ pid: process.pid }), { flag: "wx" }); held = true; return; } catch (e) { if (e.code !== "EEXIST") throw e; }
    const h = read(path.basename(lock)); if (h && !alive(h.pid)) { fs.rmSync(lock, { force: true }); continue; }
    if (Date.now() > end) die(`${m.name} is busy with other jobs, so yours was NOT given. Try again later.`, 10);
    await sleep(1000);
  }
}
if (!collect && !peer) {
  const now = new Set(asks().filter((x) => x.to !== id).map((x) => x.to)); for (const x of spaces().find((s) => s.name === space)?.tabs ?? []) if (x.name !== "front-desk" && x.name !== id && person(x.name) && word(desk(x.name)) === "working") now.add(x.name);
  if (now.size >= MAX_BUSY) die(`${now.size} people are already working, which is the most at once. This job was NOT given. Try again when someone is free.`, 10);
}
if (!collect) await claim();
let t = desk(id);
if (!t) {
  if (collect) die(`${m.name} is not open.`);
  const r = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), "crew-up.mjs"), "--space", space, "--only", id], { encoding: "utf8", env, windowsHide: true });
  if (r.status !== 0) die((r.stderr || r.stdout).trim());
  for (let i = 0; i < 40 && !(t = desk(id))?.status; i++) await sleep(500);
  if (!t?.status) die(`${m.name} opened but Claude did not start. Look at the ${id} desk.`);
}
const now = () => terminal(t.address) ?? die(`${m.name}'s desk was closed.`);
const needs = (x) => die(`NEEDS THE PERSON: ${m.name} is waiting at the ${id} desk${x.status.msg ? `: ${x.status.msg}` : ""}. They must answer there. Afterwards run: ask.mjs ${id} --collect`, 9);
/** Until the desk stops working. */
async function settled() {
  for (;;) {
    const x = now(); if (!isClaude(x)) die(`${m.name}'s Claude session ended.`);
    if (x.status?.state === "blocked") needs(x);
    if (x.status?.state !== "working") return x;
    if (Date.now() > end) die(`STILL WORKING: ${m.name} has not finished. Later run: ask.mjs ${id} --collect`, 10);
    await sleep(1000);
  }
}
/** Claude's saved conversation for this desk. */
function lines() {
  const id = t.argv.join(" ").match(/--(?:session-id|resume)'? '?([0-9a-f-]{36})/)?.[1], root = path.join(os.homedir(), ".claude", "projects");
  const f = !id ? null : fs.readdirSync(root).map((d) => path.join(root, d, id + ".jsonl")).find((p) => fs.existsSync(p));
  return f ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];
}
const said = (l) => l.type === "assistant" && !l.isSidechain ? (l.message?.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim() : "";

// Its answer is what it said last after our job and before the next prompt someone gave it.
const prompt = (l) => l.type === "user" && !l.isSidechain && !l.isMeta && (typeof l.message?.content === "string" || (l.message?.content ?? []).some((c) => c.type === "text"));
let from = collect ? read(path.basename(kept))?.from ?? 0 : 0;
if (!collect || !from) await settled();
if (!collect) {
  from = lines().length; fs.writeFileSync(kept, JSON.stringify({ from })); const turn = now().turn;
  if (!isClaude(now())) die(`${m.name}'s Claude session ended.`);
  // A desk that has just opened may refuse for a few seconds. Then nothing was typed, so it is safe to send again.
  for (let i = 0; ; i++) {
    try { core(["send", t.address, `[${caller.name}] ${job}`], 90000); break; }
    catch (e) { if (i < 30 && /nothing was typed/.test(e.message) && /still start/.test(e.message)) { await sleep(1000); continue; } die(`Could not reach ${m.name}: ${e.message}`); }
  }
  for (let i = 0; i < 40; i++) { const x = now(); if (x.turn !== turn || ["working", "blocked", "error"].includes(x.status?.state)) break; await sleep(250); }
}
const part = () => { const all = lines().slice(from); if (!from) return { all, over: false }; const a = all.findIndex(prompt), b = a < 0 ? -1 : all.findIndex((l, i) => i > a && prompt(l)); return { all: b < 0 ? all : all.slice(0, b), over: b >= 0 }; };
const last = part().over ? now() : await settled();
if (!part().over && last.status?.state === "error") die(`${m.name} stopped: ${last.status.msg ?? "unknown error"}`);
let answer = ""; for (let i = 0; i < 12 && !answer; i++) { answer = part().all.map(said).filter(Boolean).at(-1) ?? ""; if (!answer) await sleep(250); }
if (!answer) die(`${m.name} finished, but its answer was not found. Read its screen: hc read ${t.address}`);
console.log(answer);
