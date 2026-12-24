import * as THREE from "three";
import * as W from "/mod/world.js";
import { CREW } from "/mod/crew.js";

const canvas = document.createElement("canvas");
const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
gl.shadowMap.enabled = true;
gl.shadowMap.type = THREE.PCFSoftShadowMap;
gl.toneMapping = THREE.NoToneMapping;
const PX = W.VIEW.px, PITCH = W.VIEW.pitch * Math.PI / 180;
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
camera.position.set(0, Math.sin(PITCH) * 150, Math.cos(PITCH) * 150);
camera.lookAt(0, 0, 0);

let seed = 11;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
const mats = new Map();
const mat = (c, o = {}) => {
  const k = c + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, metalness: 0, flatShading: true, ...o }));
  return mats.get(k);
};
const tint = (c, l, s = 0) => "#" + new THREE.Color(c).offsetHSL(0, s, l).getHexString();
function mesh(geo, c, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(geo, typeof c === "string" ? mat(c, o) : c);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
const box = (w, h, d, c, x, y, z, o) => mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z, o);
const cyl = (a, b, h, n, c, x, y, z, o) => mesh(new THREE.CylinderGeometry(a, b, h, n), c, x, y, z, o);
const ball = (r, d, c, x, y, z, o) => mesh(new THREE.IcosahedronGeometry(r, d), c, x, y, z, o);
const grp = (x = 0, y = 0, z = 0, ...kids) => { const g = new THREE.Group(); g.position.set(x, y, z); if (kids.length) g.add(...kids); return g; };
const turn = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };

function lights(scene) {
  scene.add(new THREE.HemisphereLight("#dff3ff", "#4c7a3c", 1.55));
  const sun = new THREE.DirectionalLight("#fff0cf", 2.7);
  sun.position.set(-26, 44, 20); sun.castShadow = true;
  sun.shadow.mapSize.set(8192, 8192); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 36, bottom: -36, near: 1, far: 130 });
  scene.add(sun);
}

// --- nature ---------------------------------------------------------------
function pine(s) {
  const g = grp(); g.add(cyl(0.2, 0.28, 1.1, 5, "#5b3b26", 0, 0.5, 0));
  const tones = ["#1f5a3d", "#24684a", "#2b7850", "#348a57", "#3f9a5f"];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const r = 1.55 - i * 0.27;
    const c = turn(cyl(r * 0.16, r, 1.75, 4, tones[i], 0, 1.35 + i * 0.98, 0), 0, Math.PI / 4 + (i % 2) * 0.12, 0);
    g.add(c);
  }
  g.scale.setScalar(s); return g;
}
function leaf(s) {
  const g = grp(); g.add(turn(cyl(0.2, 0.3, 2.2, 5, "#4d3524", 0, 1.1, 0), 0, 0, 0.05));
  const put = (w, x, y, z, c) => g.add(turn(box(w, w * 0.86, w, c, x, y, z), rnd(-0.2, 0.2), rnd(0, 1.5), rnd(-0.22, 0.22)));
  put(2.3, 0, 3.0, 0, "#6da638"); put(1.55, 1.05, 2.55, 0.5, "#5b952f"); put(1.4, -0.95, 2.7, 0.35, "#7db944"); put(1.35, 0.25, 4.05, -0.1, "#8dc850");
  g.scale.setScalar(s); return g;
}
function rock(s) {
  const g = grp();
  for (let i = 0; i < 3; i++) g.add(turn(mesh(new THREE.DodecahedronGeometry(0.55 - i * 0.12, 0), ["#8d929c", "#a3a8b1", "#777c88"][i], i * 0.55 - 0.4, 0.22, i * 0.2), rnd(0, 3), rnd(0, 3), 0));
  g.scale.setScalar(s); return g;
}
function bush(s) { const g = grp(); for (let i = 0; i < 3; i++) g.add(turn(box(0.8 - i * 0.12, 0.62, 0.8, ["#5d9a35", "#74b042", "#4f8a30"][i], i * 0.5 - 0.4, 0.28, i % 2 * 0.3), 0, rnd(0, 2), 0.1)); g.scale.setScalar(s); return g; }
function flower() { const g = grp(); for (let i = 0; i < 6; i++) { const x = rnd(-0.8, 0.8), z = rnd(-0.6, 0.6); g.add(box(0.05, 0.36, 0.05, "#4f8a30", x, 0.18, z), ball(0.13, 0, ["#ffe06a", "#ff9db4", "#ffffff"][i % 3], x, 0.4, z)); } return g; }
function stump(s) { return grp(0, 0, 0, cyl(0.46, 0.55, 0.5, 7, "#6b4529", 0, 0.25, 0), cyl(0.4, 0.4, 0.03, 7, "#d9b27a", 0, 0.52, 0)); }
const MAKE = { pine, leaf, rock, bush, flower, stump };

const shape = (pts, c, y, o) => {
  const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, -v)));
  const m = mesh(new THREE.ShapeGeometry(s), c, 0, y, 0, { polygonOffset: true, polygonOffsetFactor: -y * 40, polygonOffsetUnits: -y * 40, ...o });
  m.rotation.x = -Math.PI / 2; m.castShadow = false; return m;
};
const blob = (u, v, ru, rv, n, wob) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, k = 1 + rnd(-wob, wob); return [u + Math.cos(a) * ru * k, v + Math.sin(a) * rv * k]; });

function ground(scene) {
  const geo = new THREE.PlaneGeometry(100, 80, 62, 50).toNonIndexed(); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = [], a = new THREE.Color("#5cab46"), b = new THREE.Color("#3e8a55"), c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const far = Math.min(1, Math.max(0, Math.hypot(x / 25, z / 21) - 0.72) * 1.5);
    c.copy(a).lerp(b, far).offsetHSL(0, 0, rnd(-0.012, 0.012) + 0.015 * Math.sin(x * 0.33) * Math.cos(z * 0.41));
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  m.receiveShadow = true; scene.add(m);
}

function paths(scene) {
  const camp = (k) => /^a\d/.test(k) || k === "gate";
  for (const [a, b] of W.LINKS) {
    if (/^[sh]\d/.test(a) || /^[sh]\d/.test(b)) continue;
    const [u, v] = W.NODES[a], [p, q] = W.NODES[b], l = Math.hypot(p - u, q - v), nx = -(q - v) / l, ny = (p - u) / l;
    const w = 0.72, c = camp(a) && camp(b) ? "#cfa873" : "#b98254";
    const wob = () => w * rnd(0.88, 1.12);
    scene.add(shape([[u + nx * wob(), v + ny * wob()], [p + nx * wob(), q + ny * wob()], [p - nx * wob(), q - ny * wob()], [u - nx * wob(), v - ny * wob()]], c, 0.05));
  }
  for (const [k, [u, v]] of Object.entries(W.NODES)) if (!/^[sh]\d/.test(k)) scene.add(shape(blob(u, v, 0.82, 0.82, 7, 0.08), camp(k) ? "#cfa873" : "#b98254", 0.05));
  for (let i = 0; i < 90; i++) { const [a, b] = W.LINKS[Math.floor(rnd(0, W.LINKS.length))]; if (/^[sh]\d/.test(a + b) || /^[sh]\d/.test(b)) continue; const t = rnd(), A = W.NODES[a], B = W.NODES[b]; scene.add(turn(box(0.2, 0.05, 0.14, rnd() < 0.5 ? "#a06d44" : "#d8a878", A[0] + (B[0] - A[0]) * t + rnd(-0.5, 0.5), 0.07, A[1] + (B[1] - A[1]) * t + rnd(-0.5, 0.5)), 0, rnd(0, 3), 0)); }
}

