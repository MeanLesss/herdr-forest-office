// bake.mjs - render the forest office in 3D and pack it for the Herdr mod.
//
//   node app\bake.mjs              everything
//   node ...\bake.mjs map                                     only the map, trees and desks
//   node ...\bake.mjs crew [--only ba,reviewer]               only people
//   ... --timeout 180    seconds (default 170)
//
// Positions come from the mod's world.js, people from its crew.js. Raw frames go to
// the temp folder, in forest-bake. Needs a Chromium (puppeteer's cache or Chrome) and Python with Pillow.
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf("--" + n); return i < 0 ? d : args[i + 1]; };
const what = args.filter((a, i) => /^(map|crew)$/.test(a) && !/^--/.test(args[i - 1] ?? "")); if (!what.length) what.push("map", "crew");
const mod = path.join(here, "..");
const raw = path.join(os.tmpdir(), "forest-bake"); fs.rmSync(raw, { recursive: true, force: true }); fs.mkdirSync(raw, { recursive: true });
const find = () => { const c = process.env.PUPPETEER_CACHE_DIR || path.join(os.homedir(), ".cache", "puppeteer"), out = [];
  for (const v of fs.existsSync(path.join(c, "chrome-headless-shell")) ? fs.readdirSync(path.join(c, "chrome-headless-shell")) : []) out.push(path.join(c, "chrome-headless-shell", v, "chrome-headless-shell-win64", "chrome-headless-shell.exe"));
  return [...out.reverse(), ...[process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean).map((d) => path.join(d, "Google", "Chrome", "Application", "chrome.exe"))].find((p) => fs.existsSync(p)); };
const chrome = find(); if (!chrome) { console.error("No Chromium found"); process.exit(1); }
let finish; const ended = new Promise((r) => { finish = r; }); let saved = 0;
const body = async (req) => { const b = []; for await (const c of req) b.push(c); return Buffer.concat(b); };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (req.method === "POST") {
    const b = await body(req);
    if (p.startsWith("/save/") && /^[\w.-]+\.png$/.test(p.slice(6))) { fs.writeFileSync(path.join(raw, p.slice(6)), b); saved++; }
    else if (p === "/done") { fs.writeFileSync(path.join(raw, "props.json"), b); finish(null); } else if (p === "/fail") finish(b.toString());
    return res.end("ok");
  }
  const f = p === "/" ? path.join(here, "index.html") : /^\/mod\/(world|crew)\.js$/.test(p) ? path.join(mod, p.slice(5)) : /^\/(scene\.js|vendor\/three\.(module|core)\.js)$/.test(p) ? path.join(here, p) : null;
  if (!f) { res.statusCode = 404; return res.end(); }
  res.setHeader("content-type", f.endsWith("html") ? "text/html" : "text/javascript"); res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const t0 = Date.now(), only = opt("only"), url = `http://127.0.0.1:${server.address().port}/?what=${what.join(",")}${only ? "&only=" + only : ""}`;
const profile = path.join(raw, "profile");
const c = spawn(chrome, ["--headless", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--no-first-run", `--user-data-dir=${profile}`, "--remote-debugging-port=0", url], { stdio: "ignore" });
const timer = setTimeout(() => finish("timed out after " + saved + " images"), Number(opt("timeout", 170)) * 1000);
const err = await ended; clearTimeout(timer); spawnSync("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore" }); server.close();
if (err) { console.error("FAILED: " + err); process.exit(1); }
console.log(`rendered ${saved} images in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
const r = spawnSync("python", ["-B", path.join(here, "pack.py"), raw, mod, what.join(",")], { stdio: "inherit" }); process.exit(r.status ?? 1);
