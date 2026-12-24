// screen.mjs - a small window inside a Herdr terminal: a bar of buttons, one live picture, and exact mouse and
// keyboard input. Pictures use the Kitty graphics protocol, which Herdr's terminals draw.
import zlib from "node:zlib";
const out = (s) => process.stdout.write(s), CSI = "\x1b[";
const KEYS = { A: "ArrowUp", B: "ArrowDown", C: "ArrowRight", D: "ArrowLeft", H: "Home", F: "End", "1~": "Home", "2~": "Insert", "3~": "Delete", "4~": "End", "5~": "PageUp", "6~": "PageDown", "15~": "F5", "24~": "F12" };
export const plain = (s) => String(s).replace(/[\x00-\x1f\x7f-\x9f]/g, " ");

export class Screen {
  constructor(h) {
    this.h = h; this.cell = { w: 9, h: 18 }; this.frame = null; this.busy = false; this.hits = []; this.rest = ""; this.last = 0;
    process.stdin.setRawMode(true); process.stdin.setEncoding("utf8"); process.stdin.on("data", (d) => this.read(d));
    process.stdout.on("resize", () => { clearTimeout(this.rz); this.rz = setTimeout(() => out(CSI + "16t"), 120); });
    out(`${CSI}?1049h${CSI}?25l${CSI}?7l${CSI}?1003h${CSI}?1006h${CSI}?1016h${CSI}?2004h${CSI}?1004h${CSI}2J${CSI}16t`);
    setTimeout(() => out(CSI + "16t"), 1500);   // the tab gets its real size a moment after it opens
    process.on("exit", () => out(`\x1b_Ga=d,d=A,q=2\x1b\\${CSI}?1003l${CSI}?1006l${CSI}?1016l${CSI}?2004l${CSI}?1004l${CSI}?7h${CSI}?25h${CSI}?1049l`));
  }
  get cols() { return process.stdout.columns || 80; } get rows() { return process.stdout.rows || 24; }
  /** Room for the picture, in pixels: everything under the bar. */
  get room() { return { w: this.cols * this.cell.w, h: (this.rows - 2) * this.cell.h }; }