function water(scene) {
  const side = (off) => Array.from({ length: 31 }, (_, i) => { const v = -30 + i * 2; return [W.RIVER.at(v) + off + rnd(-0.1, 0.1), v]; });
  const h = W.RIVER.width / 2;
  scene.add(shape([...side(-h - 0.35), ...side(h + 0.35).reverse()], "#dcc58c", 0.03));
  scene.add(shape([...side(-h), ...side(h).reverse()], "#3fa9e0", 0.07, { roughness: 0.35 }));
  for (let i = 0; i < 40; i++) { const v = rnd(-24, 22); if (Math.abs(v - W.BRIDGE.v) < 2) continue; scene.add(box(rnd(0.3, 0.8), 0.02, 0.07, "#a9e2fb", W.RIVER.at(v) + rnd(-0.7, 0.7), 0.1, v)); }
  for (let i = 0; i < 26; i++) { const v = rnd(-23, 21); if (Math.abs(v - W.BRIDGE.v) < 2.2) continue; const r = rock(rnd(0.35, 0.6)); r.position.set(W.RIVER.at(v) + (i % 2 ? 1 : -1) * (h + 0.25), 0, v); scene.add(r); }
  const P = W.POND;
  scene.add(shape(blob(P.u, P.v, P.ru + 0.4, P.rv + 0.4, 12, 0.05), "#dcc58c", 0.03), shape(blob(P.u, P.v, P.ru, P.rv, 12, 0.05), "#46b4ea", 0.07, { roughness: 0.3 }), shape(blob(P.u - 0.3, P.v - 0.2, P.ru * 0.6, P.rv * 0.6, 10, 0.06), "#62c5f3", 0.09, { roughness: 0.3 }));
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + 0.2, r = rock(rnd(0.5, 0.8)); r.position.set(P.u + Math.cos(a) * (P.ru + 0.25), 0, P.v + Math.sin(a) * (P.rv + 0.25)); scene.add(r); }
  for (const [u, v] of [[-1, 0.8], [1.2, -0.9], [0.5, 1.2]]) scene.add(cyl(0.34, 0.34, 0.05, 7, "#5fae4a", P.u + u, 0.12, P.v + v));
}

function bridge(front) {
  const g = grp(W.BRIDGE.u, 0, W.BRIDGE.v);
  if (!front) for (let i = -5; i <= 5; i++) g.add(box(0.3, 0.12, 2.5, i % 2 ? "#a8713f" : "#bd8450", i * 0.32, 0.16, 0));
  const z = front ? 1.25 : -1.25;
  for (const x of [-1.6, 0, 1.6]) g.add(box(0.18, 0.9, 0.18, "#7a4d2a", x, 0.45, z));
  g.add(box(3.6, 0.13, 0.14, "#8f5c33", 0, 0.82, z));
  return g;
}

