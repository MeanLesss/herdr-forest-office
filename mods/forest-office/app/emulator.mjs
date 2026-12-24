// emulator.mjs - live screen and input of a running Android emulator, over the same local channel Android Studio
// uses. The emulator publishes its port and access token in avd/running/pid_*.ini for local tools like this.
import http2 from "node:http2"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";

// Just enough protobuf (emulator/lib/emulator_controller.proto).
const varint = (n) => { const o = []; let v = BigInt.asUintN(64, BigInt(n)); do { let b = Number(v & 127n); v >>= 7n; if (v) b |= 128; o.push(b); } while (v); return Buffer.from(o); };
const int = (f, n) => n ? Buffer.concat([varint(f << 3), varint(n)]) : Buffer.alloc(0);
const bytes = (f, b) => { const d = Buffer.from(b); return Buffer.concat([varint(f << 3 | 2), varint(d.length), d]); };
function fields(b) { const o = {}; let i = 0; const v = () => { let r = 0, m = 1, x; do { x = b[i++]; r += (x & 127) * m; m *= 128; } while (x & 128); return r; };
  while (i < b.length) { const t = v(), f = t >> 3; if ((t & 7) === 0) o[f] = v(); else if ((t & 7) === 2) { const n = v(); o[f] = b.subarray(i, i + n); i += n; } else if ((t & 7) === 5) i += 4; else i += 8; } return o; }

/** Running emulators: { port, token, serial, avd }. */
export function running() {
  const dirs = [path.join(process.env.LOCALAPPDATA ?? "", "Temp"), os.tmpdir()].map((d) => path.join(d, "avd", "running")), out = [];
  for (const d of new Set(dirs)) for (const f of fs.existsSync(d) ? fs.readdirSync(d) : []) {
    const pid = Number(f.match(/^pid_(\d+)\.ini$/)?.[1]); if (!pid) continue; try { process.kill(pid, 0); } catch { continue; }
    const g = Object.fromEntries(fs.readFileSync(path.join(d, f), "utf8").split(/\r?\n/).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
    if (g["grpc.port"]) out.push({ port: g["grpc.port"], token: g["grpc.token"], serial: `emulator-${g["port.serial"]}`, avd: g["avd.id"], pid });
  }
  return out;
}

export class Emulator {
  constructor(e) { this.e = e; this.c = http2.connect(`http://127.0.0.1:${e.port}`, { settings: { initialWindowSize: 16 << 20 } }); this.c.on("connect", () => this.c.setLocalWindowSize(32 << 20)); this.c.on("error", (x) => this.lost?.(x)); this.c.on("close", () => this.lost?.()); }
  call(name, body, onMessage) {
    return new Promise((ok, bad) => {
      const s = this.c.request({ ":method": "POST", ":path": `/android.emulation.control.EmulatorController/${name}`, "content-type": "application/grpc", te: "trailers", ...(this.e.token ? { authorization: `Bearer ${this.e.token}` } : {}) });
      const h = Buffer.alloc(5); h.writeUInt32BE(body.length, 1); s.end(Buffer.concat([h, body]));
      let parts = [], have = 0, need = -1, last = null, status;
      const note = (t) => { if (t["grpc-status"] !== undefined) status = t; }; s.on("response", note); s.on("trailers", note); s.on("error", bad);
      s.on("data", (d) => { parts.push(d); have += d.length;
        for (;;) { if (need < 0) { if (have < 5) return; const b = Buffer.concat(parts); parts = [b]; need = 5 + b.readUInt32BE(1); } if (have < need) return;
          const b = Buffer.concat(parts); last = b.subarray(5, need); parts = [b.subarray(need)]; have -= need; need = -1; onMessage?.(last); } });
      s.on("close", () => Number(status?.["grpc-status"] ?? 1) ? bad(new Error(decodeURIComponent(status?.["grpc-message"] ?? "") || `emulator closed ${name}`)) : ok(last));
      if (onMessage) { this.stream?.close(); this.stream = s; }
    });
  }
  /** Calls back with { rgb, w, h } for every new picture, at most w x h. */
  watch(w, h, cb) { return this.call("streamScreenshot", Buffer.concat([int(1, 2), int(3, w), int(4, h)]), (m) => { const f = fields(m), g = f[1] ? fields(f[1]) : {}; if (f[4]?.length) cb({ rgb: f[4], w: g[3], h: g[4] }); }); }
  /** One finger, in the device's own pixels. */
  touch(x, y, down) { return this.call("sendTouch", bytes(1, Buffer.concat([int(1, Math.max(0, Math.round(x))), int(2, Math.max(0, Math.round(y))), int(4, down ? 1024 : 0)]))); }
  key(key) { return this.call("sendKey", Buffer.concat([int(2, 2), bytes(4, key)])); }
  text(t) { return this.call("sendKey", bytes(5, t)); }
}
