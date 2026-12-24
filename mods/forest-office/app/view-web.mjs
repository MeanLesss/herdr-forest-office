// view-web.mjs - a browser inside a Herdr terminal: a hidden Chrome with its own profile, shown live.
//   node app\view-web.mjs [url]        works for the current folder's project
// It never touches your normal Chrome. Sign-ins made here stay in the state folder (see config.example.json).
import { pathToFileURL } from "node:url"; import fs from "node:fs"; import path from "node:path"; import { spawn, spawnSync } from "node:child_process"; import { createHash } from "node:crypto";
import { Screen, plain } from "./screen.mjs"; import { STATE } from "./lib.mjs";
const chrome = ["Google\\Chrome\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe"].flatMap((p) => [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean).map((d) => path.join(d, p))).find((p) => fs.existsSync(p));
if (!chrome) { console.error("Chrome or Edge was not found."); process.exit(1); }
const home = path.join(STATE, "forest-browser", `${path.basename(process.cwd()).replace(/[^\w.-]/g, "_")}-${createHash("sha256").update(process.cwd().toLowerCase()).digest("hex").slice(0, 6)}`), saved = path.join(home, "last-url.txt"); fs.mkdirSync(home, { recursive: true });
const START = "data:text/html," + encodeURIComponent(`<body style="font:16px system-ui;display:grid;place-items:center;height:90vh;color:#556;background:#f4f7f2"><div style="text-align:center"><h2 style="color:#2f6b3d">Forest browser</h2>Click the address at the top and type one, such as <b>localhost:3000</b></div>`);
let url = "", phone = false, typing = null, dialog = null, current = null, note = ""; const pages = [], from = (t) => { t = t.trim(); return /^(https?|file):\/\//i.test(t) ? t : /^[a-z]:[\\/]/i.test(t) ? pathToFileURL(t).href : /^(localhost|127\.0\.0\.1|\[::1\]|[\w-]+\.(localhost|test))(:\d+)?([/?#]|$)/i.test(t) || /^\d+\.\d+\.\d+\.\d+/.test(t) ? "http://" + t : /^[^\s]+\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(t) ? "https://" + t : "https://www.google.com/search?q=" + encodeURIComponent(t); };

// Chrome is driven through a private pipe, so no other program can connect to it.
const c = spawn(chrome, ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${path.join(home, "profile")}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars=false", "--mute-audio", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], windowsHide: true });
let id = 0, tail = Buffer.alloc(0); const wait = new Map();
const send = (method, params = {}, session = current?.session) => new Promise((ok, bad) => { wait.set(++id, { ok, bad }); c.stdio[3].write(JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) }) + "\0"); });
const go = (m, p, s) => send(m, p, s).catch(() => {});
c.stdio[4].on("data", (d) => { tail = Buffer.concat([tail, d]); for (let i; (i = tail.indexOf(0)) >= 0;) { const m = JSON.parse(tail.subarray(0, i)); tail = tail.subarray(i + 1); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w?.bad(new Error(m.error.message)) : w?.ok(m.result); } else event(m); } });
c.stdio[3].on("error", () => {}); c.on("exit", () => { if (pages.length) process.exit(0); scr.say("This project's browser is already open somewhere else. Close that one first."); }); process.on("exit", () => { try { spawnSync("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); } catch { /* already gone */ } });

// A page's drop-down list is a separate window that a hidden Chrome cannot show, so draw one in the page.
const SELECT = `addEventListener("mousedown",e=>{const s=e.target.closest?.("select");if(!s||s.multiple||s.size>1||s.disabled)return;e.preventDefault();s.focus();document.getElementById("__fl")?.remove();const r=s.getBoundingClientRect(),b=document.createElement("div");b.id="__fl";b.style.cssText="position:fixed;z-index:2147483647;background:#fff;color:#111;border:1px solid #999;box-shadow:0 6px 20px #0004;overflow:auto;font:14px system-ui;max-height:300px;left:"+r.left+"px;min-width:"+r.width+"px;"+(r.bottom+300>innerHeight&&r.top>300?"bottom:"+(innerHeight-r.top)+"px":"top:"+r.bottom+"px");[...s.options].forEach((o,i)=>{const d=document.createElement("div");d.textContent=o.text;d.style.cssText="padding:6px 12px;cursor:pointer;"+(i===s.selectedIndex?"background:#dfe9ff;":"")+(o.disabled?"color:#aaa":"");d.onmousedown=v=>{v.preventDefault();v.stopPropagation();if(o.disabled)return;s.selectedIndex=i;s.dispatchEvent(new Event("input",{bubbles:true}));s.dispatchEvent(new Event("change",{bubbles:true}));b.remove()};b.append(d)});document.documentElement.append(b);const off=v=>{if(!b.contains(v.target)){b.remove();removeEventListener("mousedown",off,true)}};setTimeout(()=>addEventListener("mousedown",off,true))},true)`;

const scr = new Screen({
  size: () => fit(), text: (t) => { if (dialog) return; if (typing !== null) { typing += t; draw(); } else if ([...t][0].length > 1) go("Input.insertText", { text: t }); else press({ key: t, text: t }); },
  paste: (t) => { if (typing !== null) { typing += t.replace(/\s+/g, " "); draw(); } else go("Input.insertText", { text: t }); },
  key: (k) => {
    if (dialog) { if (k.key === "Enter" || k.key === "Escape") { go("Page.handleJavaScriptDialog", { accept: k.key === "Enter" || dialog.type === "alert", promptText: dialog.defaultPrompt }); dialog = null; draw(); } return; }
    if (k.ctrl && k.key === "q") process.exit(0); if (k.ctrl && k.key === "l") return address(); if (k.key === "F5" || (k.ctrl && k.key === "r")) return go("Page.reload"); if (k.alt && k.key === "ArrowLeft") return step(-1); if (k.alt && k.key === "ArrowRight") return step(1);
    if (typing !== null) { if (k.key === "Enter") { const t = typing; typing = null; if (t.trim()) open(from(t)); draw(); } else if (k.key === "Escape") { typing = null; draw(); } else if (k.key === "Backspace") { typing = [...typing].slice(0, -1).join(""); draw(); } else if (k.ctrl && k.key === "u") { typing = ""; draw(); } return; }
    if (k.ctrl && k.key === "c") return copy(); press(k);
  },
  mouse: (m) => {
    if (dialog || (!m.inside && !m.held && !(!m.down && !m.move))) return; if (typing !== null && m.down && !m.move) { typing = null; draw(); }
    const p = { x: m.x, y: m.y, modifiers: mods(m) }, button = ["left", "middle", "right"][m.button] ?? "none";
    if (m.wheel) return go("Input.dispatchMouseEvent", { ...p, type: "mouseWheel", deltaX: 0, deltaY: m.wheel * 60 });
    if (m.move) { if (Date.now() - (scr.mv ?? 0) < 20) return; scr.mv = Date.now(); return go("Input.dispatchMouseEvent", { ...p, type: "mouseMoved", button: m.held ? button : "none", buttons: m.held ? 1 : 0 }); }
    if (m.down) { const again = Date.now() - (scr.dn ?? 0) < 400 && Math.hypot(m.x - scr.dx, m.y - scr.dy) < 6; scr.n = again ? scr.n + 1 : 1; scr.dn = Date.now(); scr.dx = m.x; scr.dy = m.y; }
    go("Input.dispatchMouseEvent", { ...p, type: m.down ? "mousePressed" : "mouseReleased", button, buttons: m.down ? 1 : 0, clickCount: scr.n ?? 1 });
  },
});
const mods = (k) => (k.alt ? 1 : 0) | (k.ctrl ? 2 : 0) | (k.shift ? 8 : 0), CODE = { Enter: 13, Backspace: 8, Tab: 9, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35, PageUp: 33, PageDown: 34, Delete: 46, Insert: 45, F12: 123 };
function press(k) {
  const letter = /^[a-z0-9]$/i.test(k.key), vk = CODE[k.key] ?? (letter ? k.key.toUpperCase().charCodeAt(0) : 0), text = k.text ?? (k.key === "Enter" ? "\r" : undefined), commands = k.ctrl ? { a: ["selectAll"], x: ["cut"], z: ["undo"], y: ["redo"] }[k.key] : undefined;
  if (k.ctrl && k.key === "x") copy();
  const e = { key: k.key, code: letter ? (/\d/.test(k.key) ? "Digit" : "Key") + k.key.toUpperCase() : k.key, windowsVirtualKeyCode: vk, modifiers: mods(k) }; go("Input.dispatchKeyEvent", { ...e, type: text ? "keyDown" : "rawKeyDown", text, commands }); go("Input.dispatchKeyEvent", { ...e, type: "keyUp" });
}
async function copy() { const r = await go("Runtime.evaluate", { expression: "(()=>{const a=document.activeElement;return a&&a.selectionStart!=null&&a.type!=='password'?a.value.slice(a.selectionStart,a.selectionEnd):String(getSelection())})()", returnByValue: true }), t = r?.result?.value; if (t) process.stdout.write(`\x1b]52;c;${Buffer.from(t).toString("base64")}\x07`); }
const address = () => { typing = url; draw(); };
async function step(n) { const h = await go("Page.getNavigationHistory"), e = h?.entries[h.currentIndex + n]; if (e) go("Page.navigateToHistoryEntry", { entryId: e.id }); }
async function open(u) { note = ""; const r = await send("Page.navigate", { url: u }).catch((e) => ({ errorText: e.message })); if (r.errorText && r.errorText !== "net::ERR_ABORTED") { note = r.errorText === "net::ERR_CONNECTION_REFUSED" ? "Nothing is running at that address yet" : r.errorText; draw(); } }
function draw() {
  if (dialog) return scr.bar([{ text: `${plain(dialog.message).slice(0, 120)}   Enter = OK${dialog.type === "alert" ? "" : "   Esc = Cancel"}`, field: true, on: () => {} }]);
  scr.bar([{ text: "←", on: () => step(-1) }, { text: "→", on: () => step(1) }, { text: "Reload", on: () => { note = ""; go("Page.reload"); draw(); } }, { text: typing !== null ? typing + "▏" : note ? `${note}: ${url}` : url || "Type an address", field: true, caret: typing !== null, on: () => typing === null && address() },
    { text: phone ? "Phone size" : "Full size", strong: phone, on: () => { phone = !phone; draw(); fit(); } }, { text: scr.cols < 90 ? "Chrome" : "Open in Chrome", on: () => { if (/^(https?|file):/.test(url)) spawn("rundll32", ["url.dll,FileProtocolHandler", url], { detached: true, stdio: "ignore" }).unref(); } }, { text: "Close", on: () => process.exit(0) }]);
}
async function fit() {
  draw(); if (!current) return; const r = scr.room, w = phone ? Math.min(390, r.w) : r.w, h = phone ? Math.min(844, r.h) : r.h; await go("Page.stopScreencast"); scr.clear();
  await go("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: phone }); await go("Emulation.setTouchEmulationEnabled", { enabled: phone }); await go("Emulation.setEmitTouchEventsForMouse", { enabled: false });
  current.w = w; current.h = h; await go("Page.startScreencast", { format: "png", maxWidth: w, maxHeight: h });
}
async function attach(targetId) {
  if (pages.some((p) => p.target === targetId)) return; const p = { target: targetId, session: (await send("Target.attachToTarget", { targetId, flatten: true }, null)).sessionId }; if (current) go("Page.stopScreencast"); pages.push(p); current = p;
  await go("Page.enable"); await go("Page.addScriptToEvaluateOnNewDocument", { source: SELECT }); await go("Runtime.evaluate", { expression: SELECT }); const h = await go("Page.getNavigationHistory"); shownUrl(h?.entries[h.currentIndex]?.url ?? ""); await fit();
}
function shownUrl(u) { url = /^(https?|file):/.test(u) ? u : ""; if (url) fs.writeFileSync(saved, url); draw(); }
function event(m) {
  const p = m.params, mine = m.sessionId && m.sessionId === current?.session;
  if (m.method === "Page.screencastFrame") { const ack = () => go("Page.screencastFrameAck", { sessionId: p.sessionId }, m.sessionId); if (!mine) return ack(); const b = Buffer.from(p.data.slice(0, 40), "base64"); scr.show({ png: p.data, w: b.readUInt32BE(16), h: b.readUInt32BE(20) }, ack); }
  else if (m.method === "Page.frameNavigated" && mine && !p.frame.parentId) { if (!p.frame.unreachableUrl) note = ""; shownUrl(p.frame.unreachableUrl ?? p.frame.url); } else if (m.method === "Page.navigatedWithinDocument" && mine) shownUrl(p.url);
  else if (m.method === "Page.javascriptDialogOpening" && mine) { dialog = p; draw(); } else if (m.method === "Page.javascriptDialogClosed" && mine) { dialog = null; draw(); }
  else if (m.method === "Target.targetCreated" && p.targetInfo.type === "page" && p.targetInfo.openerId) attach(p.targetInfo.targetId).catch(() => {});   // a pop-up takes over until it closes
  else if (m.method === "Target.targetDestroyed") { const i = pages.findIndex((x) => x.target === p.targetId); if (i >= 0) { pages.splice(i, 1); if (current?.target === p.targetId) { current = pages.at(-1) ?? null; if (!current) process.exit(0); go("Page.getNavigationHistory").then((h) => shownUrl(h?.entries[h.currentIndex]?.url ?? "")); fit(); } } }
}
draw(); scr.say("Starting the browser…");
await send("Target.setDiscoverTargets", { discover: true }, null); const first = (await send("Target.getTargets", {}, null)).targetInfos.find((t) => t.type === "page"); await attach(first.targetId);
const arg = process.argv[2], back = fs.existsSync(saved) ? fs.readFileSync(saved, "utf8").trim() : ""; open(arg ? from(arg) : back || START);
