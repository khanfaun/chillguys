// Navigation grid per floor: furniture & walls are rasterised into blocked cells, people path with A*.
import { THREE } from './core.js';

const CELL = 0.35, R = 0.2;              // cell size, body radius (inflation)
let GX0 = -40, GZ0 = -26, NX = 1, NZ = 1, BX0 = -1e9, BZ0 = -1e9, BX1 = 1e9, BZ1 = 1e9;
const floors = [];                        // f -> { sources: Map(key -> boxes[]), grid: Uint8Array, dirty }

export function navInit(x0, z0, x1, z1, nf) {
  BX0 = x0; BZ0 = z0; BX1 = x1; BZ1 = z1;
  GX0 = x0 - 1; GZ0 = z0 - 1; NX = Math.ceil((x1 - x0 + 2) / CELL); NZ = Math.ceil((z1 - z0 + 8) / CELL);
  for (let f = 0; f < nf; f++) floors[f] = { sources: new Map(), grid: new Uint8Array(NX * NZ), dirty: true };
}
const _b = new THREE.Box3();
/** collect obstacle footprints (world xz) from a group's meshes; call before bake() */
export function boxesOf(group, floorY) {
  group.updateMatrixWorld(true);
  const out = [];
  group.traverse(o => {
    if (!o.isMesh || o.userData.room || o.userData.noNav) return;
    if (o.material && o.material.visible === false) return;
    _b.setFromObject(o);
    const lo = _b.min.y - floorY, hi = _b.max.y - floorY;
    if (hi < 0.14 || lo > 1.6) return;                       // floors, rugs, hung art
    if (_b.max.x - _b.min.x > 60 && _b.max.z - _b.min.z > 30) return; // slabs
    const bx = [_b.min.x, _b.min.z, _b.max.x, _b.max.z]; if (o.userData.wall) bx.wall = true; out.push(bx);
  });
  return out;
}
/** rooms people must not cut through: each floor gets a cell -> room index map */
export function navRooms(f, rects) {
  const F = floors[f]; if (!F) return; const m = new Int16Array(NX * NZ).fill(-1);
  rects.forEach(([x0, z0, x1, z1], k) => { for (let j = cj(z0 + .01); j <= cj(z1 - .01); j++) for (let i = ci(x0 + .01); i <= ci(x1 - .01); i++) m[j * NX + i] = k; });
  F.rooms = m;
}
export function navSet(f, key, boxes) { const F = floors[f]; if (!F) return; F.sources.set(key, boxes); F.dirty = true; F.wallsFor = null; }

