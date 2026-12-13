// Kenney Furniture Kit (CC0, www.kenney.nl) — loaded once, cloned synchronously while rooms are built
import { THREE } from './core.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const KIT = new Map();
export async function preloadKit(names) {
  const L = new GLTFLoader();
  await Promise.all(names.map(n => L.loadAsync(n.includes('/') ? `/models/${n}.glb` : `/models/kenney/${n}.glb`).then(g => {
    const s = g.scene; s.updateMatrixWorld(true);
    const TINT = { loungeSofa: '#3d6f8f', loungeDesignSofa: '#2a9d8f', chairDesk: '#2f3b57', chairCushion: '#3d405b', stoolBar: '#e07a5f', loungeChair: '#81b29a' };
    s.traverse(o => { if (o.isMesh) { for (const m of [o.material].flat()) { const hsl = {}; m.color?.getHSL(hsl); if (!m.map && hsl.s > .25 && (hsl.h > .85 || hsl.h < .04)) { m.color.set(TINT[n] || '#5c6b8a'); m.userData.fabric = true; } } const gg = o.geometry; if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2)); o.castShadow = true; o.receiveShadow = true; } });
    const box = new THREE.Box3().setFromObject(s), size = box.getSize(new THREE.Vector3());
    KIT.set(n, { s, size, min: box.min, c: box.getCenter(new THREE.Vector3()) });
  }).catch(e => console.warn('kit', n, e))));
}
export const hasKit = n => KIT.has(n);
// place model n so its footprint width (x) is w, centred on x/z, standing on y, rotated ry
// per-room style: fabric colour (sofas, chairs) and wood tone, taken from the nearest parent with userData.sty
const MATS = new Map();
const styOf = p => { for (let q = p; q; q = q.parent) if (q.userData.sty) return q.userData.sty; return null; };
function restyle(o, sty) {
  o.traverse(m => { if (!m.isMesh) return; const src = m.material, key = src.uuid + sty.fab + sty.wood;
    if (!MATS.has(key)) { let c = null; const hsl = {}; src.color?.getHSL(hsl);
      if (src.userData.fabric) c = sty.fab; else if (!src.map && hsl.h > .04 && hsl.h < .13 && hsl.s > .2 && sty.wood) c = sty.wood;
      MATS.set(key, c ? Object.assign(src.clone(), { color: new THREE.Color(c) }) : src); }
    m.material = MATS.get(key); });
}
export function kit(p, n, x, y, z, ry = 0, w = 1) {
  const k = KIT.get(n); if (!k) return null;
  const sc = w / k.size.x, o = k.s.clone(true), g = new THREE.Group(); const sty = styOf(p); if (sty) restyle(o, sty);
  o.scale.setScalar(sc); o.position.set(-k.c.x * sc, -k.min.y * sc, -k.c.z * sc); g.add(o);
  g.position.set(x, y, z); g.rotation.y = ry; p.add(g); return g;
}

// ---------- Kenney Mini Characters: skinned rigid parts driven by our own procedural poses ----------
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
const CHARS = new Map();
export async function preloadChars(names) {
  const L = new GLTFLoader();
  await Promise.all(names.map(n => L.loadAsync(`/models/characters/${n}.glb`).then(g => {
    const s = g.scene; s.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(s);
    CHARS.set(n, { s, h: box.max.y - box.min.y, min: box.min.y, idle: g.animations.find(a => a.name === 'idle') || g.animations.find(a => a.name === 'static') });
  }).catch(e => console.warn('char', n, e))));
}
export function charModel(n, height = 1.75) {
  const c = CHARS.get(n); if (!c) return null;
  const o = skClone(c.s), sc = height / c.h; o.scale.setScalar(sc); o.position.y = -c.min * sc;
  o.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = true; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius = Math.max(m.geometry.boundingSphere.radius, 1.5); } });   // perf: blob shadow instead of a shadow pass
  if (c.idle) { const mx = new THREE.AnimationMixer(o); mx.clipAction(c.idle).play(); mx.update(0); mx.stopAllAction(); }   // rest = natural idle stance, not the bind T-pose
  const B = {}; for (const k of ['leg-left', 'leg-right', 'torso', 'arm-left', 'arm-right', 'head', 'root']) { const b = o.getObjectByName(k); if (b) B[k] = { b, q: b.quaternion.clone() }; }
  o.updateMatrixWorld(true); const hip = B['leg-left'] ? B['leg-left'].b.getWorldPosition(new THREE.Vector3()).y : .3;
  return { o, B, hip };
}
export const CHAR_NAMES = { m: ['male-a', 'male-b', 'male-c', 'male-d', 'male-e', 'male-f', 'male-g'], f: ['female-a', 'female-b', 'female-c', 'female-d', 'female-e', 'female-f'] };
