// Surroundings: streets, cars, park, neighbours, delivery vans (disk I/O), roof dish (network), day/night.
import { THREE, scene, sun, hemi, B, CY, SP, plane, TEX, canvasTex, rnd, pick, hourNow, bake } from './core.js';
import { skyTint } from './weather.js';
import { plant, X0, X1, Z0, Z1, ENT_X } from './building.js';

const world = new THREE.Group(); scene.add(world);
plane(world, -260, -260, 260, 260, -.34, TEX.grass, 6);
// layout relative to the building footprint
const FZ = Z1 + 8, BZ = Z0 - 14, WX = X0 - 22, EXR = X1 + 26;   // front road z, back road z, west road x, east road x
plane(world, WX + 4, BZ + 4, EXR - 4, FZ - 2, -.31, TEX.pave, 2);
// roads
plane(world, -300, FZ, 300, FZ + 8, -.3, TEX.asphalt, 6);
plane(world, -300, BZ - 4, 300, BZ + 4, -.3, TEX.asphalt, 6);
plane(world, WX - 4, -300, WX + 4, FZ, -.3, TEX.asphalt, 6);
plane(world, EXR - 4, -300, EXR + 4, FZ, -.3, TEX.asphalt, 6);
for (let x = -240; x < 240; x += 4) { B(world, 2, .02, .18, '#f8f4e3', x, -.29, FZ + 4, 0, { cs: false }); B(world, 2, .02, .18, '#f8f4e3', x, -.29, BZ, 0, { cs: false }); }
for (let z = -240; z < FZ; z += 4) { B(world, .18, .02, 2, '#f8f4e3', WX, -.29, z, 0, { cs: false }); B(world, .18, .02, 2, '#f8f4e3', EXR, -.29, z, 0, { cs: false }); }
for (let i = 0; i < 8; i++) B(world, .55, .02, 7.5, '#fff', ENT_X - 3.5 + i * 1, -.28, FZ + 4, 0, { cs: false });
for (const [x0, z0, x1, z1] of [[-300, FZ + 8, 300, FZ + 11], [-300, FZ - 2, WX - 4, FZ], [WX + 4, FZ - 2, EXR - 4, FZ], [EXR + 4, FZ - 2, 300, FZ]]) plane(world, x0, z0, x1, z1, -.22, TEX.pave, 1.5, '#ddd');
// parking lot (east)
const PX0 = X1 + 4, PX1 = EXR - 4;
plane(world, PX0, Z0, PX1, Z1 - 2, -.29, TEX.asphalt, 6, '#bbb');
for (let i = 0; i < 11; i++) for (const x of [PX0 + 1.5, PX1 - 1.5]) B(world, 3, .02, .12, '#fff', x, -.28, Z0 + 3 + i * 4.4, 0, { cs: false });
// park (west)
const KX0 = WX + 4, KX1 = X0 - 4;
plane(world, KX0, BZ + 4, KX1, FZ - 2, -.28, TEX.grass, 4, '#cfe8c0');
export function tree(x, z, s = 1) {
  CY(world, .2 * s, 1.4 * s, '#7a5236', x, -.3, z, { seg: 8 });
  const c = pick(['#4caf50', '#5cb85c', '#66bb6a', '#43a047', '#e9a23b']);
  if (Math.random() < .4) { for (let k = 0; k < 3; k++) CY(world, (1.1 - k * .3) * s, 1.1 * s, c, x, (1 + k * .7) * s, z, { rt: .05, seg: 7 }); }
  else { const a = SP(world, 1.1 * s, c, x, 1.7 * s, z, { seg: 7 }); a.scale.y *= 1.1; SP(world, .75 * s, new THREE.Color(c).offsetHSL(0, 0, .06).getStyle(), x + .45 * s, 2.3 * s, z + .2 * s, { seg: 6 }); }
}
const lampMats = [];
function lamp(x, z, rot = 0) {
  CY(world, .08, 4, '#3d4350', x, -.3, z, { seg: 8 }); const arm = B(world, 1, .08, .1, '#3d4350', x + Math.cos(rot) * .45, 3.6, z - Math.sin(rot) * .45, rot);
  const b = SP(world, .18, '#fff8d6', x + Math.cos(rot) * .9, 3.55, z - Math.sin(rot) * .9, { seg: 8, cs: false, m: { emissive: '#ffd77a', emissiveIntensity: 0 } }); lampMats.push(b.material);
}
for (let x = -110; x < 130; x += 9) { tree(x + rnd(-1, 1), FZ + 9.8, rnd(.8, 1.1)); if (Math.round(x / 9) % 2 === 0) lamp(x + 4.5, FZ + 9.6, -Math.PI / 2); }
for (let x = WX + 8; x < EXR - 4; x += 9) if (Math.abs(x - ENT_X) > 5) lamp(x, FZ - 1, Math.PI / 2);
for (let z = Z0 - 4; z < Z1 + 2; z += 3.2) tree(KX0 + 3 + rnd(-2, 2), z, rnd(.7, 1.1));
const PKC = (KX0 + KX1) / 2;
for (let z = Z0; z < Z1; z += 8) { B(world, .5, .1, 1.6, '#9c6644', KX1 - 2, .1, z); B(world, .1, .5, 1.6, '#9c6644', KX1 - 2.25, .2, z); }
CY(world, 2, .5, '#cfd6dd', PKC, -.3, 2); CY(world, 1.7, .1, '#5ec8f2', PKC, .2, 2, { m: { roughness: .1 } }); CY(world, .25, 1.4, '#cfd6dd', PKC, -.2, 2); SP(world, .3, '#cfd6dd', PKC, 1.3, 2);
for (let x = X0 - 2; x < X1; x += 3.5) if (Math.abs(x - ENT_X) > 3.5) plant(world, x, Z1 + 3.8, 1, -.3, '#d8d2c8');
for (let z = Z0 - 2; z < Z1; z += 5) tree(X1 + 2, z, .8);
// neighbours
const winMask = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = Math.random() < .55 ? '#fff' : '#333'; c.fillRect(x * 32 + 6, y * 32 + 8, 20, 18); } });
const winDay = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#7fb2d6'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) c.fillRect(x * 32 + 6, y * 32 + 8, 20, 18); });
const nightMats = [];
function building(x, z, w, d, h, color) {
  const tex = winDay.clone(); tex.needsUpdate = true; tex.repeat.set(Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 3)));
  const em = winMask.clone(); em.needsUpdate = true; em.repeat.copy(tex.repeat);
  const m = new THREE.MeshStandardMaterial({ color, map: tex, emissive: '#ffcf7a', emissiveMap: em, emissiveIntensity: 0, roughness: .8 }); nightMats.push(m);
  const b = B(world, w, h, d, m, x, -.3, z); b.receiveShadow = true;
  B(world, w + .4, .4, d + .4, new THREE.Color(color).offsetHSL(0, 0, -.15).getStyle(), x, h - .3, z);
  if (Math.random() < .6) B(world, w * .3, 1, d * .3, '#aeb6bf', x + rnd(-w / 4, w / 4), h + .1, z + rnd(-d / 4, d / 4));
}
const BC = ['#e9c46a', '#f4a261', '#e76f51', '#a8dadc', '#cdb4db', '#ffcad4', '#b5e48c', '#d4a373', '#90a4ae'];
for (let x = -150; x < 160; x += rnd(13, 17)) building(x, rnd(FZ + 17, FZ + 20), rnd(9, 12), rnd(8, 11), rnd(3, 5.5), pick(BC));
for (let x = -150; x < 160; x += rnd(13, 17)) building(x, rnd(BZ - 16, BZ - 11), rnd(9, 12), rnd(8, 11), rnd(10, 30), pick(BC));
for (let z = BZ + 6; z < FZ - 6; z += 13) { building(rnd(WX - 16, WX - 13), z, rnd(9, 11), rnd(9, 11), rnd(8, 22), pick(BC)); building(rnd(EXR + 12, EXR + 16), z, rnd(9, 11), rnd(9, 11), rnd(3, 6), pick(BC)); }
// ---- extra street detail (all static → baked into a few draw calls) ----
function bench(x, z, ry = 0) { const g = new THREE.Group(); g.position.set(x, -.25, z); g.rotation.y = ry; world.add(g); B(g, 1.6, .08, .45, '#9c6644', 0, .42, 0); B(g, 1.6, .4, .06, '#9c6644', 0, .62, -.2); for (const dx of [-.7, .7]) B(g, .08, .45, .45, '#3d4350', dx, 0, 0); }
function bin(x, z) { CY(world, .25, .8, '#2f6b4f', x, -.25, z, { seg: 10 }); CY(world, .27, .06, '#1f4a36', x, .55, z, { seg: 10 }); }
function hydrant(x, z) { CY(world, .13, .55, '#d62828', x, -.25, z, { seg: 8 }); SP(world, .14, '#d62828', x, .32, z, { seg: 8 }); B(world, .34, .08, .08, '#d62828', x, .18, z); }
function bush(x, z, s = 1) { SP(world, .6 * s, pick(['#3f8f4a', '#4a9e55', '#367f40']), x, .1, z, { seg: 7 }).scale.y = .75; }
function flowers(x0, z0, w, d) { B(world, w, .25, d, '#7a5236', x0, -.25, z0); for (let i = 0; i < w * d * 3; i++) SP(world, .12, pick(['#ff6b8b', '#ffd166', '#f8f9fa', '#c77dff', '#ff9f1c']), x0 + rnd(-w / 2 + .15, w / 2 - .15), .08, z0 + rnd(-d / 2 + .15, d / 2 - .15), { seg: 5, cs: false }); }
function tlight(x, z, ry) { const g = new THREE.Group(); g.position.set(x, -.3, z); g.rotation.y = ry; world.add(g); CY(g, .08, 3.6, '#2b2f36', 0, 0, 0, { seg: 8 }); B(g, 1.6, .1, .1, '#2b2f36', .8, 3.4, 0); B(g, .32, .9, .3, '#1d2026', 1.5, 2.6, 0); for (const [y, c] of [[3.25, '#ff4d4d'], [2.97, '#ffc94d'], [2.69, '#4dff88']]) SP(g, .09, c, 1.5, y, .16, { seg: 8, cs: false, m: { emissive: c, emissiveIntensity: .8 } }); }
function bikeRack(x, z, n) { for (let i = 0; i < n; i++) { const bx = x + i * .7, c = pick(['#e63946', '#457b9d', '#2a9d8f', '#222', '#ffb703']); for (const dz of [-.45, .45]) { const w = new THREE.Mesh(new THREE.TorusGeometry(.3, .04, 6, 14), new THREE.MeshStandardMaterial({ color: '#222' })); w.position.set(bx, .05, z + dz); w.rotation.y = Math.PI / 2; world.add(w); } B(world, .05, .05, .9, c, bx, .25, z); B(world, .05, .35, .05, c, bx, .25, z - .2); B(world, .2, .05, .3, '#111', bx, .62, z - .2); } }
function pole(x, z) { CY(world, .12, 8, '#6b4f3a', x, -.3, z, { seg: 6 }); B(world, 2.2, .12, .12, '#6b4f3a', x, 7.2, z); }
function billboard(x, y, z, ry, txt, bg, fg) {
  const t = canvasTex(512, 192, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = 'bold 64px Segoe UI'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2); });
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; world.add(g);
  for (const dx of [-3, 3]) CY(g, .12, 3, '#555', dx, 0, 0, { seg: 6 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .25 })); m.position.y = 4.6; g.add(m); B(g, 9.2, 3.6, .15, '#333', 0, 2.8, -.1);
}
// front sidewalk furniture
for (let x = -100; x < 120; x += 18) { if (Math.abs(x - ENT_X) < 8) continue; bench(x, FZ + 9.2, Math.PI); bin(x + 1.6, FZ + 9.3); }
for (let x = -90; x < 120; x += 37) hydrant(x, FZ - 1.2);
for (let x = WX + 10; x < EXR - 6; x += 9) if (Math.abs(x - ENT_X) > 6) flowers(x, FZ - 1.4, 2.2, .7);
bikeRack(ENT_X + 7, FZ - 1.3, 6);
// traffic lights + zebra crossings at the four corners
for (const [x, z, ry] of [[WX - 5, FZ - 1, 0], [WX + 5, FZ + 9, Math.PI], [EXR - 5, FZ - 1, 0], [EXR + 5, FZ + 9, Math.PI]]) tlight(x, z, ry);
for (const cx of [WX, EXR]) for (let i = 0; i < 6; i++) B(world, .55, .02, 6, '#fff', cx - 3 + i * 1.1, -.28, FZ + 4, Math.PI / 2, { cs: false });
// back road: trees + power line
for (let x = -140; x < 150; x += 11) { tree(x + rnd(-1, 1), BZ - 6.5, rnd(.8, 1.2)); }
for (let x = -150; x < 160; x += 22) pole(x, BZ + 5.5);
{ const pts = []; for (let x = -150; x < 160; x += 22) pts.push(new THREE.Vector3(x, 7.1, BZ + 5.5)); for (const dz of [-.9, .9]) { const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => p.clone().setZ(p.z + dz))); world.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#222' }))); } }
// side roads lined with trees and lamps
for (let z = -130; z < FZ - 6; z += 10) { tree(WX - 6.5, z + rnd(-1, 1), rnd(.8, 1.1)); tree(EXR + 6.5, z + rnd(-1, 1), rnd(.8, 1.1)); if (Math.round(z / 10) % 2) { lamp(WX - 5.5, z + 5, 0); lamp(EXR + 5.5, z + 5, Math.PI); } }
// park: winding path, playground, picnic tables, hedges, flower beds, pond with ducks
{
  for (let z = BZ + 6; z < FZ - 3; z += 1.6) B(world, 1.6, .03, 1.7, '#d8c8a8', PKC + Math.sin(z / 6) * 3, -.27, z, Math.sin(z / 9) * .3, { cs: false });
  // playground
  const px = KX0 + 5, pz = Z1 - 8; B(world, 7, .04, 6, '#e9a46b', px, -.27, pz, 0, { cs: false });
  B(world, .9, 1.8, .9, '#ff6b6b', px - 2, -.25, pz - 1.5); const sl = B(world, .8, .08, 3, '#ffd166', px - 2, .55, pz); sl.rotation.x = -.55;
  for (const dx of [-1, 1]) { CY(world, .07, 2.2, '#457b9d', px + 1.5 + dx * 1.2, -.25, pz + 1.6, { seg: 6 }); } B(world, 2.6, .1, .1, '#457b9d', px + 1.5, 1.9, pz + 1.6);
  for (const dx of [-.5, .5]) { B(world, .02, 1.2, .02, '#888', px + 1.5 + dx, .7, pz + 1.6); B(world, .5, .06, .3, '#e63946', px + 1.5 + dx, .65, pz + 1.6); }
  // picnic tables
  for (const [x, z] of [[KX1 - 6, Z0 + 4], [KX1 - 6, Z0 + 12], [KX0 + 4, Z0 + 8]]) { B(world, 1.8, .08, .9, '#9c6644', x, .7, z); for (const dz of [-.7, .7]) B(world, 1.8, .06, .3, '#9c6644', x, .4, z + dz); for (const dx of [-.7, .7]) B(world, .08, .7, .6, '#7a5236', x + dx, -.25, z); }
  // pond
  const pd = CY(world, 4, .05, '#4fb3d9', KX0 + 6, -.26, BZ + 14, { seg: 24, m: { roughness: .1, metalness: .1 } }); pd.scale.z = .6;
  CY(world, 4.3, .04, '#b9a27a', KX0 + 6, -.29, BZ + 14, { seg: 24 }).scale.z = .65;
  for (const [dx, dz] of [[-1, .3], [.8, -.5], [1.8, .6]]) { SP(world, .18, '#fff', KX0 + 6 + dx, -.12, BZ + 14 + dz, { seg: 6 }); SP(world, .1, '#fff', KX0 + 6 + dx + .15, .02, BZ + 14 + dz, { seg: 6 }); B(world, .08, .04, .06, '#ffa500', KX0 + 6 + dx + .26, .02, BZ + 14 + dz); }
  for (let z = BZ + 6; z < FZ - 4; z += 2.2) { bush(KX0 + .8, z, rnd(.7, 1)); bush(KX1 - .8, z + 1, rnd(.7, 1)); }
  flowers(PKC, 8, 3, 3); flowers(PKC, -6, 2.5, 2.5);
}
// building frontage: hedges and planters along the sides, parking lot details
for (let z = Z0; z < Z1; z += 2.4) bush(X0 - 1.6, z, .7);
for (let z = Z0 + 2; z < Z1 - 4; z += 6.6) CY(world, .35, .9, '#ffcc00', (PX0 + PX1) / 2, -.3, z, { seg: 8 });
B(world, 2.2, 2.4, 1.6, '#5c6b73', PX1 - 2, -.25, Z1 - 4); B(world, 2.3, .15, 1.7, '#3d4a52', PX1 - 2, 2.15, Z1 - 4);   // parking booth
// billboards on neighbour roofs + far skyline/hills
billboard(-40, 5.2, FZ + 18.5, Math.PI, 'APPCORP ☁ CLOUD', '#1d3557', '#a8dadc'); billboard(60, 5.2, FZ + 18.5, Math.PI, 'CHILL COFFEE ☕', '#e76f51', '#fff3e0');
for (let a = 0; a < Math.PI * 2; a += .18) { const r = rnd(300, 360), h = rnd(25, 70); const m = CY(world, rnd(30, 60), h, pick(['#7fa68a', '#8bb39a', '#6f9a80']), Math.cos(a) * r, -.4, Math.sin(a) * r, { rt: 0, seg: 6, cs: false }); }
for (let i = 0; i < 40; i++) { const a = rnd(0, Math.PI * 2), r = rnd(190, 260), h = rnd(15, 55); B(world, rnd(10, 18), h, rnd(10, 18), pick(['#b8c4cf', '#c9d1d9', '#a9b5c1', '#d8d2c4']), Math.cos(a) * r, -.4, Math.sin(a) * r, 0, { cs: false }); }
bake(world);   // perf: streets, trees, lamps and neighbour buildings are static → one draw call per material
// cars
function carModel(color, van = false) {
  const g = new THREE.Group();
  if (van) { B(g, 3.4, 1.7, 1.5, color, -.3, .3, 0); B(g, 1, 1.1, 1.45, color, 1.6, .3, 0); B(g, .05, .5, 1.3, '#9fd6f5', 2.1, .9, 0, 0, { cs: false }); B(g, 2, .4, .02, '#fff', -.3, 1.2, .76, 0, { cs: false }); }
  else { B(g, 2.4, .55, 1.1, color, 0, .25, 0); B(g, 1.3, .5, 1, new THREE.Color(color).offsetHSL(0, 0, .1).getStyle(), -.15, .8, 0); B(g, 1.32, .32, 1.02, '#9fd6f5', -.15, .85, 0, 0, { m: { roughness: .1 }, cs: false }); }
  for (const [x, z] of [[-.8, -.5], [.8, -.5], [-.8, .5], [.8, .5]].map(([x, z]) => [x * (van ? 1.4 : 1), z * (van ? 1.25 : 1)])) { const w = CY(g, .25, .2, '#222', x, .25, z - Math.sign(z) * .1, { seg: 10 }); w.rotation.x = Math.PI / 2; }
  return g;
}
const CARC = ['#e63946', '#f1faee', '#457b9d', '#ffb703', '#2a9d8f', '#8338ec', '#222', '#fb8500'];
const cars = [];
for (let i = 0; i < 14; i++) { const g = carModel(pick(CARC)); world.add(g); const dir = i % 2 ? 1 : -1; g.position.set(rnd(-150, 150), -.3, dir > 0 ? FZ + 2 : FZ + 6); g.rotation.y = dir > 0 ? 0 : Math.PI; cars.push({ g, dir, speed: rnd(6, 10), axis: 'x', len: 2.6 }); }
for (let i = 0; i < 6; i++) { const g = carModel(pick(CARC)); world.add(g); const dir = i % 2 ? 1 : -1; g.position.set(dir > 0 ? EXR - 2 : EXR + 2, -.3, rnd(-150, FZ - 4)); g.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; cars.push({ g, dir, speed: rnd(6, 9), axis: 'z', len: 2.6 }); }
for (let i = 0; i < 10; i++) for (const x of [PX0 + 2.5, PX1 - 2.5]) if (Math.random() < .6) { const g = carModel(pick(CARC)); g.position.set(x, -.3, Z0 + 5 + i * 4.4); world.add(g); }
// delivery vans driven by disk I/O
const vans = [];
function spawnVan() {
  const g = carModel(pick(['#ffffff', '#ffd166', '#06d6a0']), true); world.add(g);
  g.position.set(-150, -.3, FZ + 2); vans.push({ g, state: 'in', stopAt: ENT_X, wait: 0 });
}
// roof dish (network) — attached to roof later via export
export const dish = new THREE.Group();
CY(dish, .15, 1.2, '#888', 0, 0, 0, { seg: 8 });
const plate = new THREE.Group(); plate.position.y = 1.4; dish.add(plate);
const pm = SP(plate, 1, '#e5e5e5', 0, 0, 0, { seg: 14, m: { side: THREE.DoubleSide } }); pm.scale.set(1.1, .35, 1.1); pm.rotation.x = -1;
const rings = [...Array(3)].map(() => { const r = new THREE.Mesh(new THREE.TorusGeometry(1, .05, 6, 24), new THREE.MeshBasicMaterial({ color: '#4cc9f0', transparent: true })); r.rotation.x = Math.PI / 2; r.visible = false; dish.add(r); return r; });
export const acFans = [];