function rebuild(F) {
  const g = F.grid; g.fill(0);
  for (const boxes of F.sources.values()) for (const [x0, z0, x1, z1] of boxes) {
    const i0 = Math.max(0, Math.floor((x0 - R - GX0) / CELL)), i1 = Math.min(NX - 1, Math.floor((x1 + R - GX0) / CELL));
    const j0 = Math.max(0, Math.floor((z0 - R - GZ0) / CELL)), j1 = Math.min(NZ - 1, Math.floor((z1 + R - GZ0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j * NX + i] = 1;
  }
  // nothing outside the building's outer walls is walkable (only the street side of the ground floor)
  const fi = floors.indexOf(F);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = GX0 + (i + .5) * CELL, z = GZ0 + (j + .5) * CELL;
    if (x < BX0 + .15 || x > BX1 - .15 || z < BZ0 + .15 || (fi > 0 && z > BZ1 - .15)) g[j * NX + i] = 1; }
  F.dirty = false;
}
const ci = x => Math.max(0, Math.min(NX - 1, Math.floor((x - GX0) / CELL)));
const cj = z => Math.max(0, Math.min(NZ - 1, Math.floor((z - GZ0) / CELL)));
const cx = i => GX0 + (i + .5) * CELL, cz = j => GZ0 + (j + .5) * CELL;

function nearestFree(g, i, j) {
  if (!g[j * NX + i]) return [i, j];
  for (let r = 1; r < 10; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
    if (!g[b * NX + a]) return [a, b];
  }
  return [i, j];
}
function los(g, x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / (CELL * .5));
  for (let k = 1; k < n; k++) { const t = k / n; if (g[cj(z0 + (z1 - z0) * t) * NX + ci(x0 + (x1 - x0) * t)]) return false; }
  return true;
}
// binary heap A*
let G = new Float32Array(1), Fs = new Float32Array(1), P = new Int32Array(1), C = new Uint8Array(1);
export function navPath(f, x0, z0, x1, z1, _open) {
  if (!_open) { const p = navPath(f, x0, z0, x1, z1, true, 1); if (p !== null) return p; return navPath(f, x0, z0, x1, z1, true, 0); }
  return navPathI(f, x0, z0, x1, z1, arguments[6]);
}
function navPathI(f, x0, z0, x1, z1, useRooms) {
  const F = floors[f]; if (!F) return [{ x: x1, z: z1 }];
  if (F.dirty) rebuild(F);
  const g = F.grid, N = NX * NZ;
  if (G.length !== N) { G = new Float32Array(N); Fs = new Float32Array(N); P = new Int32Array(N); C = new Uint8Array(N); }
  const [si, sj] = nearestFree(g, ci(x0), cj(z0)), [ti, tj] = nearestFree(g, ci(x1), cj(z1));
  const RM = useRooms ? F.rooms : null, rs = RM ? RM[cj(z0) * NX + ci(x0)] : -1, rt = RM ? RM[cj(z1) * NX + ci(x1)] : -1;
  const banned = k => RM && RM[k] >= 0 && RM[k] !== rs && RM[k] !== rt;
  const losR = (ax, az, bx, bz) => { if (!RM) return true; const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (CELL * .5)); for (let k = 0; k <= n; k++) { const t = k / n; if (banned(cj(az + (bz - az) * t) * NX + ci(ax + (bx - ax) * t))) return false; } return true; };
  if (los(g, cx(si), cz(sj), cx(ti), cz(tj)) && !g[sj * NX + si] && !wallHit(f, x0, z0, x1, z1, BODY + .02) && losR(x0, z0, x1, z1)) return [{ x: x1, z: z1 }];
  G.fill(1e9); C.fill(0);
  const s = sj * NX + si, t = tj * NX + ti, heap = [s];
  const h = k => { const dx = Math.abs(k % NX - ti), dz = Math.abs(((k / NX) | 0) - tj); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
  G[s] = 0; Fs[s] = h(s); P[s] = -1;
  const push = k => { heap.push(k); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (Fs[heap[p]] <= Fs[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && Fs[heap[l]] < Fs[heap[m]]) m = l; if (r < heap.length && Fs[heap[r]] < Fs[heap[m]]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let found = false, it = 0, best = s, bh = 1e9;
  while (heap.length && it++ < 40000) {
    const k = pop(); if (C[k]) continue; C[k] = 1; if (k === t) { found = true; break; }
    { const hk = h(k); if (hk < bh) { bh = hk; best = k; } }
    const i = k % NX, j = (k / NX) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
      const n = b * NX + a; if (g[n] || C[n] || banned(n)) continue;
      if (di && dj && (g[j * NX + a] || g[b * NX + i])) continue;   // no corner cutting
      const ng = G[k] + (di && dj ? 1.414 : 1);
      if (ng < G[n]) { G[n] = ng; Fs[n] = ng + h(n); P[n] = k; push(n); }
    }
  }
  // unreachable target: walk to the closest reachable cell instead of cutting through walls
  const end = found ? t : best;
  if (!found && useRooms) return null;
  if (!found && end === s) return [];
  if (!found) { x1 = cx(end % NX); z1 = cz((end / NX) | 0); }
  const raw = []; for (let k = end; k !== -1; k = P[k]) raw.push([cx(k % NX), cz((k / NX) | 0)]); raw.reverse();
  // string pulling
  const out = []; let ax = x0, az = z0, last = 0;
  for (let i = 1; i < raw.length; i++) if (!los(g, ax, az, raw[i][0], raw[i][1]) || wallHit(f, ax, az, raw[i][0], raw[i][1], BODY + .02) || !losR(ax, az, raw[i][0], raw[i][1])) { const [px, pz] = raw[i - 1]; out.push({ x: px, z: pz }); ax = px; az = pz; }
  { const lx = out.length ? out[out.length - 1].x : x0, lz = out.length ? out[out.length - 1].z : z0;
    if (wallHit(f, lx, lz, x1, z1, -.01)) { const ex = cx(end % NX), ez = cz((end / NX) | 0); if (!wallHit(f, lx, lz, ex, ez, -.01)) { x1 = ex; z1 = ez; } } }
  out.push({ x: x1, z: z1 });
  return out;
}
export function isFree(f, x, z) { const F = floors[f]; if (!F) return true; if (F.dirty) rebuild(F); return !F.grid[cj(z) * NX + ci(x)]; }
export const _navFloors = floors;
// ---- exact wall test: building walls (not furniture) as boxes; a walk segment may never cross one ----
const WALL_KEYS = ['tall', 'st', 'ent'];
function wallBoxes(F) {
  if (F.wallsFor !== F.sources) { F.walls = []; for (const [k, bs] of F.sources) for (const b of bs) if (b.wall || (WALL_KEYS.includes(k) && Math.min(b[2] - b[0], b[3] - b[1]) < 1.2)) F.walls.push(b); F.wallsFor = F.sources; F.wallsN = F.sources.size; }
  if (F.wallsN !== F.sources.size) { F.wallsFor = null; return wallBoxes(F); }
  return F.walls;
}
const segBox = (x0, z0, x1, z1, b, e) => {   // slab test, box shrunk by e
  let t0 = 0, t1 = 1; const dx = x1 - x0, dz = z1 - z0;
  for (const [p, d, lo, hi] of [[x0, dx, b[0] + e, b[2] - e], [z0, dz, b[1] + e, b[3] - e]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    let a = (lo - p) / d, c = (hi - p) / d; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return false;
  }
  return true;
};
/** true if walking straight from (x0,z0) to (x1,z1) on floor f passes through a building wall */
export const BODY = .16;
export function wallHit(f, x0, z0, x1, z1, rad = BODY) {
  const F = floors[f]; if (!F) return false;
  const mnx = Math.min(x0, x1) - rad, mxx = Math.max(x0, x1) + rad, mnz = Math.min(z0, z1) - rad, mxz = Math.max(z0, z1) + rad;
  for (const b of wallBoxes(F)) { if (b[0] > mxx || b[2] < mnx || b[1] > mxz || b[3] < mnz) continue; if (segBox(x0, z0, x1, z1, b, -rad)) return true; }
  return false;
}
export function inWall(f, x, z, rad = 0) { const F = floors[f]; if (!F) return false; for (const b of wallBoxes(F)) if (x > b[0] - rad && x < b[2] + rad && z > b[1] - rad && z < b[3] + rad) return true; return false; }

