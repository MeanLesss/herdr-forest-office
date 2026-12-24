// stop.mjs - stop what forest desks are doing now (Esc, as you would press it). Their chats stay open.
//   node app\stop.mjs --folder <project> [tab name ...]     no names: everyone who is busy there
// Only touches crew tabs of that project's forest space, and only while Claude there says it is busy. Exit code 1 if someone is still busy.
import path from "node:path";
import { CREW, core, die, spaces, terminal } from "./lib.mjs";

const args = process.argv.slice(2), at = args.indexOf("--folder"); if (at < 0 || !args[at + 1]) die("Say which project: --folder <path>");
const [, dir] = args.splice(at, 2), key = (f) => path.resolve(f).toLowerCase();
const crew = (n) => CREW.some((m) => n === m.id || (n.startsWith(m.id + "-") && /^(\d+|live)$/.test(n.slice(m.id.length + 1))));
const tabs = spaces().filter((s) => (s.name === "forest" || s.name.startsWith("forest: ")) && s.folder && key(s.folder) === key(dir)).flatMap((s) => s.tabs).filter((t) => crew(t.name) && (!args.length || args.includes(t.name)));
const busy = (t) => t?.state === "live" && ["working", "blocked"].includes(t.status?.state), wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Esc again only while still busy: at an empty prompt a second Esc opens the rewind menu. */
async function stop(name, id) {
  for (let i = 0; i < 3; i++) {
    core(["keys", id, "esc"]);
    for (let n = 0; n < 8; n++) { await wait(400); if (!busy(terminal(id))) { console.log(`${name}: stopped`); return true; } }
  }
  console.error(`${name} is still busy`); return false;
}
const todo = tabs.flatMap((t) => t.terminals.filter((x) => busy(terminal(x.terminal))).map((x) => [t.name, x.terminal]));
if (!todo.length) console.log("Nobody is busy");
process.exit((await Promise.all(todo.map((x) => stop(...x)))).every(Boolean) ? 0 : 1);