// --- the work camp ----------------------------------------------------------
const flag = (c, h = 2.5) => grp(0, 0, 0, cyl(0.06, 0.08, h, 5, "#7a4d2a", 0, h / 2, 0), box(0.62, 0.86, 0.05, c, 0.36, h - 0.52, 0), box(0.62, 0.14, 0.06, tint(c, 0.14), 0.36, h - 0.86, 0));
function camp(scene) {
  scene.add(shape([[-21.4, -16.6], [W.RIVER.at(-16) - 1.7, -16.8], [W.RIVER.at(-6) - 1.75, -6], [W.RIVER.at(3) - 1.8, 3], [W.RIVER.at(12) - 1.75, 12.2], [-20.2, 13.0]], "#94c25a", 0.012));
  const rowTint = ["#e4cf97", "#bfd98c", "#cddbe0", "#ecc3a4"];
  for (let r = 0; r < W.ROWS; r++) {
    const a = W.station(r, 0), b = W.station(r, 3);
    scene.add(shape([[a.u - 2.3, a.v - 2.7], [b.u + 2.0, b.v - 2.7], [b.u + 2.2, b.v + 2.75], [a.u - 2.1, a.v + 2.75]], rowTint[r], 0.022));
  }
  for (const m of CREW) {
    const s = W.station(m.row, m.col), g = grp(s.u, 0, s.v); g.rotation.y = 0.1;
    for (let i = 0; i < 6; i++) g.add(box(3.3, 0.14, 0.5, i % 2 ? "#b98a58" : "#c99a66", -0.35, 0.08, -0.95 + i * 0.52));
    const f = flag(m.color); f.position.set(-1.85, 0.1, -0.9); g.add(f);
    g.add(cyl(0.36, 0.4, 0.5, 7, "#7d5230", 0, 0.38, -0.1));
    const pr = prop(m.id); pr.position.set(1.0, 0.15, -0.75); g.add(pr);
    scene.add(g);
  }
  // Fence, open only at the gate.
  const run = (pts) => { for (let i = 1; i < pts.length; i++) { const [u, v] = pts[i - 1], [p, q] = pts[i], n = Math.max(1, Math.round(Math.hypot(p - u, q - v) / 1.5));
    for (let k = 0; k < n; k++) { const x = u + (p - u) * k / n, z = v + (q - v) * k / n, X = u + (p - u) * (k + 1) / n, Z = v + (q - v) * (k + 1) / n, l = Math.hypot(X - x, Z - z);
      scene.add(turn(box(0.2, 1.05, 0.2, "#8a5a34", x, 0.5, z), 0, 0.4, rnd(-0.05, 0.05)));
      for (const y of [0.42, 0.78]) scene.add(turn(box(l, 0.11, 0.09, "#a87242", (x + X) / 2, y, (z + Z) / 2), 0, -Math.atan2(Z - z, X - x), rnd(-0.03, 0.03))); } } };
  const right = (v) => [W.RIVER.at(v) - 1.75, v];
  run([[-0.35, 1.3], right(-3), right(-7), right(-12), right(-16.6), [-21.2, -16.6], [-20.2, 12.8], right(12.4), right(8), [0.25, 4.0]]);
  scene.add(gate(1.3));
}
function gate(v) {
  const g = grp(v < 2 ? -0.35 : 0.25, 0, v);
  g.add(box(0.36, 2.7, 0.36, "#6f4526", 0, 1.35, 0), box(0.56, 0.16, 0.56, "#8f5c33", 0, 2.75, 0), box(0.34, 0.4, 0.34, "#ffd873", 0, 3.02, 0, { emissive: "#ffb52e", emissiveIntensity: 0.7 }), mesh(new THREE.ConeGeometry(0.36, 0.3, 4), "#6f4526", 0, 3.36, 0));
  return g;
}
function desk(m) {
  const s = W.station(m.row, m.col), g = grp(s.u, 0.14, s.v); g.rotation.y = 0.1;
  const d = grp(0, 0, 1.05); g.add(d);
  d.add(box(2.1, 0.14, 0.85, "#c58d55", 0, 0.92, 0), box(2.0, 0.62, 0.08, tint(m.color, -0.06), 0, 0.56, 0.34));
  for (const x of [-0.92, 0.92]) d.add(box(0.14, 0.9, 0.7, "#8f5c33", x, 0.45, 0));
  d.add(turn(box(0.78, 0.5, 0.05, "#3a4150", 0, 1.26, 0.16), -0.2, 0, 0), box(0.2, 0.2, 0.06, m.color, 0, 1.27, 0.21), box(0.78, 0.04, 0.42, "#59616f", 0, 1.01, -0.1));
  d.add(cyl(0.1, 0.09, 0.2, 7, tint(m.color, 0.12), 0.72, 1.09, 0.05), box(0.36, 0.08, 0.28, "#f2ead6", -0.72, 1.03, 0));
  return g;
}
function prop(id) {
  const g = grp();
  const shelf = (cs) => { g.add(box(1.1, 1.5, 0.4, "#8f5c33", 0, 0.75, 0)); cs.forEach((c, i) => g.add(box(0.2, 0.42, 0.12, c, -0.34 + (i % 4) * 0.23, 0.45 + Math.floor(i / 4) * 0.62, 0.2))); };
  const P = {
    "front-desk": () => g.add(box(0.12, 2.2, 0.12, "#7a4d2a", 0.1, 1.1, -0.1), box(1.7, 0.95, 0.12, "#fff6df", 0.1, 2.3, 0), turn(box(0.36, 0.36, 0.1, "#fff6df", -0.3, 1.82, 0), 0, 0, Math.PI / 4), ...[-0.35, 0.1, 0.55].map((x) => box(0.24, 0.24, 0.05, "#e8505b", x, 2.3, 0.07))),
    ba: () => { g.add(box(1.3, 0.95, 0.08, "#f3ead0", 0, 1.25, 0), box(1.44, 0.1, 0.12, "#8f5c33", 0, 1.76, 0), box(0.1, 1.7, 0.1, "#8f5c33", -0.62, 0.85, -0.04), box(0.1, 1.7, 0.1, "#8f5c33", 0.62, 0.85, -0.04), box(0.8, 0.07, 0.1, "#4f8ef7", -0.1, 1.45, 0.02), box(0.6, 0.07, 0.1, "#9aa3ae", -0.2, 1.25, 0.02), box(0.7, 0.07, 0.1, "#9aa3ae", -0.15, 1.05, 0.02)); },
    "eng-manager": () => { g.add(box(1.4, 1.0, 0.08, "#33506b", 0, 1.3, 0), box(0.1, 1.7, 0.1, "#8f5c33", -0.6, 0.8, -0.05), box(0.1, 1.7, 0.1, "#8f5c33", 0.6, 0.8, -0.05)); ["#ffd35c", "#7fe08a", "#ff8a7a", "#8fc7ff", "#ffd35c", "#7fe08a"].forEach((c, i) => g.add(box(0.28, 0.24, 0.04, c, -0.42 + (i % 3) * 0.42, 1.52 - Math.floor(i / 3) * 0.4, 0.06))); },
    board: () => { g.add(box(1.4, 1.1, 0.1, "#b98a58", 0, 1.25, 0), box(0.12, 1.8, 0.1, "#7a4d2a", 0, 0.8, -0.08)); for (let i = 0; i < 6; i++) g.add(turn(box(0.3, 0.3, 0.03, ["#fff3a8", "#ffc4d6", "#c4ecff"][i % 3], -0.42 + (i % 3) * 0.42, 1.48 - Math.floor(i / 3) * 0.44, 0.07), 0, 0, rnd(-0.15, 0.15))); },
    "tech-writer": () => shelf(["#c2504a", "#4f8ef7", "#e0b040", "#6d8a45", "#a46cf0", "#e0b040", "#29b5d6", "#c2504a"]),
    "senior-dev-backend": () => { for (let i = 0; i < 3; i++) g.add(cyl(0.52, 0.52, 0.42, 9, i % 2 ? "#4ac27c" : "#2c8f57", 0, 0.24 + i * 0.5, 0), cyl(0.54, 0.54, 0.07, 9, "#dff5e6", 0, 0.48 + i * 0.5, 0)); },
    "senior-dev-frontend": () => g.add(box(1.4, 1.0, 0.1, "#2d2740", 0, 1.2, 0), box(1.24, 0.84, 0.04, "#8f6cf0", 0, 1.2, 0.05), box(0.5, 0.5, 0.05, "#5fe0e6", -0.3, 1.2, 0.07), box(0.42, 0.12, 0.05, "#ffffff", 0.3, 1.38, 0.07), box(0.42, 0.12, 0.05, "#ffd35c", 0.3, 1.16, 0.07), box(0.16, 0.7, 0.16, "#59616f", 0, 0.35, 0)),
    "senior-dev-mobile": () => g.add(turn(grp(0, 1.0, 0, box(0.9, 1.7, 0.14, "#20303c", 0, 0, 0), box(0.76, 1.42, 0.04, "#7fe3f7", 0, 0.03, 0.07), box(0.6, 0.3, 0.04, "#ffffff", 0, 0.42, 0.09), box(0.26, 0.26, 0.04, "#29b5d6", -0.17, -0.05, 0.09), box(0.26, 0.26, 0.04, "#ffb84d", 0.17, -0.05, 0.09)), -0.08, 0, 0)),
    "senior-dev-infra": () => { for (const [x, y, c] of [[-0.32, 0.3, "#3e7fc4"], [0.36, 0.3, "#f08a3c"], [0.02, 0.88, "#e0b040"]]) g.add(box(0.64, 0.56, 0.62, c, x, y, 0), box(0.66, 0.06, 0.64, tint(c, -0.12), x, y + 0.1, 0)); },
    reviewer: () => { g.add(cyl(0.08, 0.1, 1.5, 6, "#8f5c33", 0, 0.75, 0)); const r = mesh(new THREE.TorusGeometry(0.44, 0.09, 6, 12), "#46566b", 0, 1.75, 0); g.add(r, turn(cyl(0.4, 0.4, 0.04, 12, "#bfe6f7", 0, 1.75, 0), Math.PI / 2, 0, 0)); },
    "qa-runner": () => { g.add(box(1.3, 0.1, 0.6, "#8f5c33", 0, 0.8, 0), box(0.1, 0.8, 0.5, "#7a4d2a", -0.55, 0.4, 0), box(0.1, 0.8, 0.5, "#7a4d2a", 0.55, 0.4, 0)); ["#7fe08a", "#ff8a7a", "#8fc7ff"].forEach((c, i) => g.add(mesh(new THREE.ConeGeometry(0.2, 0.42, 7), c, -0.4 + i * 0.4, 1.06, 0), cyl(0.06, 0.06, 0.22, 6, "#e9f4f8", -0.4 + i * 0.4, 1.34, 0))); },
    "security-engineer": () => g.add(box(1.1, 1.15, 0.85, "#4a5362", 0, 0.58, 0), box(0.9, 0.92, 0.05, "#626d7f", 0, 0.58, 0.43), turn(cyl(0.2, 0.2, 0.1, 8, "#e0b040", 0, 0.58, 0.48), Math.PI / 2, 0, 0), box(0.06, 0.32, 0.06, "#e0b040", 0, 0.58, 0.55), box(0.32, 0.06, 0.06, "#e0b040", 0, 0.58, 0.55)),
    "git-master": () => { const t = grp(); t.add(cyl(0.1, 0.15, 1.5, 5, "#7a4d2a", 0, 0.75, 0), turn(cyl(0.06, 0.09, 0.9, 5, "#7a4d2a", 0.3, 1.45, 0), 0, 0, -0.8), turn(cyl(0.06, 0.09, 0.9, 5, "#7a4d2a", -0.28, 1.6, 0), 0, 0, 0.7), ball(0.24, 0, "#ff9b4a", 0.66, 1.8, 0), ball(0.24, 0, "#7fbf5a", -0.6, 1.98, 0), ball(0.24, 0, "#8fc7ff", 0, 1.7, 0)); g.add(t); },
    devops: () => g.add(box(0.9, 1.7, 0.7, "#2f3b49", 0, 0.85, 0), ...[0, 1, 2, 3].flatMap((i) => [box(0.76, 0.26, 0.04, "#49596b", 0, 0.38 + i * 0.36, 0.36), box(0.09, 0.09, 0.04, i % 2 ? "#ff9b4a" : "#7fe08a", 0.26, 0.38 + i * 0.36, 0.39)])),
    "ui-ux-designer": () => { g.add(turn(box(0.09, 1.9, 0.09, "#8f5c33", -0.4, 0.92, 0), 0, 0, -0.14), turn(box(0.09, 1.9, 0.09, "#8f5c33", 0.4, 0.92, 0), 0, 0, 0.14), box(1.15, 0.95, 0.08, "#fffaf0", 0, 1.3, 0.05)); g.add(box(0.4, 0.4, 0.04, "#f283b0", -0.24, 1.38, 0.1), ball(0.2, 0, "#5fc3e6", 0.24, 1.4, 0.06), box(0.6, 0.1, 0.04, "#ffd35c", 0, 1.02, 0.1)); },
    "video-manager": () => g.add(turn(box(0.08, 1.2, 0.08, "#33333d", -0.24, 0.55, 0), 0, 0, -0.3), turn(box(0.08, 1.2, 0.08, "#33333d", 0.24, 0.55, 0), 0, 0, 0.3), box(0.9, 0.56, 0.5, "#40384e", 0, 1.36, 0), turn(cyl(0.18, 0.24, 0.34, 8, "#8fd3f7", 0, 1.36, 0.36), Math.PI / 2, 0, 0), turn(cyl(0.26, 0.26, 0.14, 9, "#d95ce0", -0.24, 1.78, 0), Math.PI / 2, 0, 0), turn(cyl(0.2, 0.2, 0.14, 9, "#d95ce0", 0.26, 1.74, 0), Math.PI / 2, 0, 0)),
    "auto-clipper": () => { for (let i = 0; i < 4; i++) g.add(box(1.0 - i * 0.12, 0.26, 0.7, i % 2 ? "#33333d" : "#ff6f59", 0, 0.16 + i * 0.3, 0), box(0.8 - i * 0.12, 0.06, 0.04, "#ffffff", 0, 0.16 + i * 0.3, 0.36)); },
  };
  P[id]?.(); return g;
}

