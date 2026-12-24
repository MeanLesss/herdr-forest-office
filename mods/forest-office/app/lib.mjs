// lib.mjs - shared by crew-up.mjs and ask.mjs: the crew list, and calling Herdr.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
export const local = process.env.LOCALAPPDATA;
export const die = (m, code = 1) => { console.error(m); process.exit(code); };
export const { CREW } = await import("../crew.js");
/** This folder, wherever it was put, written so that it works in Bash too. */
export const TOOLS = path.dirname(fileURLToPath(import.meta.url)).replaceAll("\\", "/");
/** Optional choices in config.json, here; see config.example.json. */
export const config = (() => { const f = path.join(TOOLS, "config.json"); if (!fs.existsSync(f)) return {}; try { return JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")); } catch (e) { die(`config.json is not valid JSON (write \\\\ for each \\ in a path): ${e.message}`); } })();
/** Where the browser's sign-ins and the notes about running jobs are kept. */
export const STATE = config.state || path.join(local, "herdr-forest-office");
// This may be started from inside another Claude session: its variables must not reach the desks.
export const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC)/i.test(k) || /^claude$/i.test(k)));
export const call = (exe, a, timeout = 20000) => {
  const r = spawnSync(exe, a, { encoding: "utf8", env, timeout, windowsHide: true });
  if (r.error || r.status !== 0) throw new Error(`${path.basename(exe)} ${a.slice(0, 2).join(" ")}: ${(r.stderr || r.stdout || r.error?.message || "failed").trim().slice(0, 300)}`);
  return r.stdout.trim();
};
const program = (name) => [...(process.env.PATH ?? "").split(";").map((d) => path.join(d, name + ".exe")), path.join(local, "Programs", name === "hc" ? "herdr-core" : name, name + ".exe")].find((p) => fs.existsSync(p)) ?? die(`${name} not found`);

const app = program("herdr-app"), hc = program("hc");
export const herdr = (...a) => { const o = call(app, a); try { return JSON.parse(o); } catch { die("Unexpected answer from herdr-app: " + o.slice(0, 200)); } };
export const core = (a, timeout) => call(hc, a, timeout);
export const terminal = (t) => { try { return JSON.parse(core(["get", t])); } catch { return null; } };
// Only the program in front counts. Herdr starts Claude inside PowerShell, so once Claude quits the same
// terminal is a shell, where a pasted job would run as commands.
export const isClaude = (t) => t?.state === "live" && /^claude(\.exe)?$/i.test(t.foreground?.name ?? "");
/** The shell left behind after Claude quit in a desk's tab. */
export const leftover = (t) => /^(powershell|pwsh)(\.exe)?$/i.test(t.foreground?.name ?? "") && /claude\.exe'? '?--agent/.test((t.argv ?? []).join(" "));
export const spaces = () => { try { return herdr("ls").spaces.filter((s) => !s.machine); } catch (e) { die("Open the Herdr window first. " + e.message); } };
/** Extra people of one role: "reviewer-2", "reviewer-3". One each of those who guard commits, servers and the plan. */
export const MAX_PER_ROLE = 3, MAX_BUSY = 6, ALONE = ["front-desk", "git-master", "devops", "eng-manager", "board"];
/** The person behind a desk id, with their number, or null. */
export function person(id) {
  const [, role, n] = String(id ?? "").match(/^(.+?)(?:-(\d+))?$/) ?? [], m = CREW.find((x) => x.id === role), num = n ? Number(n) : 1;
  if (!m || (n && (num < 2 || num > MAX_PER_ROLE || ALONE.includes(role)))) return null;
  return { ...m, role, num, id, name: n ? `${m.name} ${n}` : m.name };
}
/** The newest Claude Code on this computer: installed on its own, with npm, or the one the desktop app keeps up to date. */
export function claude() {
  const dirs = (d) => { try { return fs.readdirSync(d).map((n) => path.join(d, n)); } catch { return []; } }, roaming = process.env.APPDATA ?? "";
  const found = [path.join(os.homedir(), ".local", "bin", "claude.exe"), path.join(roaming, "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"), ...(process.env.PATH ?? "").split(";").filter(Boolean).map((d) => path.join(d, "claude.exe"))];
  for (const app of [path.join(roaming, "Claude"), ...dirs(path.join(local, "Claude-Data"))]) for (const v of dirs(path.join(app, "claude-code"))) for (const b of [v, ...dirs(v)]) found.push(path.join(b, "claude.exe"));
  const num = (v) => v.split(".").reduce((n, x) => n * 10000 + Number(x), 0);
  const list = [...new Set(found)].filter((p) => fs.existsSync(p)).flatMap((p) => {
    const named = p.match(/claude-code\\(\d+\.\d+\.\d+)/)?.[1];
    try { return [{ p, v: num(named ?? call(p, ["--version"]).match(/\d+\.\d+\.\d+/)[0]) }]; } catch { return []; }
  });
  return list.sort((a, b) => b.v - a.v)[0]?.p ?? die("Claude Code was not found. Install it from https://claude.com/claude-code");
}
/** Herdr's own folder: layouts, mods, settings. */
export const herdrHome = process.env.HERDR_APP_HOME || path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "herdr-app");
