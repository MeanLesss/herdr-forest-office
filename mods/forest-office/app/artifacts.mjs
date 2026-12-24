// artifacts.mjs - what the crew made for a project: pages, pictures and documents, wherever they were saved.
//   node app\artifacts.mjs --folder <project>                  list, newest first, as JSON
//   node ...\artifacts.mjs --folder <project> --open <path or link>                       show it; prints the side browser's terminal, if used
//   node ...\artifacts.mjs --folder <project> --reveal <path>                             show the file in Explorer
// It reads Claude Code's own chats of that project: files a chat wrote, files its commands created, and pages it published.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url";
import { call, core, die } from "./lib.mjs";

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf("--" + n); return i < 0 ? null : args[i + 1]; };
const folder = opt("folder") ? path.resolve(opt("folder")) : die("Say which project: --folder <path>");
const KIND = { html: "Page", htm: "Page", svg: "Picture", png: "Picture", jpg: "Picture", jpeg: "Picture", webp: "Picture", gif: "Picture", pdf: "PDF", mp4: "Video", webm: "Video", md: "Document", docx: "Document", xlsx: "Spreadsheet", csv: "Spreadsheet", pptx: "Slides" };
const kindOf = (f) => KIND[path.extname(f).slice(1).toLowerCase()], IN_PANEL = new Set(["Page", "Picture", "PDF", "Video"]);
const LINK = /^https:\/\/claude\.ai\/[\w\-/.?=&%]+$/;

function chats() {
  const root = path.join(os.homedir(), ".claude", "projects"), name = folder.replace(/[^a-z0-9]/gi, "-").toLowerCase(), out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith(".jsonl")) out.push(p); } };
  for (const d of fs.existsSync(root) ? fs.readdirSync(root) : []) if (d.toLowerCase() === name) walk(path.join(root, d));
  return out;
}

function list() {
  const found = new Map(), links = new Map();
  const add = (file, when, made) => {
    file = path.resolve(folder, file); const kind = kindOf(file), key = file.toLowerCase(); if (!kind || found.has(key)) return;
    let s; try { s = fs.statSync(file); } catch { return; }
    if (!s.isFile() || (made && s.birthtimeMs < when - 60000)) return;   // a command that only read an older file did not make it
    let title = path.basename(file);
    if (kind === "Page") { const b = Buffer.alloc(4096), fd = fs.openSync(file, "r"); const n = fs.readSync(fd, b, 0, 4096, 0); fs.closeSync(fd); title = b.toString("utf8", 0, n).match(/<title[^>]*>([^<]+)/i)?.[1].trim() || title; }
    found.set(key, { title, kind, file, at: s.mtimeMs });
  };
  for (const chat of chats()) {
    const publishing = new Map();
    for (const line of fs.readFileSync(chat, "utf8").split("\n")) {
      if (!line.includes('"tool_use"') && !(publishing.size && line.includes("claude.ai"))) continue;
      let d; try { d = JSON.parse(line); } catch { continue; }
      const when = Date.parse(d.timestamp) || 0, content = d.message?.content; if (!Array.isArray(content)) continue;
      for (const b of content) {
        if (b.type === "tool_use") {
          const i = b.input ?? {};
          if (b.name === "Write" && typeof i.file_path === "string") add(i.file_path, when);
          else if ((b.name === "Bash" || b.name === "PowerShell") && typeof i.command === "string") {
            for (const [p] of i.command.matchAll(/(?:[a-z]:[\\/]|\/[a-z]\/)[^"'`<>|*?\r\n;]*?\.(?:html?|svg|png|jpe?g|webp|gif|pdf|mp4|webm|docx|xlsx|pptx)\b/gi)) add(p.replace(/^\/([a-z])\//i, "$1:/"), when, true);
          } else if (/artifact/i.test(b.name) && /publish|create|^Artifact$/i.test(b.name)) publishing.set(b.id, i.title);
        } else if (b.type === "tool_result" && publishing.has(b.tool_use_id)) {
          const url = JSON.stringify(b.content).match(/https:\/\/claude\.ai\/[^\s"\\)<>]+/)?.[0];
          if (url && LINK.test(url)) links.set(url, { title: publishing.get(b.tool_use_id) || links.get(url)?.title || "Published page", kind: "Published", url, at: when });
        }
      }
    }
  }
  return [...found.values(), ...links.values()].sort((a, b) => b.at - a.at);
}

const outside = (target) => spawn("rundll32", ["url.dll,FileProtocolHandler", target], { detached: true, stdio: "ignore" }).unref();
const wanted = opt("open") ?? opt("reveal");
if (!wanted) { console.log(JSON.stringify(list().slice(0, 200))); process.exit(0); }
if (LINK.test(wanted)) { outside(wanted); process.exit(0); }   // needs your own claude.ai sign-in, so your normal browser
const file = path.resolve(wanted); if (!kindOf(file) || !fs.existsSync(file)) die("That file is no longer there: " + file);
if (opt("reveal")) { spawn("explorer.exe", [`/select,"${file}"`], { detached: true, stdio: "ignore", windowsVerbatimArguments: true }).unref(); process.exit(0); }
if (!IN_PANEL.has(kindOf(file))) { outside(file); process.exit(0); }
const url = pathToFileURL(file).href, up = opt("viewer") ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "view-up.mjs");
const ours = () => JSON.parse(core(["ls", "--json"])).terminals.filter((t) => t.state === "live" && t.name?.startsWith("forest-browser-")).map((t) => t.address);
const before = new Set(ours()), id = call(process.execPath, [up, "browser", "--folder", folder, "--url", url]).split(/\s+/).at(-1);
if (before.has(id)) { core(["keys", id, "ctrl+l", "ctrl+u"]); core(["send", id, url]); }   // already open: type the address there
console.log(id);
