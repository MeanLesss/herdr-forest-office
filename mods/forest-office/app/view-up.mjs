// view-up.mjs - start (or find) a project's browser or phone and print its terminal, for the forest's side panel.
//   node app\view-up.mjs browser|phone --folder <path> [--url localhost:3000] [--read-only]
// They run without a tab: Herdr would also size a tab's terminal for the main area, and the picture would not fit.
import path from "node:path"; import { fileURLToPath } from "node:url"; import { createHash } from "node:crypto"; import { core, die, terminal } from "./lib.mjs";
const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf("--" + n); return i < 0 ? null : args[i + 1]; }, kind = args[0], folder = opt("folder") && path.resolve(opt("folder"));
if (!["browser", "phone"].includes(kind) || !folder) die("Usage: view-up.mjs browser|phone --folder <path> [--url <address>]");
const name = `forest-${kind}-${createHash("sha256").update(folder.toLowerCase()).digest("hex").slice(0, 8)}`, old = terminal(name);
if (old?.state === "live") { console.log(old.address); process.exit(0); }
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), kind === "browser" ? "view-web.mjs" : "view-phone.mjs");
const r = JSON.parse(core(["run", "--json", "--bg", "--rm", "--no-parent", "--no-notify", "--name", name, "--cwd", folder, "--label", `forest.view=${kind}`, "--label", `forest.folder=${folder}`, "--", process.execPath, file, ...(opt("url") ? [opt("url")] : []), ...(args.includes("--read-only") ? ["--read-only"] : [])]));
console.log(r.address);