// --- the free side ------------------------------------------------------------
function plaza(scene) {
  const p = W.PLAZA;
  scene.add(shape(blob(p.u, p.v, p.ru + 0.35, p.rv + 0.35, 14, 0.03), "#a34a3c", 0.055), shape(blob(p.u, p.v, p.ru, p.rv, 14, 0.03), "#e8d9c0", 0.065));
  for (let i = 0; i < 44; i++) { const a = rnd(0, 6.28), r = Math.sqrt(rnd()) * 0.86; scene.add(turn(box(rnd(0.5, 0.9), 0.04, rnd(0.4, 0.7), rnd() < 0.5 ? "#d9c6a8" : "#f1e6d2", p.u + Math.cos(a) * p.ru * r, 0.17, p.v + Math.sin(a) * p.rv * r), 0, rnd(0, 3), 0)); }
  for (const [u, v] of [[-p.ru - 0.1, -1.6], [p.ru + 0.1, -1.6]]) { const f = flag("#e2504a", 3.2); f.position.set(p.u + u, 0, p.v + v); scene.add(f); }
}
const fireBase = () => { const g = grp(W.FIRE.u, 0, W.FIRE.v); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; g.add(turn(mesh(new THREE.DodecahedronGeometry(0.28, 0), i % 2 ? "#8d929c" : "#737985", Math.cos(a) * 1.05, 0.15, Math.sin(a) * 1.05), a, a, 0)); } for (let i = 0; i < 4; i++) g.add(turn(cyl(0.12, 0.12, 1.5, 6, "#6b4529", 0, 0.2, 0), Math.PI / 2, 0, i * 0.8)); return g; };
function flame(k) {
  const g = grp(W.FIRE.u, 0.15, W.FIRE.v), a = k / 6 * 6.28, e = (c) => ({ emissive: c, emissiveIntensity: 0.9 });
  g.add(turn(mesh(new THREE.ConeGeometry(0.55, 1.7 + Math.sin(a) * 0.22, 5), "#ff7a2b", 0, 0.8, 0, e("#ff5a10")), 0.06 * Math.sin(a), a / 3, 0.07 * Math.cos(a)),
    mesh(new THREE.ConeGeometry(0.32, 1.1 + Math.cos(a) * 0.2, 5), "#ffd34d", 0.12, 0.62, 0.32, e("#ffc21a")),
    mesh(new THREE.ConeGeometry(0.24, 0.8 + Math.sin(a + 2) * 0.2, 5), "#ff9a3d", -0.42, 0.45, 0.2, e("#ff7a10")));
  for (let i = 0; i < 3; i++) g.add(ball(0.05, 0, "#ffd34d", Math.sin(a + i * 2) * 0.4, 1.7 + ((k / 6 + i / 3) % 1) * 1.1, 0.1, e("#ffc21a")));
  return g;
}
function logs(scene) { for (const a of [0.4, 1.2, 1.95, 2.75]) { const g = grp(W.FIRE.u + Math.cos(a) * 2.35, 0.24, W.FIRE.v + Math.sin(a) * 2.2); g.add(turn(cyl(0.24, 0.24, 1.3, 7, "#7d5230", 0, 0, 0), Math.PI / 2, 0, a)); scene.add(g); } }
function cabin(scene) {
  const g = grp(W.CABIN.u, 0, W.CABIN.v - 1.1); g.rotation.y = 0.12;
  for (let i = 0; i < 6; i++) g.add(box(5.2, 0.38, 3.0, i % 2 ? "#a8713f" : "#94612f", 0, 0.2 + i * 0.38, 0));
  for (const s of [-1, 1]) { const r = box(6.0, 0.2, 2.4, s > 0 ? "#b84f3f" : "#8f3b30", 0, 3.05, s * 0.95); r.rotation.x = s * 0.72; g.add(r); }
  for (const x of [-2.55, 2.55]) { const t = mesh(new THREE.CylinderGeometry(0.02, 1.7, 1.4, 4, 1), "#94612f", x, 2.75, 0); t.scale.set(0.12, 1, 1.15); t.rotation.y = Math.PI / 4 * 0; g.add(t); }
  g.add(box(0.95, 1.6, 0.1, "#5b3b26", 0, 0.95, 1.52), box(0.1, 0.1, 0.1, "#ffd35c", 0.3, 0.95, 1.6));
  for (const x of [-1.65, 1.65]) g.add(box(0.95, 0.8, 0.1, "#ffe08a", x, 1.25, 1.52, { emissive: "#ffc850", emissiveIntensity: 0.45 }), box(1.1, 0.1, 0.14, "#5b3b26", x, 0.8, 1.54), box(0.08, 0.8, 0.12, "#5b3b26", x, 1.25, 1.55));
  g.add(box(0.6, 1.7, 0.6, "#8d929c", 1.7, 3.6, -0.5)); scene.add(g);
  W.REST.slice(0, 8).forEach((r, i) => scene.add(turn(box(1.35, 0.1, 1.5, ["#c2504a", "#4f8ef7", "#e0b040", "#6d8a45"][i % 4], r.u, 0.06, r.v), 0, 0.12, 0)));
}

