// Core: renderer, scene, camera, mesh helpers, textures, static-geometry baking.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { THREE };

// ---------- settings ----------
const DEF = { cats: { app: true, dev: true, security: true, system: false, background: false }, maxN: 60, minMem: 30, names: false, shadows: true, panel: 'main' };
let s; try { s = JSON.parse(localStorage.appcorpSettings || '{}'); } catch { s = {}; }
export const S = { ...DEF, ...s, cats: { ...DEF.cats, ...(s.cats || {}) } };
export const saveSettings = () => localStorage.appcorpSettings = JSON.stringify(S);

// ---------- renderer ----------
export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = S.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.body.prepend(renderer.domElement);

export const scene = new THREE.Scene();
scene.background = new THREE.Color('#9fd3f0');
scene.fog = new THREE.Fog('#9fd3f0', 320, 900);
export const cam = new THREE.PerspectiveCamera(32, 1, 2, 1500);
export const controls = new OrbitControls(cam, renderer.domElement);
controls.enableDamping = true; controls.minDistance = 18; controls.maxDistance = 320;
controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.2; controls.screenSpacePanning = false;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.zoomToCursor = true; controls.panSpeed = 1.2;
export function resize() {
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize); resize();

export const hemi = new THREE.HemisphereLight('#ffffff', '#8a7a66', 1.0); scene.add(hemi);
export const sun = new THREE.DirectionalLight('#fff3df', 1.8);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 260 });
scene.add(sun, sun.target);