  read(d) {
    let s = this.rest + d; this.rest = "";
    while (s) {
      let m;
      if (s.startsWith(CSI + "I")) { s = s.slice(3); if (this.shown && !this.frame) { this.frame = this.shown; this.pump(); } continue; }   // shown again: Herdr drops pictures of a hidden terminal
      if (s.startsWith(CSI + "O")) { s = s.slice(3); continue; }
      if (s.startsWith(CSI + "200~")) { const e = s.indexOf(CSI + "201~"); if (e < 0) { this.rest = s; return; } this.h.paste?.(s.slice(6, e)); s = s.slice(e + 6); continue; }
      if ((m = s.match(/^\x1b\[6;(\d+);(\d+)t/))) { this.cell = { h: +m[1], w: +m[2] }; s = s.slice(m[0].length); const msg = this.msg; this.clear(); if (msg) this.say(msg); this.h.size?.(); continue; }
      if ((m = s.match(/^\x1b\[<(\d+);(-?\d+);(-?\d+)([Mm])/))) { s = s.slice(m[0].length); this.mouse(+m[1], +m[2], +m[3], m[4] === "M"); continue; }
      if ((m = s.match(/^\x1b\[(?:(\d+)(?:;(\d+))?)?([A-Za-z~])/))) { s = s.slice(m[0].length); const k = m[3] === "~" ? KEYS[m[1] + "~"] : m[3] === "Z" ? "Tab" : KEYS[m[3]], q = (+(m[2] ?? 1)) - 1; if (k) this.h.key?.({ key: k, shift: !!(q & 1) || m[3] === "Z", alt: !!(q & 2), ctrl: !!(q & 4) }); continue; }
      if ((m = s.match(/^\x1bO([A-Z])/))) { s = s.slice(3); if (KEYS[m[1]]) this.h.key?.({ key: KEYS[m[1]] }); continue; }
      if (/^\x1b(\[[\d;<]*)?$/.test(s) && s.length > 1) { this.rest = s; return; }
      const c = String.fromCodePoint(s.codePointAt(0)), n = c.charCodeAt(0); s = s.slice(c.length);
      if (c === "\x1b") this.h.key?.({ key: "Escape" }); else if (c === "\r" || c === "\n") this.h.key?.({ key: "Enter" }); else if (c === "\t") this.h.key?.({ key: "Tab" });
      else if (c === "\x7f" || c === "\b") this.h.key?.({ key: "Backspace" }); else if (n < 32) this.h.key?.({ key: String.fromCharCode(n + 96), ctrl: true }); else this.h.text?.(c);
    }
  }
  mouse(b, x, y, down) {
    const row = Math.floor(y / this.cell.h), col = Math.floor(x / this.cell.w), move = !!(b & 32), wheel = b & 64 ? (b & 1 ? 1 : -1) : 0, held = this.held;
    if (row < 2 && !held) { if (down && !move && !wheel) this.hits.find((h) => col >= h.a && col < h.b)?.on(); return; }
    if (!move && !wheel) this.held = down;
    if (!this.at) return;
    this.h.mouse?.({ x: x - this.at.x, y: y - this.at.y, down, move, wheel, button: b & 3, held: this.held, shift: !!(b & 4), alt: !!(b & 8), ctrl: !!(b & 16), inside: x >= this.at.x && y >= this.at.y && x < this.at.x + this.at.w && y < this.at.y + this.at.h });
  }

  /** items: { text, on, strong } buttons, or { text, field: true, on, caret } which takes the spare width. */
  bar(items, under = "") {
    const width = (i) => [...i.text].length + 2, used = items.reduce((n, i) => n + (i.field ? 1 : width(i) + 1), 1), free = Math.max(8, this.cols - used - 1);
    let col = 1, s = `${CSI}0m${CSI}2;1H${CSI}2K${CSI}38;2;150;158;170m ${plain(under).slice(0, this.cols - 2)}${CSI}0m${CSI}1;1H${CSI}2K`; this.hits = [];
    for (const i of items) {
      const n = i.field ? free : width(i); if (col + n > this.cols) break; let t = plain(i.text);
      if (i.field) { const room = n - 2, a = [...t]; t = (a.length > room ? (i.caret ? a.slice(-room) : a.slice(0, room)) : a).join("").padEnd(room); }
      s += `${CSI}1;${col + 1}H${i.strong ? `${CSI}48;2;63;143;79;38;2;255;255;255m` : i.on ? `${CSI}48;2;52;56;64;38;2;235;238;242m` : `${CSI}38;2;150;158;170m`} ${t} ${CSI}0m`;
      if (i.on) this.hits.push({ a: col, b: col + n, on: i.on }); col += n + 1;
    }
    out(s);
  }
  /** A line in the middle, when there is no picture. */
  say(text) { this.clear(); this.msg = text; const t = plain(text).slice(0, this.cols - 2); out(`${CSI}${Math.floor(this.rows / 2)};${Math.max(1, Math.floor((this.cols - t.length) / 2))}H${t}`); }
  clear() { this.at = null; this.frame = null; this.msg = null; this.shown = null; out(`\x1b_Ga=d,d=A,q=2\x1b\\${CSI}3;1H${CSI}0J`); }

  /** Draw { png } (base64) or { rgb }, w x h pixels, centred. Only the newest waits; `done` runs once it is out. */
  show(f, done) { this.frame?.done?.(); this.frame = { ...f, done }; this.pump(); }
  async pump() {
    if (this.busy) return; this.busy = true;
    while (this.frame) {
      const wait = 28 - (Date.now() - this.last); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      const f = this.frame; this.frame = null; if (!f) break; this.shown = { ...f, done: null }; this.last = Date.now();
      const col = Math.max(0, Math.floor((this.room.w - f.w) / 2 / this.cell.w)), at = { x: col * this.cell.w, y: 2 * this.cell.h, w: f.w, h: f.h };
      const data = f.png ?? zlib.deflateSync(f.rgb, { level: 1 }).toString("base64"), head = `a=T,${f.png ? "f=100" : `f=24,s=${f.w},v=${f.h},o=z`},i=7,p=1,q=2,C=1,`;
      if (this.at && (this.at.x !== at.x || this.at.w !== at.w || this.at.h !== at.h)) out("\x1b_Ga=d,d=A,q=2\x1b\\"); this.at = at;
      let s = `${CSI}3;${col + 1}H`; for (let i = 0; i < data.length; i += 4096) s += `\x1b_G${i ? "" : head}m=${i + 4096 < data.length ? 1 : 0};${data.slice(i, i + 4096)}\x1b\\`;
      if (!out(s)) await new Promise((r) => process.stdout.once("drain", r)); f.done?.();
    }
    this.busy = false;
  }
}