// --- people -------------------------------------------------------------------
const SKIN = ["#f0c39b", "#d99e6e", "#a96f45", "#f4cfae", "#c68a5c"];
function person(m, i) {
  const k = m.look, bot = k.hat === "bot", skin = bot ? "#b9c4d0" : k.skin ?? SKIN[i % SKIN.length], dark = tint(k.top, -0.13), root = grp(), J = {};
  J.body = grp(0, 0.86, 0); root.add(J.body);
  for (const s of [-1, 1]) { const l = grp(s * 0.21, 0.86, 0); l.add(box(0.3, 0.6, 0.32, dark, 0, -0.32, 0), box(0.33, 0.24, 0.46, "#4a3326", 0, -0.72, 0.05)); root.add(l); J[s < 0 ? "legL" : "legR"] = l; }
  const torso = turn(cyl(0.36, 0.48, 0.82, 6, k.top, 0, 0.4, 0), 0, Math.PI / 6, 0); torso.scale.z = 0.78; J.body.add(torso, box(0.8, 0.13, 0.62, k.trim, 0, 0.09, 0), box(0.16, 0.5, 0.06, k.trim, 0, 0.46, 0.3));
  for (const s of [-1, 1]) { const a = grp(s * 0.47, 0.72, 0); a.add(turn(box(0.26, 0.34, 0.32, tint(k.top, 0.06), 0, -0.06, 0), 0, 0, s * 0.1), box(0.2, 0.4, 0.22, k.top, 0, -0.34, 0), box(0.21, 0.19, 0.23, skin, 0, -0.6, 0)); J.body.add(a); J[s < 0 ? "armL" : "armR"] = a; }
  const h = grp(0, 0.86, 0); J.body.add(h); J.head = h;
  h.add(turn(mesh(new THREE.BoxGeometry(0.8, 0.74, 0.72, 1, 1, 1), skin, 0, 0.38, 0), 0, 0, 0));
  if (bot) { h.add(box(0.66, 0.26, 0.06, "#26323e", 0, 0.42, 0.36), box(0.13, 0.13, 0.05, k.trim === "#3a3a3a" ? "#7ff0ff" : k.trim, -0.16, 0.42, 0.4, { emissive: "#7ff0ff", emissiveIntensity: 0.5 }), box(0.13, 0.13, 0.05, k.trim === "#3a3a3a" ? "#7ff0ff" : k.trim, 0.16, 0.42, 0.4, { emissive: "#7ff0ff", emissiveIntensity: 0.5 }), cyl(0.04, 0.04, 0.3, 5, "#8792a0", 0, 0.88, 0), ball(0.11, 0, m.color, 0, 1.07, 0), box(0.12, 0.26, 0.26, m.color, -0.45, 0.38, 0), box(0.12, 0.26, 0.26, m.color, 0.45, 0.38, 0)); }
  else {
    for (const x of [-0.18, 0.18]) h.add(box(0.1, 0.15, 0.04, "#22242c", x, 0.38, 0.365), box(0.04, 0.05, 0.05, "#ffffff", x + 0.02, 0.42, 0.37));
    h.add(box(0.12, 0.05, 0.04, tint(skin, -0.16), 0, 0.17, 0.365));
    if (k.hat !== "knight" && k.hat !== "helm") h.add(box(0.86, 0.24, 0.78, k.hair, 0, 0.72, -0.02), box(0.86, 0.5, 0.24, k.hair, 0, 0.45, -0.3), box(0.3, 0.14, 0.1, k.hair, -0.2, 0.62, 0.37));
    if (k.beard) h.add(box(0.6, 0.34, 0.14, k.hair, 0, 0.06, 0.34), box(0.34, 0.24, 0.12, k.hair, 0, -0.14, 0.32));
    if (k.glasses) h.add(box(0.28, 0.24, 0.04, "#2b2f3a", -0.19, 0.38, 0.39), box(0.28, 0.24, 0.04, "#2b2f3a", 0.19, 0.38, 0.39), box(0.18, 0.15, 0.04, "#d7f1ff", -0.19, 0.38, 0.41), box(0.18, 0.15, 0.04, "#d7f1ff", 0.19, 0.38, 0.41), box(0.1, 0.05, 0.04, "#2b2f3a", 0, 0.4, 0.4));
  }
  const cone = (r, y, c, n = 6) => mesh(new THREE.ConeGeometry(r, y, n), c);
  ({
    hood: () => { h.add(box(0.96, 0.3, 0.88, k.top, 0, 0.84, -0.04), box(0.98, 0.7, 0.3, k.top, 0, 0.5, -0.36), box(0.12, 0.62, 0.66, k.top, -0.46, 0.5, -0.06), box(0.12, 0.62, 0.66, k.top, 0.46, 0.5, -0.06)); },
    crown: () => { h.add(box(0.9, 0.16, 0.82, k.trim, 0, 0.84, 0)); for (const [x, z] of [[-0.36, 0.32], [0, 0.36], [0.36, 0.32], [-0.36, -0.32], [0.36, -0.32]]) { const c = cone(0.13, 0.3, k.trim, 4); c.position.set(x, 1.04, z); h.add(c); } },
    cap: () => h.add(box(0.9, 0.28, 0.84, m.color, 0, 0.84, -0.02), box(0.76, 0.08, 0.36, tint(m.color, -0.1), 0, 0.74, 0.52)),
    feather: () => h.add(cyl(0.68, 0.72, 0.09, 8, k.top, 0, 0.8, 0), cyl(0.36, 0.46, 0.34, 8, k.top, 0, 1.0, 0), box(0.94, 0.09, 0.84, k.trim, 0, 0.86, 0), turn(box(0.1, 0.72, 0.24, "#ffffff", 0.42, 1.25, -0.06), 0, 0, -0.45)),
    helm: () => h.add(cyl(0.42, 0.58, 0.4, 8, "#c9d2d8", 0, 0.86, 0), box(0.14, 0.4, 0.1, "#c9d2d8", 0, 0.6, 0.39), turn(mesh(new THREE.ConeGeometry(0.13, 0.5, 5), "#f3ead0", -0.6, 0.98, 0), 0, 0, 0.5), turn(mesh(new THREE.ConeGeometry(0.13, 0.5, 5), "#f3ead0", 0.6, 0.98, 0), 0, 0, -0.5)),
    phones: () => h.add(box(0.98, 0.1, 0.18, "#2d2740", 0, 0.92, 0), box(0.16, 0.36, 0.34, k.trim, -0.49, 0.44, 0), box(0.16, 0.36, 0.34, k.trim, 0.49, 0.44, 0), box(0.1, 0.4, 0.14, "#2d2740", -0.49, 0.74, 0), box(0.1, 0.4, 0.14, "#2d2740", 0.49, 0.74, 0)),
    goggles: () => h.add(box(0.9, 0.1, 0.82, "#33404a", 0, 0.68, 0), box(0.32, 0.24, 0.1, "#ffb84d", -0.19, 0.69, 0.42), box(0.32, 0.24, 0.1, "#ffb84d", 0.19, 0.69, 0.42), box(0.2, 0.13, 0.1, "#dff8ff", -0.19, 0.7, 0.45), box(0.2, 0.13, 0.1, "#dff8ff", 0.19, 0.7, 0.45)),
    hardhat: () => h.add(cyl(0.34, 0.52, 0.36, 8, "#ffc933", 0, 0.92, 0), cyl(0.62, 0.62, 0.08, 8, "#f0b51f", 0, 0.76, 0.05), box(0.16, 0.42, 0.9, "#f0b51f", 0, 0.94, 0)),
    wizard: () => { const c = cone(0.5, 1.15, k.hatColor, 7); c.position.set(0.04, 1.36, -0.04); c.rotation.z = -0.12; h.add(cyl(0.78, 0.82, 0.09, 8, k.hatColor, 0, 0.8, 0), c, cyl(0.49, 0.51, 0.13, 7, "#e0b040", 0, 0.9, 0)); },
    knight: () => h.add(box(0.94, 0.9, 0.86, "#77828f", 0, 0.46, 0), box(0.74, 0.14, 0.06, "#1c2028", 0, 0.46, 0.43), box(0.1, 0.36, 0.06, "#1c2028", 0, 0.24, 0.43), box(0.14, 0.4, 0.8, k.trim, 0, 1.06, -0.08)),
    ranger: () => { const c = cone(0.52, 0.7, k.cape, 5); c.position.set(0, 1.12, -0.12); c.rotation.x = -0.3; h.add(cyl(0.74, 0.8, 0.09, 7, k.cape, 0, 0.8, 0), c, box(0.12, 0.42, 0.08, "#e2504a", 0.42, 1.08, 0)); },
    beret: () => h.add(turn(cyl(0.56, 0.48, 0.2, 8, "#8d2f55", 0.08, 0.92, 0), 0, 0, -0.16), box(0.06, 0.16, 0.06, "#8d2f55", 0.08, 1.08, 0)),
    bandana: () => h.add(box(0.9, 0.2, 0.84, m.color, 0, 0.66, 0), turn(box(0.4, 0.14, 0.08, m.color, 0.52, 0.6, -0.36), 0, 0, -0.5)),
    bellhop: () => h.add(cyl(0.4, 0.42, 0.34, 8, k.top, 0, 0.96, 0), cyl(0.44, 0.44, 0.09, 8, k.trim, 0, 0.84, 0), ball(0.09, 0, k.trim, 0, 1.18, 0)),
    bot: () => {},
  })[k.hat]?.();
  const hand = J.armR.children.length && grp(0, -0.62, 0.12); J.armR.add(hand);
  const t = {
    scroll: () => hand.add(turn(cyl(0.13, 0.13, 0.62, 7, "#f6ecd0", 0, 0, 0.12), 0, 0, 1.2), turn(cyl(0.14, 0.14, 0.1, 7, "#c2504a", 0, 0, 0.12), 0, 0, 1.2)),
    staff: () => hand.add(cyl(0.06, 0.06, 2.1, 6, "#8f5c33", 0, 0.45, 0.1), ball(0.2, 0, "#7fe3f7", 0, 1.58, 0.1, { emissive: "#38c6e8", emissiveIntensity: 0.6 })),
    board: () => hand.add(turn(box(0.56, 0.74, 0.07, "#8f5c33", -0.05, 0.12, 0.16), -0.3, 0, 0), turn(box(0.46, 0.6, 0.05, "#ffffff", -0.05, 0.1, 0.21), -0.3, 0, 0)),
    book: () => hand.add(turn(box(0.58, 0.68, 0.18, "#c2504a", -0.06, 0.1, 0.16), -0.3, 0, 0), turn(box(0.5, 0.6, 0.2, "#fff8e6", -0.02, 0.1, 0.16), -0.3, 0, 0)),
    hammer: () => hand.add(cyl(0.06, 0.06, 1.2, 6, "#8f5c33", 0, 0.28, 0.12), box(0.34, 0.32, 0.62, "#8b95a1", 0, 0.92, 0.12)),
    tablet: () => hand.add(turn(box(0.62, 0.5, 0.06, "#2d2740", -0.06, 0.1, 0.18), -0.4, 0, 0), turn(box(0.52, 0.4, 0.04, "#5fe0e6", -0.06, 0.11, 0.22), -0.4, 0, 0)),
    phone: () => hand.add(box(0.32, 0.56, 0.07, "#20303c", 0, 0.14, 0.16), box(0.25, 0.44, 0.04, "#7fe3f7", 0, 0.15, 0.2)),
    wrench: () => hand.add(cyl(0.07, 0.07, 0.86, 6, "#aeb8c4", 0, 0.22, 0.12), box(0.34, 0.16, 0.12, "#aeb8c4", 0, 0.66, 0.12), box(0.1, 0.22, 0.12, "#aeb8c4", -0.13, 0.8, 0.12), box(0.1, 0.22, 0.12, "#aeb8c4", 0.13, 0.8, 0.12)),
    lens: () => hand.add(cyl(0.06, 0.06, 0.56, 6, "#8f5c33", 0, 0.12, 0.12), mesh(new THREE.TorusGeometry(0.28, 0.07, 6, 10), "#e0b040", 0, 0.66, 0.12), turn(cyl(0.26, 0.26, 0.03, 10, "#cdeefb", 0, 0.66, 0.12), Math.PI / 2, 0, 0)),
    flask: () => hand.add(mesh(new THREE.ConeGeometry(0.27, 0.5, 7), "#7fe08a", 0, 0.14, 0.14), cyl(0.08, 0.08, 0.28, 6, "#e9f4f8", 0, 0.46, 0.14)),
    shield: () => { const s = grp(0.02, 0.1, 0.24, box(0.72, 0.74, 0.1, "#8b95a1", 0, 0.1, 0), turn(box(0.51, 0.51, 0.1, "#8b95a1", 0, -0.26, 0), 0, 0, Math.PI / 4), box(0.16, 0.8, 0.12, k.trim, 0, 0.02, 0.02), box(0.6, 0.16, 0.12, k.trim, 0, 0.12, 0.02)); hand.add(s); },
    branch: () => hand.add(cyl(0.06, 0.08, 1.9, 6, "#7a4d2a", 0, 0.36, 0.1), turn(cyl(0.05, 0.06, 0.6, 5, "#7a4d2a", 0.18, 1.12, 0.1), 0, 0, -0.7), ball(0.17, 0, "#7fbf5a", 0.4, 1.4, 0.1), ball(0.17, 0, "#ff9b4a", -0.02, 1.45, 0.1)),
    brush: () => hand.add(cyl(0.05, 0.05, 1.3, 6, "#c58d55", 0, 0.3, 0.12), cyl(0.11, 0.09, 0.18, 6, "#aeb8c4", 0, 0.98, 0.12), mesh(new THREE.ConeGeometry(0.13, 0.34, 6), "#5fc3e6", 0, 1.22, 0.12)),
    camera: () => hand.add(box(0.5, 0.42, 0.6, "#3a3448", 0, 0.12, 0.2), turn(cyl(0.14, 0.17, 0.2, 8, "#8fd3f7", 0, 0.12, 0.58), Math.PI / 2, 0, 0), box(0.12, 0.12, 0.1, "#ff5f5f", 0.16, 0.38, 0.3)),
    bell: () => hand.add(mesh(new THREE.ConeGeometry(0.22, 0.34, 8), "#f2c14e", 0, 0.0, 0.14), cyl(0.05, 0.05, 0.26, 6, "#8f5c33", 0, 0.28, 0.14), ball(0.07, 0, "#8f5c33", 0, -0.2, 0.14)),
    scissors: () => hand.add(turn(box(0.09, 0.86, 0.06, "#dfe5ec", -0.1, 0.44, 0.12), 0, 0, 0.24), turn(box(0.09, 0.86, 0.06, "#dfe5ec", 0.1, 0.44, 0.12), 0, 0, -0.24), mesh(new THREE.TorusGeometry(0.13, 0.05, 5, 8), k.top, -0.14, -0.04, 0.12), mesh(new THREE.TorusGeometry(0.13, 0.05, 5, 8), k.top, 0.14, -0.04, 0.12)),
  }; t[k.held]?.(); J.tool = hand;
  if (k.cape) { const c = box(0.92, 1.12, 0.08, k.cape, 0, 0.2, -0.36); c.rotation.x = 0.12; J.body.add(c); J.cape = c; }
  if (k.pack) J.body.add(box(0.62, 0.62, 0.32, "#8f5c33", 0, 0.46, -0.42), box(0.7, 0.2, 0.24, k.trim, 0, 0.86, -0.42));
  if (k.jet) for (const s of [-0.2, 0.2]) J.body.add(cyl(0.16, 0.19, 0.72, 7, "#aeb8c4", s, 0.42, -0.42), mesh(new THREE.ConeGeometry(0.16, 0.24, 7), k.trim, s, 0.9, -0.42));
  J.root = root; return J;
}
function pose(J, kind, t) {
  const a = t * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
  for (const k of ["legL", "legR", "armL", "armR", "head", "body"]) J[k].rotation.set(0, 0, 0);
  J.root.position.y = 0; J.body.position.y = 0.86; J.tool.visible = true;
  if (kind === "walk") { J.legL.rotation.x = s * 0.75; J.legR.rotation.x = -s * 0.75; J.armL.rotation.x = -s * 0.6; J.armR.rotation.x = s * 0.35 - 0.25; J.root.position.y = Math.abs(c) * 0.09; J.body.rotation.set(0.07, s * 0.08, 0); if (J.cape) J.cape.rotation.x = 0.28 + Math.abs(s) * 0.12; }
  if (kind === "idle") { J.body.position.y += s * 0.025; J.armL.rotation.x = s * 0.06; J.armR.rotation.x = -0.25 - s * 0.05; J.head.rotation.y = s * 0.18; }
  if (kind === "work") { J.tool.visible = false; J.root.position.y = -0.1; J.legL.rotation.x = J.legR.rotation.x = -1.45; J.armL.rotation.x = -1.12 + s * 0.2; J.armR.rotation.x = -1.12 - s * 0.2; J.armL.rotation.z = 0.24; J.armR.rotation.z = -0.24; J.head.rotation.x = 0.13 + c * 0.04; J.body.position.y += c * 0.012; }
  if (kind === "wave") { J.armL.rotation.z = -2.6 + s * 0.38; J.armR.rotation.x = -0.3; J.body.rotation.z = s * 0.05; J.root.position.y = Math.max(0, c) * 0.1; J.head.rotation.z = -s * 0.07; }
  if (kind === "sleep") { J.tool.visible = false; J.root.position.y = -0.62; J.legL.rotation.set(-1.5, 0.45, 0); J.legR.rotation.set(-1.5, -0.45, 0); J.armL.rotation.x = J.armR.rotation.x = -0.55; J.head.rotation.x = 0.42 + s * 0.05; J.body.position.y += s * 0.02; J.body.rotation.x = 0.1; }
}