// ---------- mesh helpers ----------
const MC = new Map();
// shared cached colour materials: never mutated, so bake() can fold many of them into ONE draw call by baking colour into vertices
const PLAIN = new WeakSet(), VCM = new Map();
const isPlain = m => PLAIN.has(m) && !m.map && !m.transparent && m.visible !== false && m.emissive.getHex() === 0 && m.opacity === 1;
function vcMat(m) {
  const k = [m.roughness, m.metalness, m.side, m.flatShading].join('|');
  if (!VCM.has(k)) VCM.set(k, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: m.roughness, metalness: m.metalness, side: m.side, flatShading: m.flatShading }));
  return VCM.get(k);
}
export function mat(c, o) {
  const k = c + (o ? JSON.stringify(o) : '');
  if (!MC.has(k)) { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o }); MC.set(k, m); PLAIN.add(m); }
  return MC.get(k);
}
const GC = {}; export const geo = (k, f) => GC[k] || (GC[k] = f());
export function mesh(g, c, p, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(g, c instanceof THREE.Material ? c : mat(c, o.m));
  m.position.set(x, y, z); m.castShadow = o.cs ?? true; m.receiveShadow = true; p.add(m); return m;
}
export const BOX = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0));
/** box, bottom at y */
export const RB = { on: false };   // when on, small boxes get soft bevelled edges (furniture looks less flat)
export function B(p, w, h, d, c, x, y, z, ry = 0, o) {
  const mn = Math.min(w, h, d), mx = Math.max(w, h, d);
  if (RB.on && !o?.flat && mx < 3.2 && mn >= .045) {
    const q = v => Math.round(v * 50) / 50, W = q(w), H = q(h), D = q(d), r = Math.min(.06, Math.min(W, H, D) * .22);
    const m = mesh(geo(`rb${W}_${H}_${D}`, () => new RoundedBoxGeometry(W, H, D, 2, r).translate(0, H / 2, 0)), c, p, x, y, z, o); m.rotation.y = ry; return m;
  }
  const m = mesh(BOX(), c, p, x, y, z, o); m.scale.set(w, h, d); m.rotation.y = ry; return m;
}
/** cylinder, bottom at y */
export function CY(p, r, h, c, x, y, z, o = {}) {
  const rt = o.rt ?? r, seg = o.seg || 16;
  const m = mesh(geo(`cy${seg}_${(rt / r).toFixed(2)}`, () => new THREE.CylinderGeometry(rt / r, 1, 1, seg).translate(0, .5, 0)), c, p, x, y, z, o);
  m.scale.set(r, h, r); return m;
}
export function SP(p, r, c, x, y, z, o = {}) {
  const seg = o.seg || 14;
  const m = mesh(geo('sp' + seg, () => new THREE.SphereGeometry(1, seg, Math.max(6, seg * .7 | 0))), c, p, x, y, z, o);
  m.scale.setScalar(r); return m;
}
/** capsule centered at its middle, total height h */
export function CAP(p, r, h, c, x, y, z, o = {}) {
  const m = mesh(geo('cap', () => new THREE.CapsuleGeometry(1, 1, 4, 10)), c, p, x, y, z, o);
  m.scale.set(r, Math.max(.01, (h - 2 * r)) / 1 * .5 + r * 0, r); // overridden below
  // CapsuleGeometry(1,1): total height 3 (1 + 2*1). Scale so that radius r, height h
  m.scale.set(r, h / 3, r); return m;
}
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function plane(p, x0, z0, x1, z1, y, tex, tile = 2, color = '#fff', o = {}) {
  const w = x1 - x0, d = z1 - z0, g = new THREE.PlaneGeometry(w, d);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, o.material || new THREE.MeshStandardMaterial({ map: tex, color, roughness: 0.85 }));
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; p.add(m); return m;
}
export function textTex(text, { w = 512, h = 128, font = 'bold 64px Segoe UI', color = '#fff', bg = null, radius = 40 } = {}) {
  const t = canvasTex(w, h, (c) => {
    if (bg) { c.fillStyle = bg; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, radius); c.fill(); }
    c.font = font; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 4);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const hash = s => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
export const lerpAngle = (a, b, t) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
export const fmt = n => { const a = Math.abs(n); if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (n / 1e3).toFixed(1) + 'K'; return Math.floor(n).toLocaleString('en-US'); };

/** Merge all static meshes inside `group` into one mesh per material. Objects flagged userData.dyn (or inside such) are kept. */
export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const buckets = new Map(), drop = [];
  const isDyn = o => { for (let p = o; p && p !== group; p = p.parent) if (p.userData.dyn) return true; return false; };
  group.traverse(o => {
    if (!o.isMesh || isDyn(o) || o.userData.keep) return;
    let g = o.geometry.clone();
    if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (g.morphAttributes) g.morphAttributes = {};
    if (!g.attributes.uv) return;
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    let m = o.material;
    if (isPlain(m)) {
      const n = g.attributes.position.count, col = new Float32Array(n * 3), c = m.color;
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); m = vcMat(m);
    }
    const key = m.uuid + (o.castShadow ? 's' : 'n');
    if (!buckets.has(key)) buckets.set(key, { m, cs: o.castShadow, list: [] });
    buckets.get(key).list.push(g); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  // animated flat screens (each had its own material → its own draw call): one InstancedMesh per group.
  // The original meshes stay as detached proxies, so code that sets screen.material.color keeps working; colours are copied every render.
  const scr = [];
  group.traverse(o => { if (o.isMesh && o.userData.dyn && o.visible && o.geometry.type === 'PlaneGeometry' && o.material.isMeshBasicMaterial && !o.material.map && !o.material.transparent && !isDyn(o.parent)) scr.push(o); });
  if (scr.length > 1) {
    const im = new THREE.InstancedMesh(scr[0].geometry.clone(), new THREE.MeshBasicMaterial({ color: '#fff' }), scr.length), M = new THREE.Matrix4();
    scr.forEach((o, i) => { im.setMatrixAt(i, M.multiplyMatrices(inv, o.matrixWorld)); im.setColorAt(i, o.material.color); o.parent.remove(o); });
    im.userData.keep = true; im.userData.dyn = true; im.computeBoundingSphere();
    im.onBeforeRender = () => { let ch = false; for (let i = 0; i < scr.length; i++) { const c = scr[i].material.color, a = im.instanceColor.array, k = i * 3; if (a[k] !== c.r || a[k + 1] !== c.g || a[k + 2] !== c.b) { a[k] = c.r; a[k + 1] = c.g; a[k + 2] = c.b; ch = true; } } if (ch) im.instanceColor.needsUpdate = true; };
    group.add(im);
  }
  for (const { m, cs, list } of buckets.values()) {
    const merged = mergeGeometries(list, false); list.forEach(g => g.dispose());
    if (!merged) continue;
    const me = new THREE.Mesh(merged, m); me.castShadow = cs; me.receiveShadow = true; me.userData.keep = true; group.add(me);
  }
}
export function disposeGroup(g) {
  g.traverse(o => { if (o.isMesh && o.userData.keep) o.geometry.dispose(); });
  g.parent?.remove(g);
}

// ---------- textures ----------
const noise = (ctx, w, h, n, a) => { for (let i = 0; i < n; i++) { ctx.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${a})`; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); } };
export const TEX = {
  wood: canvasTex(256, 256, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = ['#c8925f', '#bf8755', '#d09a68'][i % 3]; c.fillRect(0, i * 32, w, 32); c.fillStyle = '#0002'; c.fillRect(0, i * 32, w, 2); c.fillRect((i * 97) % w, i * 32, 2, 32); } noise(c, w, h, 900, .05); }),
  herring: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#b98457'; c.fillRect(0, 0, w, h); for (let y = -1; y < 9; y++) for (let x = 0; x < 8; x++) { c.save(); c.translate(x * 32 + 16, y * 32 + 16 + (x % 2) * 16); c.rotate(x % 2 ? Math.PI / 4 : -Math.PI / 4); c.fillStyle = ['#c8925f', '#b07a4c', '#d4a06d'][(x + y) % 3]; c.fillRect(-20, -6, 40, 12); c.restore(); } noise(c, w, h, 800, .05); }),
  carpet: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); noise(c, w, h, 2500, .06); }),
  hex: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 3; const r = 22; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const cx = x * r * 1.5, cy = y * r * 1.732 + (x % 2) * r * .866; c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.closePath(); c.stroke(); } noise(c, w, h, 1500, .04); }),
  tile: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#d9d3c7'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h); c.fillRect(0, 63, w, 2); c.fillRect(63, 0, 2, h); noise(c, w, h, 300, .04); }),
  bigtile: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#ece7df'; c.fillRect(0, 0, w, h); c.fillStyle = '#cfc8bc'; c.fillRect(0, 0, w, 2); c.fillRect(0, 0, 2, h); noise(c, w, h, 400, .03); }),
  checker: canvasTex(128, 128, (c) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? '#c9d1dc' : '#eef1f5'; c.fillRect(x * 32, y * 32, 32, 32); } }),
  marble: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#efeae3'; c.fillRect(0, 0, w, h); c.strokeStyle = '#cfc6ba'; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(Math.random() * w, 0); c.bezierCurveTo(Math.random() * w, h / 3, Math.random() * w, h * 2 / 3, Math.random() * w, h); c.stroke(); } c.fillStyle = '#bbb'; c.fillRect(0, 0, w, 2); c.fillRect(0, 0, 2, h); }),
  rubber: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#3c4048'; c.fillRect(0, 0, w, h); noise(c, w, h, 1500, .08); c.fillStyle = '#2b2e34'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h); }),
  grid: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#c9ced6'; c.fillRect(0, 0, w, h); c.fillStyle = '#9aa1ab'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h); for (const [x, y] of [[20, 20], [100, 20], [20, 100], [100, 100]]) c.fillRect(x, y, 6, 6); }),
  concrete: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#b9b5ae'; c.fillRect(0, 0, w, h); noise(c, w, h, 3000, .08); }),
  grass: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#7fc46a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { c.fillStyle = Math.random() < .5 ? '#73b85e' : '#8dd077'; c.fillRect(Math.random() * w, Math.random() * h, 2, 3); } }),
  asphalt: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#4a4f57'; c.fillRect(0, 0, w, h); noise(c, w, h, 5000, .08); }),
  pave: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#d8d2c8'; c.fillRect(0, 0, w, h); c.fillStyle = '#bfb8ad'; for (let i = 0; i < 4; i++) { c.fillRect(0, i * 32, w, 2); c.fillRect((i % 2) * 32, i * 32, 2, 32); c.fillRect((i % 2) * 32 + 64, i * 32, 2, 32); } noise(c, w, h, 500, .05); }),
  sauna: canvasTex(128, 128, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = ['#d9a066', '#cf9458'][i % 2]; c.fillRect(i * 16, 0, 16, h); c.fillStyle = '#0002'; c.fillRect(i * 16, 0, 1, h); } }),
};

// ---------- dev clock (cheats can override the hour) ----------
export const DEV = { hour: null, speed: 1, fakeLoad: new Map(), fake: [], fakeCos: [] };
// game clock: one day ≈ 5 real minutes
export const CLOCK = (() => { let c; try { c = JSON.parse(localStorage.appcorpClock || 'null'); } catch {} return c || { h: 7.2, day: 1 }; })();
CLOCK.speed = 24 / 300;
export function hourNow() { return CLOCK.h; }
export function tickClock(dt) { if (DEV.hour != null) { CLOCK.h = DEV.hour; DEV.hour = null; } CLOCK.h += dt * (CLOCK.h >= 6 && CLOCK.h < 20 ? 14 / 240 : 10 / 60);   // day 06–20 ≈ 4 min, night ≈ 1 min
  if (CLOCK.h >= 24) { CLOCK.h -= 24; CLOCK.day++; } }
export const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
setInterval(() => localStorage.appcorpClock = JSON.stringify({ h: CLOCK.h, day: CLOCK.day }), 3000);