// day / night
const daySky = new THREE.Color('#9fd3f0'), nightSky = new THREE.Color('#1a2340'), tmp = new THREE.Color();
export function dayNight(dim = 1, lightsOff = false) {
  const h = hourNow();
  const day = Math.max(0, Math.min(1, Math.sin((h - 5.5) / 14 * Math.PI) * 1.6));
  tmp.copy(nightSky).lerp(daySky, day);
  sun.intensity = (.35 + 1.5 * day) * dim; hemi.intensity = (.65 + .45 * day) * (dim < 1 ? .45 : 1) * (lightsOff ? .38 + .5 * day : 1);
  skyTint(tmp, sun, hemi, day); scene.background.copy(tmp); scene.fog.color.copy(tmp);
  hemi.color.set(dim < 1 || lightsOff ? '#7f8fd6' : '#ffffff');
  sun.color.set(day < .4 ? '#ffb27a' : '#fff3df');
  const ang = Math.max(.25, Math.min(Math.PI - .25, (h - 6) / 12 * Math.PI));
  sun.position.set(Math.cos(ang) * 80, 50 + Math.sin(ang) * 50, 55);
  const night = 1 - day;
  lampMats.forEach(m => m.emissiveIntensity = night * 2.5); nightMats.forEach(m => m.emissiveIntensity = night * 1.2);
  return { day, night };
}
// street-food carts on the front sidewalk: six kinds; each day 4 of them set up at 4 of 6 spots
export const CARTS = [];
const CART_SPOTS = [-30, -22, -14, 14, 22, 30];
const wheel = (g, x, z, r = .25) => { const w = CY(g, r, .1, '#222', x, r, z, { seg: 12 }); w.rotation.x = Math.PI / 2; };
const CART_KINDS = {
  banhmi: { name: '🥖 Bánh mì', menu: ['🥖', '🥪', '🌶️'], lines: ['Bánh mì pate!', 'Thêm đồ chua nha', 'Hai ổ mang đi'], build(g) {
    B(g, 1.8, .85, .9, '#c0392b', 0, .3, 0); for (const wx of [-.7, .7]) wheel(g, wx, .48);
    B(g, 1.5, .6, .7, '#cfe8f5', 0, 1.15, 0, 0, { m: { transparent: true, opacity: .55, roughness: .05 } }); for (let i = 0; i < 6; i++) B(g, .42, .1, .12, '#d4a24c', -.5 + (i % 3) * .5, 1.2 + Math.floor(i / 3) * .14, -.1 + (i % 2) * .2, .2, { cs: false });
    B(g, 2.1, .06, 1.3, '#e63946', 0, 2.15, 0); for (const sx of [-.95, .95]) CY(g, .03, 1, '#777', sx, 1.15, -.5, { seg: 6 }); } },
  che: { name: '🍧 Chè', menu: ['🍧', '🥥', '🍨'], lines: ['Chè thái 1 ly', 'Nhiều đá nhé', 'Mát quá trời'], build(g) {
    B(g, 1.6, .6, 1, '#2a9d8f', .3, .55, 0); wheel(g, -.8, 0, .32); wheel(g, .9, .45, .3); wheel(g, .9, -.45, .3);
    CY(g, .03, .9, '#555', -.6, .3, 0, { seg: 6 }); B(g, .5, .08, .25, '#222', -.6, 1.2, 0);
    for (let i = 0; i < 5; i++) CY(g, .14, .3, pick(['#ffd6a5', '#caffbf', '#9bf6ff', '#ffc6ff', '#fdffb6']), -.05 + i * .2, 1.15, 0, { seg: 10, cs: false }); } },
  trasua: { name: '🧋 Trà sữa', menu: ['🧋', '🥤', '🧊'], lines: ['Trà sữa trân châu', '50% đường thôi', 'Ít đá nha'], build(g) {
    B(g, 1.9, 1, 1, '#8338ec', 0, .25, 0); B(g, 2, .06, 1.1, '#f2efe9', 0, 1.25, 0); for (const wx of [-.7, .7]) wheel(g, wx, .5);
    for (let i = 0; i < 4; i++) CY(g, .08, .26, '#f4e1c6', -.6 + i * .4, 1.31, .2, { seg: 8, cs: false });
    CY(g, .04, 1.5, '#666', .6, 1.25, 0, { seg: 6 }); CY(g, 1.2, .45, '#ffbe0b', .6, 2.7, 0, { rt: .05, seg: 10 }); } },
  kem: { name: '🍦 Kem', menu: ['🍦', '🍨', '🍫'], lines: ['Kem ốc quế!', 'Vị dâu nhé', 'Kem tan rồi 😅'], build(g) {
    B(g, 1.4, .9, .9, '#ffffff', 0, .35, 0); B(g, 1.42, .2, .92, '#ff8fab', 0, .9, 0); for (const wx of [-.55, .55]) wheel(g, wx, .48, .3);
    CY(g, .25, .7, '#e9c46a', 0, 1.3, 0, { rt: .02, seg: 12 }); SP(g, .3, '#ffafcc', 0, 2.1, 0, { seg: 12 }); SP(g, .2, '#fff', 0, 2.38, 0, { seg: 10 }); } },
  xien: { name: '🍢 Xiên nướng', menu: ['🍢', '🌽', '🔥'], lines: ['5 xiên thập cẩm', 'Thơm quá', 'Cho nhiều tương'], build(g) {
    B(g, 1.8, .9, .8, '#3d405b', 0, .3, 0); for (const wx of [-.7, .7]) wheel(g, wx, .45);
    B(g, 1.6, .14, .55, '#222', 0, 1.2, 0); for (let i = 0; i < 9; i++) B(g, .04, .03, .5, pick(['#c1121f', '#e9c46a', '#8d6e63']), -.65 + i * .16, 1.36, 0, 0, { cs: false });
    for (const sx of [-.8, .8]) { CY(g, .02, .9, '#777', sx, 1.2, -.3, { seg: 6 }); SP(g, .16, '#e63946', sx, 2.1, -.3, { seg: 8, cs: false, m: { emissive: '#e63946', emissiveIntensity: .6 } }); }
    for (let i = 0; i < 3; i++) SP(g, .14 + i * .05, '#d9d9d9', -.2 + i * .25, 1.6 + i * .3, 0, { seg: 6, cs: false, m: { transparent: true, opacity: .45 } }); } },
  caphe: { name: '☕ Cà phê', menu: ['☕', '🥛', '🧊'], lines: ['Bạc xỉu 1 ly', 'Đen đá không đường', 'Cà phê muối!'], build(g) {
    wheel(g, -.75, 0, .32); wheel(g, .75, 0, .32); B(g, 1.3, .25, .22, '#333', 0, .45, 0); B(g, .5, .4, .3, '#1d3557', .25, .6, 0);
    CY(g, .03, .55, '#999', .75, .5, 0, { seg: 6 }); B(g, .08, .05, .6, '#333', .75, 1.05, 0);
    B(g, .9, .7, .8, '#6b4226', -.75, .7, 0); B(g, .95, .05, .85, '#f4e1c6', -.75, 1.4, 0); for (let i = 0; i < 3; i++) CY(g, .06, .12, '#fff', -1 + i * .25, 1.45, .1, { seg: 8, cs: false }); } },
};
const cartGroups = [];
let cartDay = '';
function setupCarts() {
  const day = new Date().toDateString(); if (day === cartDay) return; cartDay = day;
  let seed = [...day].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7); const rng = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const kinds = shuffle(Object.keys(CART_KINDS)).slice(0, 4), spots = shuffle([...CART_SPOTS]).slice(0, 4);
  for (const g of cartGroups) world.remove(g); cartGroups.length = 0; CARTS.length = 0;
  kinds.forEach((k, i) => {
    const K = CART_KINDS[k], x = ENT_X + spots[i], z = FZ - 3.2, g = new THREE.Group(); g.position.set(x, -.25, z); world.add(g); cartGroups.push(g);
    K.build(g);
    const ht = new THREE.Group(); ht.position.set(2.6, 0, -1.9); g.add(ht); CY(ht, .05, 1.05, '#555', 0, .25, 0, { seg: 8 }); CY(ht, .25, .04, '#333', 0, .25, 0, { seg: 12 }); CY(ht, .5, .05, '#f2efe9', 0, 1.3, 0, { seg: 16 });
    for (let k = 0; k < 2; k++) CY(ht, .05, .1, pick(['#fff', '#e63946', '#ffd166']), -.15 + k * .3, 1.35, .1, { seg: 8, cs: false });
    const sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex ? signTex(K.name) : null, depthWrite: false })); sg.scale.set(2.4, .6, 1); sg.position.set(0, 3.3, 0); g.add(sg);
    CARTS.push({ x, z: z - 1.1, ry: Math.PI, kind: k, menu: K.menu, lines: K.lines, name: K.name, hx: x + 2.6, hz: z - 1.9, slots: Array(6).fill(null) });
  });
}
function signTex(t) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fffdf6ee'; x.beginPath(); x.roundRect(2, 2, 252, 60, 18); x.fill(); x.fillStyle = '#1d2433'; x.font = 'bold 34px Segoe UI'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 128, 34); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; }
setupCarts(); setInterval(setupCarts, 60000);
// shuttle bus: runs at commute hours, stops at the bus stop near the entrance
export const BUS_STOP = { x: ENT_X + 6, z: FZ - 1.2 };
B(world, 3.4, .1, 1.2, '#24304c', BUS_STOP.x, 2.4, BUS_STOP.z - .2); for (const dx of [-1.5, 1.5]) CY(world, .05, 2.5, '#24304c', BUS_STOP.x + dx, -.25, BUS_STOP.z - .6, { seg: 6 });
B(world, 2.6, .4, .5, '#9c6644', BUS_STOP.x, -.25, BUS_STOP.z - .6); B(world, .8, .5, .05, '#ffd166', BUS_STOP.x + 1.9, 1.8, BUS_STOP.z - .6);
const bus = new THREE.Group(); world.add(bus); bus.visible = false;
B(bus, 9, 2.6, 2.4, '#ffbe0b', 0, .3, 0); B(bus, 9.05, .8, 2.45, '#8fd3ff', 0, 1.6, 0, 0, { m: { roughness: .1 } }); B(bus, 9.1, .3, 2.5, '#fb5607', 0, .7, 0);
for (const wx of [-3, 3]) for (const wz of [-1.2, 1.2]) { const w = CY(bus, .5, .3, '#222', wx, .5, wz, { seg: 12 }); w.rotation.x = Math.PI / 2; }
let busX = -200, busWait = 0;
export const busState = { atStop: false, demand: 0 };
export const BUS_DOOR = { x: BUS_STOP.x + 1.5, z: FZ + .6 };
function busTick(dt) {
  const h = hourNow(), commute = (h > 6.8 && h < 9.2) || (h > 16.8 && h < 23.5) || h < 1;
  if (!bus.visible) { if ((commute || busState.demand > 0) && Math.random() < dt * (busState.demand ? 1 : .4)) { bus.visible = true; busX = -170; busWait = 0; } else return; }
  const stopX = BUS_STOP.x + 4;
  if (busWait > 0) { busWait -= dt; busState.atStop = true; if (busWait <= 0) busX += .01; }
  else { busState.atStop = false; const k = busX < stopX ? Math.min(1, Math.max(.12, (stopX - busX) / 14)) : 1; busX += 14 * dt * k; if (busX < stopX && busX + 14 * dt * k >= stopX - .05) { busX = stopX; busWait = 7; } }
  if (Math.abs(busX - stopX) < .02 && busWait <= 0 && !bus.userData.done) { busWait = 7; bus.userData.done = true; }
  if (busX > 170) { bus.visible = false; bus.userData.done = false; }
  bus.position.set(busX, -.3, FZ + 2);
}
// fire truck: comes while any room is burning, parks by the entrance with flashing lights
const truck = new THREE.Group(); world.add(truck); truck.visible = false;
B(truck, 8, 2.2, 2.5, '#d62828', 0, .4, 0); B(truck, 2.2, 1.4, 2.5, '#b71c1c', 3.2, 2.6, 0); B(truck, 2.3, .7, 2.55, '#8fd3ff', 3.3, 2.9, 0);
B(truck, 5.5, .2, .5, '#ccc', -1, 2.7, 0); for (let i = 0; i < 6; i++) B(truck, .08, .08, .6, '#999', -3.5 + i, 2.8, 0, 0, { cs: false });
for (const wx of [-2.6, 2.6]) for (const wz of [-1.25, 1.25]) { const w = CY(truck, .55, .3, '#222', wx, .55, wz, { seg: 12 }); w.rotation.x = Math.PI / 2; }
const sirens = [SP(truck, .22, '#ff3030', 3, 3.5, -.6, { seg: 8, cs: false }), SP(truck, .22, '#3070ff', 3, 3.5, .6, { seg: 8, cs: false })];
sirens.forEach(m => { m.material = m.material.clone(); m.material.emissive = new THREE.Color(m.material.color); });
let truckX = -170, truckOn = false;
export function fireTruck(on) { truckOn = on; if (on && !truck.visible) { truck.visible = true; truckX = -170; } }
function truckTick(dt, t) {
  if (!truck.visible) return;
  const stop = ENT_X - 14;
  if (truckOn) truckX += Math.max(0, Math.min(18 * dt, (stop - truckX) * dt * 1.5 + 2 * dt * (truckX < stop - .1 ? 1 : 0)));
  else { truckX += 16 * dt; if (truckX > 170) truck.visible = false; }
  truck.position.set(Math.min(truckX, truckOn ? stop : 1e9), -.3, FZ + 2);
  const k = Math.floor(t * 6) % 2; sirens[0].material.emissiveIntensity = k ? 3 : 0; sirens[1].material.emissiveIntensity = k ? 0 : 3;
}
let vanCooldown = 0, ringT = 0;
const offSign = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d'); x.font = '96px Segoe UI Emoji'; x.textAlign = 'center'; x.fillText('📵', 64, 100); return new THREE.CanvasTexture(c); })(), depthTest: false }));
offSign.scale.set(2, 2, 1); offSign.position.y = 4; offSign.visible = false; dish.add(offSign);
// ambulance: comes when an app hangs, parks by the entrance
const amb = new THREE.Group(); world.add(amb); amb.visible = false;
B(amb, 6, 2.4, 2.4, '#f8f9fa', 0, .4, 0); B(amb, 1.8, 1.6, 2.4, '#f8f9fa', 3.6, .4, 0); B(amb, 1.6, .8, 2.45, '#8fd3ff', 3.8, 1.2, 0);
B(amb, 6.05, .35, 2.45, '#e63946', 0, 1.3, 0); B(amb, .3, 1, .06, '#e63946', -.5, 1.6, 1.23); B(amb, 1, .3, .06, '#e63946', -.5, 1.95, 1.23);
for (const wx of [-2, 3.4]) for (const wz of [-1.2, 1.2]) { const w = CY(amb, .5, .3, '#222', wx, .5, wz, { seg: 12 }); w.rotation.x = Math.PI / 2; }
const ambL = [SP(amb, .2, '#ff3030', 3.4, 2.15, -.5, { seg: 8, cs: false }), SP(amb, .2, '#3070ff', 3.4, 2.15, .5, { seg: 8, cs: false })];
ambL.forEach(m => { m.material = m.material.clone(); m.material.emissive = new THREE.Color(m.material.color); });
let ambX = -170, ambOn = false; export const ambState = { parked: false };
export function ambulance(on) { ambOn = on; if (on && !amb.visible) { amb.visible = true; ambX = -170; } }
function ambTick(dt, t) {
  if (!amb.visible) return; const stop = ENT_X - 6;
  if (ambOn) { ambX = Math.min(stop, ambX + Math.max(2, (stop - ambX) * 1.5) * dt); ambState.parked = ambX >= stop - .05; }
  else { ambState.parked = false; ambX += 16 * dt; if (ambX > 170) amb.visible = false; }
  amb.position.set(ambX, -.3, FZ + 2);
  const k = Math.floor(t * 5) % 2; ambL[0].material.emissiveIntensity = k ? 3 : 0; ambL[1].material.emissiveIntensity = k ? 0 : 3;
}
// storage pile: cardboard boxes stack up beside the building when a disk is nearly full
const pile = new THREE.Group(); world.add(pile); const pileBoxes = [];
for (let i = 0; i < 24; i++) { const b = B(pile, .9, .7, .9, i % 3 ? '#c9a66b' : '#b08850', (i % 4) * 1 + Math.random() * .1, Math.floor(i / 8) * .7, (Math.floor(i / 4) % 2) * 1, Math.random() * .3); b.visible = false; pileBoxes.push(b); }
pile.position.set(X1 + 2, -.25, Z1 - 3);
export function storagePile(full) { const n = Math.round(Math.max(0, (full - .85) / .15) * 24); pileBoxes.forEach((b, i) => b.visible = i < n); }
// ---- traffic: per-lane car following (no vehicle may drive into the one ahead); parked specials pull over to the kerb ----
const GAP = 1.6, KERB = FZ + .7, LANE = FZ + 2;
function pullOver(g, parked, dt) { const u = g.userData; u.pz ??= LANE; u.pz += ((parked ? KERB : LANE) - u.pz) * Math.min(1, dt * 2.5); g.position.z = u.pz; return parked || Math.abs(u.pz - LANE) > .6; }
function trafficPass(dt) {
  const lanes = new Map(), put = (k, e) => { if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push(e); };
  for (const c of cars) { const ax = c.axis, p = c.g.position; put(ax + c.dir + ':' + (ax === 'x' ? p.z : p.x), { prog: p[ax] * c.dir, len: c.len, set: v => { p[ax] = v * c.dir; } }); }
  const K = 'x1:' + LANE;
  if (bus.visible && !pullOver(bus, busState.atStop, dt)) put(K, { prog: busX, len: 9.4, set: v => { busX = v; bus.position.x = v; } });
  if (truck.visible && !pullOver(truck, truckOn && truckX >= ENT_X - 14.1, dt)) put(K, { prog: truck.position.x, len: 8.6, set: v => { truckX = Math.min(truckX, v); truck.position.x = v; } });
  if (amb.visible && !pullOver(amb, ambState.parked, dt)) put(K, { prog: amb.position.x, len: 7.6, set: v => { ambX = v; amb.position.x = v; } });
  for (const v of vans) if (!pullOver(v.g, v.state === 'wait', dt)) put(K, { prog: v.g.position.x, len: 4.6, set: x => { v.g.position.x = x; } });
  for (const L of lanes.values()) {
    L.sort((a, b) => b.prog - a.prog);
    for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], lim = a.prog - (a.len + b.len) / 2 - GAP; if (b.prog > lim && a.prog - b.prog < 120) { b.prog = lim; b.set(lim); } }
  }
}
export function updateWorld(dt, t, tot) {
  busTick(dt); truckTick(dt, t); ambTick(dt, t);
  // disk → deliveries (moved below the car loop so the traffic pass sees every vehicle)
  for (const c of cars) {
    const p = c.g.position;
    if (c.axis === 'x') { p.x += c.dir * c.speed * dt; if (p.x > 160) p.x = -160; if (p.x < -160) p.x = 160; }
    else { p.z += c.dir * c.speed * dt; if (p.z > FZ - 2) p.z = -160; if (p.z < -160) p.z = FZ - 2; }
  }

  const diskMB = ((tot?.disk?.read || 0) + (tot?.disk?.write || 0)) / 1048576;
  vanCooldown -= dt;
  if (vanCooldown <= 0 && diskMB > 2 && vans.length < 3) { spawnVan(); vanCooldown = Math.max(4, 30 - diskMB); }
  for (let i = vans.length - 1; i >= 0; i--) {
    const v = vans[i], p = v.g.position;
    if (v.state === 'in') { p.x += 10 * dt * Math.min(1, Math.max(.15, (v.stopAt - p.x) / 12)); if (p.x >= v.stopAt - .1) { v.state = 'wait'; v.wait = 6; } }
    else if (v.state === 'wait') { v.wait -= dt; if (v.wait <= 0) v.state = 'out'; }
    else { p.x += 10 * dt; if (p.x > 160) { world.remove(v.g); vans.splice(i, 1); } }
  }
  trafficPass(dt);
  // network → dish
  const netKB = ((tot?.net?.rx || 0) + (tot?.net?.tx || 0)) / 1024;
  const online = tot?.online !== false; offSign.visible = !online;
  plate.rotation.y += online ? dt * (.2 + Math.min(3, netKB / 200)) : 0;
  ringT += dt * (0.3 + Math.min(4, netKB / 150));
  rings.forEach((r, i) => { const q = (ringT + i / 3) % 1; r.visible = online && netKB > 5; r.position.y = 1.6 + q * 2; r.scale.setScalar(.5 + q * 2.5); r.material.opacity = 1 - q; });
  // GPU temp → AC fan speed
  const temp = tot?.gpu?.temp || 40;
  acFans.forEach(f => f.rotation.y += dt * (2 + Math.max(0, temp - 40) / 4));
  return { vansParked: vans.filter(v => v.state === 'wait').length };
}