// --- rendering ------------------------------------------------------------------
async function shoot(scene, r, scale, name, type = "image/png", q) {
  gl.setSize(Math.round(r.w * scale), Math.round(r.h * scale), false);
  Object.assign(camera, { left: r.x / PX, right: (r.x + r.w) / PX, top: -r.y / PX, bottom: -(r.y + r.h) / PX }); camera.updateProjectionMatrix();
  gl.render(scene, camera);
  const b = await new Promise((ok) => canvas.toBlob(ok, type, q));
  const res = await fetch("/save/" + name, { method: "POST", body: b }); if (!res.ok) throw new Error("save " + name);
}
function bounds(o) {
  o.updateMatrixWorld(true); const v = new THREE.Vector3(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  o.traverse((m) => { const p = m.geometry?.attributes.position; if (!p) return; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const q = W.project(v.x, v.z, v.y); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } });
  x0 = Math.floor(x0) - 2; y0 = Math.floor(y0) - 2; return { x: x0, y: y0, w: Math.ceil(x1) + 2 - x0, h: Math.ceil(y1) + 2 - y0 };
}
const ghost = new Map();
const setGhost = (o, on) => o.traverse((m) => { if (!m.material) return; if (on) { ghost.set(m, m.material); m.material = GHOST; } else if (ghost.has(m)) m.material = ghost.get(m); });
const GHOST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** More woods, river and grass around the map, for when the camera follows someone. Its own dice, so the rest stays as it was. */
function beyond(scene) {
  let n = 11; const dice = (a = 0, b = 1) => { n = (n * 16807) % 2147483647; return a + (b - a) * n / 2147483647; };
  const g = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshStandardMaterial({ color: "#3e8a55", roughness: 1 })); g.rotation.x = -Math.PI / 2; g.position.y = -0.04; g.receiveShadow = true; scene.add(g);
  const h = W.RIVER.width / 2;
  for (const [from, to] of [[-70, -30], [30, 46]]) {
    const side = (off) => Array.from({ length: (to - from) / 2 + 1 }, (_, i) => [W.RIVER.at(from + i * 2) + off, from + i * 2]);
    scene.add(shape([...side(-h - 0.35), ...side(h + 0.35).reverse()], "#dcc58c", 0.03), shape([...side(-h), ...side(h).reverse()], "#3fa9e0", 0.07, { roughness: 0.35 }));
  }
  for (let u = -57; u <= 57; u += 3.3) for (let v = -64; v <= 40; v += 3.5) {
    const x = u + dice(-1.3, 1.3), z = v + dice(-1.3, 1.3), size = dice(0.85, 1.45), pick = dice(), turn = dice(0, 6.28);
    if ((Math.abs(x) < 28.5 && z > -26 && z < 22.5) || Math.abs(x - W.RIVER.at(z)) < 3.4 || dice() < 0.12) continue;
    const o = MAKE[pick < 0.72 ? "pine" : "leaf"](size); o.position.set(x, 0, z); o.rotation.y = turn; scene.add(o);
  }
}

