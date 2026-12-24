// view-phone.mjs - an Android phone inside a Herdr terminal: the emulator without its window, shown live.
//   node app\view-phone.mjs [avd]
// --read-only: a throwaway copy, nothing done on it is kept.
// Uses a running emulator, else starts one (about a minute). One started here stops by itself 10 minutes after
// this closes, and never overwrites the emulator's saved state.
import fs from "node:fs"; import path from "node:path"; import { execFile } from "node:child_process"; import { promisify } from "node:util";
import { Screen } from "./screen.mjs"; import { Emulator, running } from "./emulator.mjs";
const run = promisify(execFile), sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA, "Android", "Sdk"), adbExe = path.join(sdk, "platform-tools", "adb.exe"), emuExe = path.join(sdk, "emulator", "emulator.exe"), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let emu = null, who = null, size = null, note = "Starting…", pic = null, installing = false, sure = 0;
const adb = (...a) => run(adbExe, ["-s", who.serial, ...a], { windowsHide: true, timeout: 180000 }).then((r) => r.stdout.trim());
/** The newest app build of this project. */
function build() { const d = path.join(process.cwd(), "build", "app", "outputs", "flutter-apk"); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith(".apk")).map((f) => path.join(d, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] : null; }
const send = (p) => p?.catch(() => {}), key = (k) => () => emu && send(emu.key(k));
const pos = (m) => [m.x / pic.w * size.w, m.y / pic.h * size.h];
const scr = new Screen({
  size: () => { draw(); watch(); }, text: (t) => emu && send(emu.text(t)), paste: (t) => emu && send(emu.text(t)),
  key: (k) => { if (k.ctrl && k.key === "q") process.exit(0); if (!emu || k.ctrl) return; send(emu.key(k.key === "Escape" ? "GoBack" : k.key)); },
  mouse: (m) => {
    if (!emu || !pic || !size) return;
    if (m.wheel) return m.inside && scroll(m);
    if (m.move) { if (!scr.finger || Date.now() - (scr.mv ?? 0) < 14) return; scr.mv = Date.now(); return send(emu.touch(...pos(m), true)); }
    if (m.down && m.inside && m.button === 0) { scr.finger = true; send(emu.touch(...pos(m), true)); } else if (!m.down && scr.finger) { scr.finger = false; send(emu.touch(...pos(m), false)); }
  },
});
/** The wheel drags a finger, as phones expect. */
let dy = 0, dragging = false;
async function scroll(m) { dy = Math.max(-5, Math.min(5, dy - m.wheel)); if (dragging) return; dragging = true; const [x, y] = pos(m); let at = y; send(emu.touch(x, at, true));
  while (dy) { const d = Math.sign(dy); dy -= d; for (let i = 0; i < 4; i++) { at = Math.max(size.h * 0.06, Math.min(size.h * 0.94, at + d * size.h * 0.018)); send(emu.touch(x, at, true)); await sleep(15); } } await sleep(60); send(emu.touch(x, at, false)); dragging = false; }
function draw() { const b = build(); scr.bar([{ text: "◁ Back", on: key("GoBack") }, { text: "○ Home", on: key("GoHome") }, { text: "□ Recent", on: key("AppSwitch") }, ...(b ? [{ text: installing ? "Installing…" : sure ? "Replace app? Click again" : "Install app", strong: true, on: install }] : []), { text: "Close", on: () => process.exit(0) }], note); }
async function install() { const b = build(); if (!emu || !b || installing) return; if (Date.now() - sure > 6000 || Date.now() - sure < 400) { if (!sure) { sure = Date.now(); setTimeout(() => { sure = 0; draw(); }, 6000); } return draw(); } sure = 0; installing = true; note = path.basename(b); draw(); try { await adb("install", "-r", b); note = `Installed ${path.basename(b)}, built ${fs.statSync(b).mtime.toLocaleString()}`; } catch (e) { note = "Not installed: " + ((e.stderr || e.message).match(/INSTALL_[A-Z_]+/)?.[0] ?? (e.stderr || e.message).trim().split("\n").at(-1)); } installing = false; draw(); }
function watch() { if (!emu || !size) return; const r = scr.room, k = Math.min(r.h / size.h, r.w / size.w, 1), w = Math.floor(size.w * k), h = Math.floor(size.h * k); emu.watch(w, h, (f) => { pic = f; scr.show(f); }).catch(() => {}); }
async function start() {
  draw(); who = running()[0];
  if (!who) {
    const avds = (await run(emuExe, ["-list-avds"], { windowsHide: true })).stdout.split(/\r?\n/).filter((l) => /^[\w.-]+$/.test(l)), avd = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? avds[0]; if (!avd) { note = "No emulator"; draw(); return scr.say("No Android emulator is set up. Create one in Android Studio: Device Manager."); }
    scr.say(`Starting ${avd.replaceAll("_", " ")}. This takes about a minute.`);
    // Started through Windows itself: as a child of this tab, closing the tab would cut its power mid-write.
    const line = [`"${emuExe}"`, "-avd", avd, "-no-window", "-no-audio", "-no-boot-anim", "-no-snapshot", "-gpu", "host", "-memory", "4096", "-idle-grpc-timeout", "600", ...(process.argv.includes("--read-only") ? ["-read-only"] : [])].join(" ");
    await run("powershell", ["-NoProfile", "-Command", "$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }; $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:FOREST_CMD; ProcessStartupInformation = $s }; exit $r.ReturnValue"], { windowsHide: true, env: { ...process.env, FOREST_CMD: line } });
    for (let i = 0; i < 90 && !(who = running()[0]); i++) await sleep(1000); if (!who) { note = "Did not start"; draw(); return scr.say("The emulator did not start. Try it once from Android Studio to see why."); }
  }
  for (let i = 0; i < 150; i++) { if (await adb("shell", "getprop", "sys.boot_completed").catch(() => "") === "1") break; await sleep(1000); }
  const s = (await adb("shell", "wm", "size")).match(/(\d+)x(\d+)/); size = { w: +s[1], h: +s[2] }; note = who.avd.replaceAll("_", " "); emu = new Emulator(who); emu.lost = () => { if (!emu) return; emu = null; note = "Stopped"; draw(); scr.say("The emulator has stopped. Close this tab and open Phone again."); };
  scr.clear(); draw(); watch();
}
start().catch((e) => { note = "Problem"; draw(); scr.say(e.message.split("\n")[0]); });
