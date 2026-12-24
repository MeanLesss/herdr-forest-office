// install.mjs - set up the Forest office on this computer. Safe to run again, for example after an update.
//   node install.mjs [--projects <folder>] [--dry]
//   --projects <folder>   the folder that holds your projects, to list them in the project menu
//   --dry                 only say what would be done
// It links this mod and its layout into Herdr, and adds the crew's role files to ~\.claude\agents. A role file you already
// have is kept; only front-desk.md is updated, after saving yours as front-desk.md.old.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { CREW, TOOLS, claude, config, die, herdrHome } from "./lib.mjs";
const args = process.argv.slice(2), dry = args.includes("--dry"), i = args.indexOf("--projects"), projects = i < 0 ? null : args[i + 1];
const mod = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), repo = path.resolve(mod, "..", ".."), say = (m) => console.log((dry ? "would: " : "") + m), act = (m, f) => { if (!dry) f(); say(m); };
if (process.platform !== "win32") die("The Forest office works on Windows only for now.");
if (!fs.existsSync(herdrHome)) die(`Herdr's folder was not found (${herdrHome}). Install Herdr and open it once, then run this again.`);
if (i >= 0 && !(projects && fs.existsSync(projects))) die(`No such projects folder: ${projects ?? "(none given)"}`);
console.log(`Claude Code: ${claude()}`);

// 1. The mod. If Herdr already has this very folder, there is nothing to link.
const link = path.join(herdrHome, "mods", "forest-office"), there = fs.lstatSync(link, { throwIfNoEntry: false }), real = (p) => { try { return fs.realpathSync(p).toLowerCase(); } catch { return null; } };
if (there && real(link) === real(mod)) console.log("Mod: already in place");
else {
  if (there && !there.isSymbolicLink()) die(`${link} already exists and is not a link. Move it away first, then run this again.`);
  act(`link ${link} to this folder`, () => { fs.mkdirSync(path.dirname(link), { recursive: true }); if (there) fs.unlinkSync(link); fs.symlinkSync(mod, link, "junction"); });
}
// 2. The layout. Herdr saves your own changes in it, so one that is there is kept.
const layout = path.join(herdrHome, "layouts", "forest.json"), source = path.join(repo, "layouts", "forest.json");
if (fs.existsSync(layout)) console.log("Layout: already there, kept");
else if (!fs.existsSync(source)) die(`${source} is missing. Download the whole project, not only the mod.`);
else act("add the layout", () => { fs.mkdirSync(path.dirname(layout), { recursive: true }); fs.copyFileSync(source, layout); fs.copyFileSync(path.join(repo, "preview.png"), layout.replace(/json$/, "png")); });
// 3. The crew's roles.
const agents = path.join(os.homedir(), ".claude", "agents"), READ = ["ba", "eng-manager"], NO_EDIT = ["reviewer", "qa-runner", "security-engineer", "git-master"];
const EXTRA = { "git-master": "Commit, merge or push only when the job quotes the person asking for exactly that. Never force-push.", devops: "Before anything that changes a server, show the person the exact command and how to undo it, and wait for their yes." };
const role = (m) => `---\nname: ${m.id}\ndescription: ${JSON.stringify(`${m.name}. ${m.job}`)}\n${READ.includes(m.id) ? "tools: Read, Grep, Glob\n" : NO_EDIT.includes(m.id) ? "disallowedTools: Edit, Write, NotebookEdit\n" : ""}---\n\nYou are the ${m.name} of the Forest office. ${m.job}\n\n${m.does.map((d) => `- ${d}.`).join("\n")}\n- Never: ${m.never}.\n${EXTRA[m.id] ? `\n${EXTRA[m.id]}\n` : ""}\nMake the smallest change that does the job. Report what you did, what you checked and what is still open. Never claim a\ncheck you did not see pass. You report to: ${m.reports}.\n`;
if (!dry) fs.mkdirSync(agents, { recursive: true });
let added = 0, kept = 0;
for (const m of CREW) {
  const f = path.join(agents, m.id + ".md"), old = fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null;
  if (m.id === "front-desk") {
    const now = fs.readFileSync(path.join(TOOLS, "agents", "front-desk.md"), "utf8").replaceAll("\r\n", "\n").replaceAll("{{TOOLS}}", TOOLS);
    if (old?.replaceAll("\r\n", "\n") === now) console.log("Front Desk: up to date");
    else act(old ? "update front-desk.md, keeping yours as front-desk.md.old" : "add front-desk.md", () => { if (old) fs.writeFileSync(f + ".old", old); fs.writeFileSync(f, now); });
  } else if (old) kept++; else { if (!dry) fs.writeFileSync(f, role(m)); added++; }
}
say(`roles: ${added} added, ${kept} of yours kept`);
// 4. The projects folder.
if (projects) act(`list the projects in ${path.resolve(projects)}`, () => fs.writeFileSync(path.join(TOOLS, "config.json"), JSON.stringify({ ...config, projects: path.resolve(projects) }, null, 2) + "\n"));
if (!dry) console.log("\nDone. Restart Herdr, press Ctrl+Shift+P and choose the forest layout. Then click Project and pick a folder.");