export async function bake(what) {
  const props = [];
  if (what.has("map")) {
    const s = new THREE.Scene(); lights(s); s.background = new THREE.Color("#4f9a55");
    ground(s); water(s); camp(s); paths(s); plaza(s); logs(s); cabin(s); s.add(bridge(false), fireBase());
    for (const t of W.ROCKS) { const o = MAKE[t.kind](t.s); o.position.set(t.u, 0, t.v); o.rotation.y = t.turn; s.add(o); }
    const over = [];
    W.TREES.forEach((t, i) => { const o = MAKE[t.kind](t.s); o.position.set(t.u, 0, t.v); o.rotation.y = t.turn; s.add(o); if (t.front) over.push(["tree" + i, o, t.v]); });
    for (const m of CREW) { const o = desk(m); s.add(o); over.push(["desk-" + m.id, o, W.station(m.row, m.col).v + 1]); }
    { const keep = seed; beyond(s); seed = keep; }
    const rail = bridge(true), post = gate(4.0); s.add(rail, post); over.push(["rail", rail, W.BRIDGE.v + 1.25], ["post", post, 4.0]);
    for (const [, o] of over) setGhost(o, true);
    const F = W.VIEW.full; await shoot(s, { x: -F.w / 2, y: -F.h / 2, w: F.w, h: F.h }, 1.5, "map.png"); const O = W.VIEW.wide; await shoot(s, O, 1, "wide.png");
    s.background = null;
    // Each front piece alone, lit and shaded as it stands.
    const all = s.children.filter((o) => !o.isLight);
    for (const [name, o, v] of over) {
      setGhost(o, false); const r = bounds(o);
      for (const x of all) x.visible = x === o;
      await shoot(s, r, 2, name + ".png"); props.push({ name, v: +v.toFixed(2), ...r }); setGhost(o, true);
    }
    for (const x of all) x.visible = false;
    const fr = { x: 0, y: 0, w: 0, h: 0 }; { const b = bounds(flame(0)); Object.assign(fr, { x: b.x - 6, y: b.y - 26, w: b.w + 12, h: b.h + 34 }); }
    for (let k = 0; k < 6; k++) { const f = flame(k); s.add(f); await shoot(s, fr, 2, `fire_${k}.png`); s.remove(f); }
    props.push({ name: "fire", v: W.FIRE.v, ...fr });
  }
  if (what.has("crew")) {
    const s = new THREE.Scene(); lights(s);
    const shade = new THREE.Mesh(new THREE.CircleGeometry(0.62, 14), new THREE.MeshBasicMaterial({ color: "#0c2a14", transparent: true, opacity: 0.34 })); shade.rotation.x = -Math.PI / 2; shade.position.set(0.16, 0.01, -0.03);
    const only = what.only; const R = { x: -52, y: -104, w: 104, h: 128 };
    for (const [i, m] of CREW.entries()) {
      if (only && !only.includes(m.id)) continue;
      const J = person(m, i), g = grp(); g.scale.setScalar(1.06); g.add(J.root); s.add(g, shade);
      const go = async (kind, dir, n) => { g.rotation.y = dir * Math.PI / 4; shade.visible = kind !== "work"; for (let f = 0; f < n; f++) { pose(J, kind, f / n); await shoot(s, R, 2, `${m.id}.${kind}${dir}_${f}.png`); } };
      for (let d = 0; d < 8; d++) await go("walk", d, 8);
      for (const d of [0, 1, 7]) await go("idle", d, 6);
      await go("work", 0, 6); await go("wave", 0, 6); await go("sleep", 0, 4);
      shade.visible = false; g.rotation.y = 0.45; pose(J, "idle", 0); await shoot(s, { x: -27, y: -92, w: 54, h: 54 }, 3, `${m.id}.face.png`);
      s.remove(g, shade);
    }
  }
  if (what.has("map")) for (const [name, c] of [["glow", "#ffe37a"], ["alarm", "#ff5a4d"], ["pick", "#ffffff"]]) {
    const s = new THREE.Scene(); for (let i = 0; i < 10; i++) { const k = i / 10; const g = new THREE.Mesh(name === "pick" ? new THREE.RingGeometry(1.0 + k * 0.1, 1.12 + k * 0.1, 40) : new THREE.CircleGeometry(2.7 * (1 - k * 0.8), 28), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: name === "pick" ? 0.16 : 0.1, depthTest: false })); g.rotation.x = -Math.PI / 2; s.add(g); }
    await shoot(s, { x: -108, y: -72, w: 216, h: 144 }, 1, name + ".png");
  }
  await fetch("/done", { method: "POST", body: JSON.stringify({ props }) });
}
