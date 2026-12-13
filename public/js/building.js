// Building: floors, rooms (buyable / upgradable), furniture, activity spots, walls.
import { THREE, scene, B, CY, SP, CAP, plane, mat, geo, TEX, textTex, bake, disposeGroup, pick, rnd, RB } from './core.js';
import { preloadKit, kit, hasKit } from './models.js';
await preloadKit(['desk', 'chairDesk', 'computerScreen', 'pottedPlant', 'plantSmall1', 'plantSmall2', 'plantSmall3', 'loungeSofa', 'loungeChair', 'bookcaseOpen', 'kitchenCoffeeMachine', 'trashcan', 'tableCoffee', 'chairCushion', 'tableRound', 'stoolBar', 'lampRoundFloor', 'toilet', 'bookcaseClosedWide', 'loungeDesignSofa', 'sideTable', 'kitchenFridge', 'kitchenCabinet', 'chairModernCushion', 'chairModernFrameCushion', 'chairRounded', 'tableGlass', 'tableCross', 'tableCloth', 'deskCorner', 'stoolBarSquare', 'loungeDesignChair', 'plantSmall1',
  'arcade/arcade-machine', 'arcade/claw-machine', 'arcade/dance-machine', 'arcade/pinball', 'arcade/basketball-game', 'arcade/air-hockey', 'arcade/vending-machine', 'arcade/prize-wheel', 'arcade/ticket-machine', 'arcade/gambling-machine']);
import { navInit, navSet, navRooms, boxesOf } from './nav.js';
export const K = 0.78;   // furniture & people scale inside rooms (rooms keep their size)

export const FH = 3.6, X0 = -36, X1 = 36, Z0 = -22, Z1 = 22, NF = 4;
export const CW = X0 + 7;               // east edge of the service core
export const EX = X0 + 3, EZ = Z0 + 3.5;                 // elevator car
export const FLOOR_COST = [0, 2500, 12000, 40000];
export const POWER_BASE = 26;

export const DEPTS = {
  app:        { name: 'Ứng dụng', color: '#3b82f6' },
  dev:        { name: 'Kỹ thuật / Dev', color: '#8b5cf6' },
  security:   { name: 'An ninh', color: '#ef4444' },
  system:     { name: 'Hệ thống', color: '#f59e0b' },
  background: { name: 'Hậu cần (nền)', color: '#14b8a6' },
};
// type -> meta. power[L-1] = kW used at level L
export const TYPES = {
  lobby:      { name: 'Sảnh chính', icon: '🛎️', cost: 0, power: [1, 1, 1], tex: 'marble', tile: 4 },
  office:     { name: 'Văn phòng', icon: '💼', cost: 400, power: [3, 5, 8], tex: 'hex', tint: '#8da4c4', tile: 3 },
  cafe:       { name: 'Quán cà phê', icon: '☕', cost: 600, power: [2, 3, 4], tex: 'herring' },
  canteen:    { name: 'Nhà ăn', icon: '🍜', cost: 900, power: [2, 4, 5], tex: 'checker', tile: 2.4 },
  arcade:     { name: 'Máy game thùng', icon: '🕹️', cost: 1200, power: [3, 5, 7], tex: 'hex', tint: '#4b3a78', tile: 3 },
  power:      { name: 'Phòng năng lượng', icon: '⚡', cost: 500, power: [0, 0, 0], tex: 'grid', tile: 1.5, supply: [30, 70, 160] },
  playstation:{ name: 'Phòng PlayStation', icon: '🎮', cost: 1500, power: [2, 4, 5], tex: 'carpet', tint: '#3f4a66' },
  gym:        { name: 'Phòng Gym', icon: '🏋️', cost: 2000, power: [2, 3, 5], tex: 'rubber', tile: 2 },
  yoga:       { name: 'Phòng Yoga', icon: '🧘', cost: 1800, power: [1, 1, 2], tex: 'herring', tint: '#f3dcc0' },
  meeting:    { name: 'Phòng họp', icon: '🗣️', cost: 1500, power: [1, 2, 3], tex: 'carpet', tint: '#b9a389' },
  karaoke:    { name: 'Phòng Karaoke', icon: '🎤', cost: 4000, power: [3, 4, 6], tex: 'hex', tint: '#5a2b5e', tile: 3 },
  cinema:     { name: 'Phòng chiếu phim', icon: '🎬', cost: 5000, power: [3, 5, 7], tex: 'carpet', tint: '#5a1e24' },
  server:     { name: 'Phòng máy chủ', icon: '🖥️', cost: 3500, power: [6, 9, 12], tex: 'grid', tile: 1.5 },
  nap:        { name: 'Phòng ngủ trưa', icon: '💤', cost: 6000, power: [1, 2, 2], tex: 'carpet', tint: '#b8a9e0' },
  sauna:      { name: 'Phòng xông hơi', icon: '🧖', cost: 8000, power: [4, 6, 8], tex: 'sauna', tile: 2 },
  massage:    { name: 'Phòng mát-xa', icon: '💆', cost: 7000, power: [1, 2, 3], tex: 'herring', tint: '#e8d3b8' },
  petpark:    { name: 'Vườn thú cưng', icon: '🐶', cost: 9000, power: [1, 1, 2], tex: 'grass', tile: 3 },
  library:    { name: 'Thư viện', icon: '📚', cost: 5000, power: [1, 2, 2], tex: 'wood' },
  restroom:   { name: 'Nhà vệ sinh', icon: '🚻', cost: 0, power: [1, 1, 2], tex: 'tile', tile: 1 },
  tech:       { name: 'Phòng Kỹ thuật', icon: '🔧', cost: 0, power: [1, 1, 1], tex: 'grid', tile: 1.5 },
  hq:         { name: 'Trụ sở Chill Corp', icon: '🏛️', cost: 0, power: [2, 3, 4], tex: 'herring' },
  hall:       { name: 'Sảnh trung tâm', icon: '⛲', cost: 0, power: [1, 2, 2], tex: 'marble', tile: 4 },
};
// Each floor: its own maze of corridors and rooms of different sizes.
// room: [x0, z0, x1, z1, door side (s|n|e|w), type, {lvl, dx}]
export const PLAN = [
 { corr: [[-29,-9,6,-6],[3,-6,6,10],[-29,10,36,13],[21,-14,24,10],[6,-14,21,-11]],
   rooms: [[-29,-22,-19,-9,'s','office',{lvl:1}],[-19,-22,-9,-9,'s','office'],[-9,-22,6,-9,'s','office'],[6,-22,18,-14,'s','office'],[18,-22,36,-14,'s','meeting',{lvl:1}],
     [-29,-6,-16,10,'n','office'],[-16,-6,-5,10,'n','cafe'],[-5,-6,3,10,'e','restroom',{lvl:1}],[6,-11,21,0,'n','office'],[6,0,21,10,'w','office'],
     [24,-14,36,-2,'w','canteen'],[24,-2,36,10,'w','office'],[-29,13,-17,22,'n','office'],[-17,13,-6,22,'n','arcade'],[-6,13,12,22,'n','lobby',{lvl:1,dx:0}],
     [12,13,24,22,'n','office'],[24,13,36,22,'n','office'],[-36,2.2,-29,22,'n','petpark']] },
 { corr: [[-29,-14,12,-11],[12,-14,15,8],[15,-14,36,-11],[-29,-3,12,0],[9,0,12,22],[12,8,36,11]],
   rooms: [[-29,-22,-18,-14,'s','office'],[-18,-22,-8,-14,'s','office'],[-8,-22,4,-14,'s','playstation'],[4,-22,15,-14,'s','office'],[15,-22,36,-14,'s','office'],
     [-29,-11,-17,-3,'n','office'],[-17,-11,-6,-3,'n','yoga'],[-6,-11,12,-3,'n','office'],[-29,0,-17,11,'n','office'],[-17,0,-6,11,'n','restroom',{lvl:1}],
     [-6,0,9,11,'e','office'],[-17,11,9,22,'e','hall',{lvl:1}],[-29,11,-17,22,'e','gym'],[15,-11,25,8,'w','meeting'],[25,-11,36,8,'n','office'],
     [12,11,24,22,'n','office'],[24,11,36,22,'n','office'],[-36,2.2,-29,22,'n','massage']] },
 { corr: [[-29,-12,-1,-9],[-9,-9,-6,11],[-6,1,16,4],[13,-12,16,1],[16,-12,36,-9],[-29,11,36,14]],
   rooms: [[-29,-22,-15,-12,'s','office'],[-15,-22,-1,-12,'s','office'],[-1,-22,13,-9,'e','office'],[13,-22,24,-12,'s','office'],[24,-22,36,-12,'s','meeting'],
     [-29,-9,-18,1,'n','office'],[-18,-9,-9,1,'e','karaoke'],[-29,1,-19,11,'s','office'],[-19,1,-9,11,'e','office'],[-6,-9,13,1,'s','cinema'],
     [-6,4,4,11,'n','office'],[4,4,16,11,'n','office'],[16,-9,26,4,'w','office'],[26,-9,36,4,'n','office'],[16,4,26,11,'s','server'],[26,4,36,11,'s','office'],
     [-29,14,-17,22,'n','restroom',{lvl:1}],[-17,14,-5,22,'n','office'],[-5,14,8,22,'n','office'],[8,14,22,22,'n','office'],[22,14,36,22,'n','office'],[-36,2.2,-29,22,'n','library']] },
 { corr: [[-29,-9,36,-6],[20,-6,23,9],[-14,9,36,12],[-14,-6,-11,9]],
   rooms: [[-29,-22,-18,-9,'s','nap'],[-18,-22,-6,-9,'s','office'],[-6,-22,6,-9,'s','library',{lvl:1}],[6,-22,19,-9,'s','meeting',{lvl:1}],[19,-22,36,-9,'s','power',{lvl:1}],
     [23,-6,36,3,'w','sauna'],[23,3,36,9,'w','office'],[-11,-6,20,9,'s','hq',{lvl:3}],[4,-6,20,2,'n','office',{gone:1}],[4,2,20,9,'s','massage',{gone:1}],
     [-29,-6,-14,4,'n','office'],[-29,4,-14,12,'e','office'],[-29,12,-12,22,'n','restroom',{lvl:1}],[-12,12,2,22,'n','office'],[2,12,14,22,'n','office'],
     [14,12,24,22,'n','office'],[24,12,36,22,'n','office'],[-36,2.2,-29,22,'n','tech',{lvl:1}]] },
];
// rooms built around a screen must have their back wall (screen) far from the camera: face s or e. Swap types if not.
{ const SCR = ['cinema', 'playstation', 'karaoke', 'arcade', 'meeting'], FIX = ['lobby', 'restroom', 'hall', 'tech', 'power', 'server'];
  for (const F of PLAN) for (const a of F.rooms) if (SCR.includes(a[5]) && a[4] !== 's') {
    const area = q => (q[2] - q[0]) * (q[3] - q[1]);
    const b = F.rooms.filter(q => q[4] === 's' && !SCR.includes(q[5]) && !FIX.includes(q[5])).sort((p, q) => Math.abs(area(p) - area(a)) - Math.abs(area(q) - area(a)))[0];
    if (b) { [a[5], b[5]] = [b[5], a[5]]; const lv = x => x[6]?.lvl; const la = lv(a), lb = lv(b); a[6] = { ...(a[6] || {}), lvl: lb }; b[6] = { ...(b[6] || {}), lvl: la }; if (la == null) delete b[6].lvl; if (lb == null) delete a[6].lvl; }
  } }
// every office / café / canteen gets its own look: floor, wall paint, fabric colour, wood tone, desk & chair models
const STYLES = {
  office: [
    { tex: 'carpet', tint: '#9fb3c8', wall: '#e8eef5', fab: '#2f3b57', wood: '#c8a27a', rug: '#7a9cc6', chair: 'chairDesk', desk: 'desk' },
    { tex: 'wood', tint: '#ffffff', wall: '#f1ebe1', fab: '#2a9d8f', wood: '#8b5e3c', rug: '#d9c7a8', chair: 'chairModernCushion', desk: 'desk' },
    { tex: 'hex', tint: '#c7d9c2', wall: '#eef3ea', fab: '#e76f51', wood: '#e9d8b4', rug: '#6fa86a', chair: 'chairDesk', desk: 'tableGlass' },
    { tex: 'carpet', tint: '#b9a8c9', wall: '#f0eaf5', fab: '#6d597a', wood: '#d4b896', rug: '#8e7dbe', chair: 'chairModernFrameCushion', desk: 'desk' },
    { tex: 'bigtile', tint: '#ffffff', wall: '#e9eef0', fab: '#e9c46a', wood: '#5b4636', rug: '#264653', chair: 'chairRounded', desk: 'desk' },
    { tex: 'herring', tint: '#ffffff', wall: '#f5efe6', fab: '#1d3557', wood: '#a0522d', rug: '#457b9d', chair: 'chairModernCushion', desk: 'tableCross' },
    { tex: 'carpet', tint: '#c9c2b4', wall: '#efe9df', fab: '#bc4749', wood: '#b08968', rug: '#a98467', chair: 'chairDesk', desk: 'desk' },
    { tex: 'marble', tint: '#ffffff', wall: '#f4f4f2', fab: '#3a5a40', wood: '#d6ccc2', rug: '#588157', chair: 'chairModernFrameCushion', desk: 'tableGlass' },
  ],
  cafe: [
    { tex: 'herring', tint: '#ffffff', wall: '#f3e6d3', fab: '#6f4e37', wood: '#8b5e3c', chair: 'chairRounded', table: 'tableRound' },
    { tex: 'checker', tint: '#ffffff', wall: '#e8f1ee', fab: '#2a9d8f', wood: '#e9d8b4', chair: 'chairModernFrameCushion', table: 'tableGlass' },
    { tex: 'wood', tint: '#e8d5c0', wall: '#f7ede2', fab: '#f28482', wood: '#c8a27a', chair: 'chairCushion', table: 'tableRound' },
    { tex: 'tile', tint: '#d8e2dc', wall: '#ece4db', fab: '#344e41', wood: '#5b4636', chair: 'chairModernCushion', table: 'tableCross' },
  ],
  canteen: [
    { tex: 'checker', tint: '#ffffff', wall: '#fdf0d5', fab: '#c1121f', wood: '#d4a373', chair: 'chairCushion', table: 'tableCloth' },
    { tex: 'bigtile', tint: '#e0f0ea', wall: '#eaf4f4', fab: '#277da1', wood: '#e9d8b4', chair: 'chairModernCushion', table: 'tableCross' },
    { tex: 'tile', tint: '#fff3e0', wall: '#fff8ec', fab: '#f77f00', wood: '#8b5e3c', chair: 'chairRounded', table: 'tableRound' },
  ],
  library: [{ tex: 'carpet', tint: '#8a6f5a', wall: '#efe6da', fab: '#7f1d1d', wood: '#5b3a29' }, { tex: 'wood', tint: '#ffffff', wall: '#e9ede4', fab: '#3a5a40', wood: '#8b5e3c' }],
  meeting: [
    { tex: 'carpet', tint: '#9fb3d1', wall: '#e8eef7', fab: '#1d3557', wood: '#2b2d42', theme: 'blue' },
    { tex: 'wood', tint: '#ffffff', wall: '#f4ece0', fab: '#bc4749', wood: '#8b5e3c', theme: 'wood' },
    { tex: 'carpet', tint: '#b7c4a8', wall: '#eef3ea', fab: '#344e41', wood: '#5b4636', theme: 'green' },
    { tex: 'herring', tint: '#c9a27a', wall: '#1f2a44', fab: '#7a1f2b', wood: '#3b2418', theme: 'gold' },
  ],
  nap: [{ tex: 'carpet', tint: '#c6b8d8', wall: '#efeaf7', fab: '#6d597a', wood: '#d4b896' }],
  lobby: [{ tex: 'marble', tint: '#ffffff', wall: '#efe9df', fab: '#1f6f78', wood: '#6b4226' }],
  hq: [{ tex: 'herring', tint: '#b98b62', wall: '#1f2a44', fab: '#7a1f2b', wood: '#3b2418', chair: 'chairModernFrameCushion', desk: 'tableGlass' }],
};
export const CORR = PLAN.map(F => F.corr);
const RR_THEMES = [
  { part: '#2b3a7a', door: '#1d2654', floor: '#e2e0ec', wall: '#b9bde0', counter: '#2d2d3a', rail: '#d4a24c', tile: '#cfcbe0' },
  { part: '#a8402a', door: '#c99a62', floor: '#dde8f5', wall: '#efe4d2', counter: '#8b5e3c', rail: '#c99a62', tile: '#c3d4ea' },
  { part: '#2a9d8f', door: '#eaf6f3', floor: '#e8f3f0', wall: '#cfe9e2', counter: '#f2efe9', rail: '#e76f51', tile: '#d2e7e1' },
  { part: '#262626', door: '#3a3a3a', floor: '#efe9dd', wall: '#e6dcc6', counter: '#1f1f1f', rail: '#d4a24c', tile: '#ddd3bf' },
];
const FLOOR_MULT = [1, 1.4, 2, 3];
export const ROOMS = [];
PLAN.forEach((F, f) => F.rooms.forEach(([x0, z0, x1, z1, face, type, o = {}], i) => {
  if (o.gone) return;
  const ns = face === 's' || face === 'n', W = ns ? x1 - x0 : z1 - z0, D = ns ? z1 - z0 : x1 - x0;
  const r = { id: `${f}-${i}`, f, face, type, x0, x1, z0, z1, W, D, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rot: { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[face],
    level: o.lvl || 0, spots: [], anim: [], num: `${f + 1}${String(i + 1).padStart(2, '0')}`,
    cost: Math.round(TYPES[type].cost * FLOOR_MULT[f] * (type === 'office' ? Math.max(.7, W * D / 200) : 1) / 50) * 50 };
  r.name = type === 'hq' ? '🏛️ Trụ sở Chill Corp' : type === 'office' ? `${TYPES.office.icon} VP ${r.num}${['', ' S', ' M', ' L'][W * D >= 150 ? 3 : W * D >= 105 ? 2 : 1]}` : `${TYPES[type].icon} ${TYPES[type].name}`;
  r.tier = W * D >= 150 ? 3 : W * D >= 105 ? 2 : 1;
  r.dX = o.dx ?? (type === 'lobby' ? 0 : -W / 2 + 1.4);
  { const h = (f * 31 + i * 17) % 997, P = STYLES[type]; if (P) { const st = type === 'meeting' ? P[f % P.length] : P[h % P.length]; r.sty = st; r.tex = st.tex; r.tint = st.tint; r.wallColor = st.wall; } }
  if (type === 'restroom') { r.theme = RR_THEMES[f % RR_THEMES.length]; r.tint = r.theme.floor; r.wallColor = r.theme.wall; }
  [r.doorX, r.doorZ] = toW(r, r.dX, D / 2); [r.innerX, r.innerZ] = toW(r, r.dX, D / 2 - 1.3);
  r.nx = Math.round(Math.sin(r.rot)); r.nz = Math.round(Math.cos(r.rot));   // door normal (into the corridor)
  ROOMS.push(r);
}));
// a random walkable point in a corridor of floor f
export function corrPoint(f, m = .9) { const c = pick(CORR[f]); return { x: rnd(c[0] + m, c[2] - m), z: rnd(c[1] + m, c[3] - m) }; }
export const ENT_X = (() => { const l = ROOMS.find(r => r.type === 'lobby'); return l.cx; })();   // main entrance (lobby centre)
export const upgradeCost = r => r.level === 0 ? r.cost : Math.round(Math.max(400, r.cost) * (r.level === 1 ? 2.5 : 6) / 50) * 50;
export function toW(r, x, z) { const c = Math.cos(r.rot), s = Math.sin(r.rot); return [r.cx + x * c + z * s, r.cz - x * s + z * c]; }

export const floors = [];
export const spots = [];          // all live spots
export const pickMeshes = [];     // invisible planes for clicking rooms
export const dyn = [];            // global animated things {f, fn}
export const state = { floorsOpen: 1 };

// =============== furniture helpers ===============
const dynM = (c) => { const m = new THREE.MeshBasicMaterial({ color: c }); return m; };
function chair(p, x, z, ry, c = '#2f3b57') {
  { let q = p; while (q && !q.userData.sty) q = q.parent; const k = kit(p, q?.userData.sty?.chair && !/Desk/.test(q.userData.sty.chair) ? q.userData.sty.chair : 'chairCushion', x, 0, z, ry, .5); if (k) return k; }
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; B(g, .04, .04, .28, '#333', Math.sin(a) * .14, .04, Math.cos(a) * .14, a); }
  CY(g, .03, .38, '#666', 0, .05, 0, { seg: 8 }); B(g, .5, .08, .48, c, 0, .42, 0); B(g, .48, .55, .07, c, 0, .5, -.24);
  return g;
}
function stool(p, x, z, c = '#e07a5f', h = .45) { if (kit(p, 'stoolBar', x, 0, z, 0, .42)) return; CY(p, .04, h, '#777', x, 0, z, { seg: 8 }); CY(p, .2, .06, c, x, h, z, { seg: 14 }); }
export function plant(p, x, z, s = 1, y = 0, pot = '#e8e2d8') {
  if (s < .8 || y > 0 ? kit(p, pick(['plantSmall1', 'plantSmall2', 'plantSmall3']), x, y, z, rnd(0, 6), .42 * Math.max(.6, s)) : kit(p, 'pottedPlant', x, y, z, rnd(0, 6), .6 * s)) return;
  CY(p, .26 * s, .45 * s, pot, x, y, z, { rt: .32 * s, seg: 12 });
  CY(p, .27 * s, .03, '#4a3426', x, y + .43 * s, z, { seg: 12, cs: false });
  const lc = pick(['#4caf50', '#5cb85c', '#3d9a48', '#2e8b57']);
  for (let i = 0; i < 7; i++) { const l = B(p, .1 * s, .75 * s, .28 * s, lc, x + rnd(-.08, .08) * s, y + .4 * s, z + rnd(-.08, .08) * s, i * .9); l.rotation.z = rnd(-.6, .6); l.rotation.x = rnd(-.45, .45); }
}
export function bigPlant(p, x, z) { if (kit(p, 'pottedPlant', x, 0, z, rnd(0, 6), .85)) return; CY(p, .3, .55, '#e8e2d8', x, 0, z, { rt: .24, seg: 12 }); CY(p, .27, .04, '#5b4636', x, .53, z, { seg: 12 }); SP(p, .42, '#3f9b4f', x, .95, z, { seg: 9 }); SP(p, .3, '#4caf50', x + .18, 1.2, z + .1, { seg: 8 }); SP(p, .26, '#57b85c', x - .16, 1.15, z - .12, { seg: 8 }); }
function sofa(p, x, z, ry, c = '#3a6f8f', seats = 3) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  const w = seats * .8 + .4, cc = new THREE.Color(c).offsetHSL(0, 0, .08).getStyle();
  if (hasKit('loungeSofa') && ((n => { for (let k = 0; k < n; k++) kit(g, seats >= 3 ? 'loungeSofa' : 'loungeDesignSofa', (k - (n - 1) / 2) * w / n, 0, 0, 0, Math.min(2.4, w / n)); return true; })(Math.max(1, Math.round(seats / 3))))) return [...Array(seats)].map((_, i) => new THREE.Vector3((i - (seats - 1) / 2) * .8, 0, .12).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(g.position));
  B(g, w, .32, .85, c, 0, .08, 0); B(g, w, .6, .22, c, 0, .32, -.34);
  B(g, .2, .38, .85, c, -w / 2 + .1, .32, 0); B(g, .2, .38, .85, c, w / 2 - .1, .32, 0);
  for (let i = 0; i < seats; i++) { B(g, .74, .12, .62, cc, (i - (seats - 1) / 2) * .8, .4, .06); B(g, .7, .35, .12, cc, (i - (seats - 1) / 2) * .8, .5, -.2); }
  for (const dx of [-w / 2 + .1, w / 2 - .1]) for (const dz of [-.35, .35]) CY(g, .03, .08, '#222', dx, 0, dz, { seg: 6 });
  return [...Array(seats)].map((_, i) => new THREE.Vector3((i - (seats - 1) / 2) * .8, 0, .12).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(g.position));
}
function screenPlane(p, w, h, x, y, z, ry, color, anim, list) {
  const m = new THREE.Mesh(geo('plane', () => new THREE.PlaneGeometry(1, 1)), dynM(color));
  m.scale.set(w, h, 1); m.position.set(x, y, z); m.rotation.y = ry; m.userData.dyn = true; p.add(m);
  if (list) list.push(m); return m;
}
function rug(p, x, z, w, d, c) { B(p, w, .02, d, c, x, .01, z, 0, { cs: false }); }
function lampLight(p, x, z, h = 1.5) { if (kit(p, 'lampRoundFloor', x, 0, z, 0, .45)) return; CY(p, .15, .03, '#333', x, 0, z); CY(p, .02, h, '#333', x, 0, z, { seg: 6 }); CY(p, .2, .25, '#fff4d6', x, h, z, { rt: .12, m: { emissive: '#ffd98a', emissiveIntensity: .5 } }); }

// =============== room builders (local coords; door at front-left, back wall at z=-D/2) ===============
const WB = (...a) => { const m = B(...a); m.userData.wall = true; return m; };   // a hard wall for walkers
function deskUnit(g, r, x, z, facing, L, dc, add) {
  // facing: +1 person faces +z (sits north of desk), -1 faces -z
  const dz = facing > 0 ? .42 : -.42, pz = z;          // pz = pod center line
  const deskZ = pz - dz, personZ = pz - dz * 3;
  const ST = r.sty || {};
  if (!kit(g, ST.desk || 'desk', x, 0, deskZ, facing > 0 ? Math.PI : 0, 1.62)) { B(g, 1.62, .05, .78, '#f4f2ee', x, .72, deskZ); B(g, 1.62, .04, .78, '#cfd5de', x, .68, deskZ);
  for (const sx of [-.76, .76]) B(g, .05, .68, .7, '#9aa3b2', x + sx, 0, deskZ); }
  const mons = L >= 3 ? [-.32, .32] : [0];
  const scr = [];
  for (const mx of mons) {
    const mzz = pz - dz * .45;
    B(g, .55, .36, .04, '#1f2430', x + mx, .9, mzz); B(g, .06, .16, .06, '#1f2430', x + mx, .76, mzz);
    scr.push(screenPlane(g, .5, .3, x + mx, 1.08, mzz - Math.sign(dz) * .025, facing > 0 ? Math.PI : 0, '#1b2740'));
  }
  B(g, .45, .02, .15, '#dfe3ea', x, .77, deskZ - dz * -.25 + (facing > 0 ? -.1 : .1), 0, { cs: false });
  if (Math.random() < .5) CY(g, .045, .1, pick(['#fff', '#e66', '#6ae', '#fc6']), x + .55, .77, deskZ, { seg: 8, cs: false });
  if (L >= 2 && Math.random() < .5) plant(g, x - .6, deskZ + (facing > 0 ? .15 : -.15), .35, .77);
  if (L >= 3) { const lg = new THREE.Group(); lg.position.set(x - .7, .77, deskZ); g.add(lg); CY(lg, .02, .35, '#333', 0, 0, 0, { seg: 6 }); SP(lg, .07, '#ffe9a8', 0, .38, 0, { seg: 6, m: { emissive: '#ffd77a', emissiveIntensity: .8 } }); }
  if (!kit(g, ST.chair || 'chairDesk', x, 0, personZ + (facing > 0 ? -.05 : .05), facing > 0 ? 0 : Math.PI, .55)) chair(g, x, personZ + (facing > 0 ? -.05 : .05), facing > 0 ? 0 : Math.PI, L >= 3 ? '#1d2233' : '#2f3b57');
  add(x, personZ, facing > 0 ? 0 : Math.PI, 'desk', { kind: 'desk', back: .85, screens: scr });
}
const B_ = {
  office(g, r, L, add) {
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, tier = r.tier, dc = '#8fb8d8';
    const ST = r.sty || {}, CAR = ST.rug || ['#6fa86a', '#7a9cc6', '#b48a5a'][tier - 1], CAR2 = new THREE.Color(CAR).offsetHSL(0, 0, -.1).getStyle();
    const x0 = -W2 + 1.1, x1 = W2 - 1.1, z0 = -D2 + 2.1, z1 = D2 - 1.7;
    const nx = Math.max(1, Math.floor((x1 - x0) / 5)), nz = Math.max(1, Math.floor((z1 - z0) / 4.5));
    const all = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) all.push([x0 + (i + .5) * (x1 - x0) / nx, z0 + (j + .5) * (z1 - z0) / nz]);
    all.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    for (const [px, pz] of all.slice(0, Math.max(1, Math.ceil(all.length * [0, .5, .75, 1][L])))) {
      rug(g, px, pz, 4.6, 3.9, CAR); B(g, 4.7, .015, 4, CAR2, px, .005, pz, 0, { cs: false });
      B(g, 3.4, .45, .06, tier === 3 ? '#5b4636' : '#2f6f73', px, .74, pz, 0); B(g, 3.4, .04, .1, '#ffffff', px, 1.19, pz, 0, { cs: false });
      for (const sx of [-.86, .86]) { deskUnit(g, r, px + sx, pz, 1, L, dc, add); deskUnit(g, r, px + sx, pz, -1, L, dc, add); }
      if (L >= 2) plant(g, px + 2.15, pz, .5);
    }
    // back-wall pantry strip: printer, coffee, water, cabinets, whiteboard
    const BZ = -D2 + .5, LX = -W2 + .14;
    B(g, 1, 1, .7, '#e9ecef', x0 + .4, 0, BZ); B(g, .8, .08, .5, '#343a40', x0 + .4, 1, BZ); add(x0 + .4, BZ + 1.1, Math.PI, 'print', { kind: 'leisure', back: -.7, stand: true });
    cab(g, x0 + 2.3, BZ, 1.8, .95, .6, '#8b5e3c', '#f2efe9'); B(g, .45, .55, .4, '#c0392b', x0 + 2, .95, BZ); add(x0 + 2, BZ + 1.1, Math.PI, 'brew', { kind: 'leisure', back: -.7, stand: true });
    B(g, .45, 1.1, .45, '#dfe6ee', x0 + 3.8, 0, BZ); CY(g, .17, .45, '#7cc7f2', x0 + 3.8, 1.1, BZ); add(x0 + 3.8, BZ + 1, Math.PI, 'water', { kind: 'leisure', back: -.6, stand: true });
    for (let x = x0 + 5.2; x < x1 - .5; x += 1.2) cab(g, x, BZ - .05, 1.1, 1.2, .5, tier === 3 ? '#6b4226' : '#c9ced6', '#8d99ae');
    B(g, 2.4, 1.2, .06, '#ffffff', 0, .9, -D2 + .1); B(g, 2.5, 1.3, .04, '#adb5bd', 0, .85, -D2 + .07, 0, { cs: false });
    art(g, LX, 0, Math.PI / 2, 1.4, 1);
    plant(g, W2 - .6, -D2 + .6, 1.1); plant(g, W2 - .6, D2 - .6, 1); if (tier >= 2) plant(g, -W2 + .6, -D2 + .6, 1);
    if (tier === 3) { B(g, .06, 1.4, 3, '#24304c', W2 - .1, .7, 0); const sc = screenPlane(g, 2.8, 1.2, W2 - .14, 1.4, 0, -Math.PI / 2, '#2a9d8f'); r.anim.push(t => sc.material.color.setHSL(.45 + Math.sin(t * .4) * .05, .6, .45)); }
  },
  tech(g, r, L, add) {   // workshop for the small-job crew
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K;
    for (let z = -D2 + 1.5; z < D2 - 2; z += 3.2) { B(g, 1.1, .9, 2.4, '#6c757d', -W2 + .8, 0, z); B(g, 1.15, .06, 2.45, '#adb5bd', -W2 + .8, .9, z); B(g, .3, .25, .4, '#f77f00', -W2 + .8, .96, z - .5); CY(g, .12, .3, '#e63946', -W2 + .8, .96, z + .6, { seg: 8 }); }
    for (let z = -D2 + 1.2; z < D2 - 2; z += 2.2) { shelf(g, W2 - .35, z, -Math.PI / 2, 1.8, 1.9, '#5a6170'); }
    for (let k = 0; k < 4; k++) B(g, .5, 1.9, .5, ['#2a9d8f', '#f77f00', '#22325c', '#e63946'][k], -W2 + 2.2 + k * .55, 0, -D2 + .35);
    B(g, .7, 1.6, .5, '#d6d9de', 0, 0, D2 - 3); B(g, .5, .3, .02, '#2bb673', 0, 1.2, D2 - 2.74, 0, { cs: false });
    for (let k = 0; k < 4; k++) add(-.6 + (k % 2) * 1.2, -D2 + 3 + Math.floor(k / 2) * 3, Math.PI / 2 * (k % 2 ? -1 : 1), 'guard', { kind: 'npc', stand: true });
  },
  lobby(g, r, L, add) {
    // entrance is behind (local back wall) at x=0; corridor door at front x=0. Keep x∈[-1.6,1.6] clear.
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, GOLD = '#d4a24c', NAVY = '#1f2a44', MARB = '#f1ede6';
    // floor: marble border, navy-and-gold runner along the walkway, inlaid compass medallion
    B(g, 2 * W2 - .4, .015, 2 * D2 - .4, MARB, 0, .006, 0, 0, { cs: false, flat: true });
    B(g, 3.2, .02, 2 * D2 - .6, GOLD, 0, .01, 0, 0, { cs: false, flat: true }); B(g, 2.9, .025, 2 * D2 - .7, NAVY, 0, .012, 0, 0, { cs: false, flat: true });
    CY(g, 1.3, .03, GOLD, 0, .013, 0, { seg: 32, cs: false }); CY(g, 1.15, .035, '#f3efe6', 0, .014, 0, { seg: 32, cs: false });
    for (let k = 0; k < 4; k++) B(g, 2, .04, .12, NAVY, 0, .016, 0, k * Math.PI / 4, { cs: false, flat: true });
    // reception: navy desk with marble top and gold strip, backlit logo wall behind
    const RX = -W2 + 2.6, RZ = D2 - 2.4;   // reception faces the street door
    B(g, 3.6, 1.05, .9, NAVY, RX, 0, RZ); B(g, 3.8, .08, 1.1, MARB, RX, 1.05, RZ); B(g, .9, 1.05, 2.2, NAVY, RX - 1.4, 0, RZ - 1.2); B(g, 3.62, .06, .02, GOLD, RX, .75, RZ - .46, 0, { cs: false });
    B(g, 5, 2.6, .12, '#2b2d42', RX, 0, D2 - .45); B(g, 5.1, .06, .16, GOLD, RX, 2.6, D2 - .45, 0, { cs: false });
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1), new THREE.MeshBasicMaterial({ map: textTex('🏛️ CHILL CORP', { color: '#ffd166', w: 1024, h: 244, font: 'bold 120px Segoe UI' }), transparent: true }));
    logo.position.set(RX, 1.75, D2 - .53); logo.rotation.y = Math.PI; logo.userData.dyn = true; g.add(logo);
    B(g, 4.6, .04, .04, '#ffd166', RX, 1.15, D2 - .54, 0, { cs: false, m: { emissive: '#ffd166', emissiveIntensity: 1 } });
    B(g, .35, .25, .3, '#222', RX + .8, 1.13, RZ); B(g, .5, .32, .03, '#5aa9ff', RX + .8, 1.3, RZ - .05, 0, { cs: false, m: { emissive: '#5aa9ff', emissiveIntensity: .6 } });
    SP(g, .12, '#e63946', RX - .9, 1.16, RZ, { seg: 8 });   // bell
    add(RX, RZ + .9, Math.PI, 'guard', { kind: 'npc', back: -.8 });
    // security gates either side of the walkway
    for (const x of [-1.5, 1.5]) { B(g, .3, 1, 1.2, '#c7ced8', x, 0, 1.2, 0, { m: { metalness: .6, roughness: .3 } }); B(g, .32, .04, 1.22, '#2bb673', x, 1, 1.2, 0, { cs: false, m: { emissive: '#2bb673', emissiveIntensity: .8 } }); }
    // waiting lounge on the right: L-shaped sofas, coffee table, magazines, floor lamp, rug
    const LX = W2 - 2.6;
    rug(g, LX - .3, .2, 4, 5, '#c9b79c'); B(g, 3.6, .03, 4.6, '#e9dcc9', LX - .3, .01, .2, 0, { cs: false });
    for (const v of sofa(g, W2 - .8, .2, -Math.PI / 2, '#1f6f78', 3)) add(v.x, v.z, -Math.PI / 2, 'wait', { kind: 'leisure', back: .8 });
    for (const v of sofa(g, LX - .5, -2.4, 0, '#1f6f78', 2)) add(v.x, v.z, 0, 'wait', { kind: 'leisure', back: .8 });
    B(g, 1.6, .38, .9, '#3b2418', LX - .6, 0, .3); B(g, 1.7, .04, 1, MARB, LX - .6, .38, .3);
    for (let k = 0; k < 3; k++) B(g, .35, .02, .26, pick(['#e63946', '#3a86ff', '#ffd166']), LX - 1 + k * .38, .42 + k * .005, .3, k * .2, { cs: false });
    lampLight(g, W2 - .7, -2.6, 1.7); lampLight(g, W2 - .7, 2.9, 1.7);
    // fountain on the left, front half (water surface sits clearly above the rim: no z-fighting)
    const FX = -W2 + 2.6, FZ = -D2 + 2.8;
    CY(g, 1.3, .4, '#d9dde3', FX, 0, FZ, { seg: 24 }); CY(g, 1.12, .03, '#5ec8f2', FX, .41, FZ, { seg: 24, m: { roughness: .1 } });
    CY(g, .16, 1.2, '#d9dde3', FX, .4, FZ, { seg: 12 }); CY(g, .55, .1, '#d9dde3', FX, 1.6, FZ, { seg: 16 }); CY(g, .45, .03, '#5ec8f2', FX, 1.71, FZ, { seg: 16, cs: false }); SP(g, .18, '#f2f2f2', FX, 1.95, FZ, { seg: 10 });
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(.05, .45, 1.2, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: .4, depthWrite: false }));
    jet.position.set(FX, 1.05, FZ); jet.userData.dyn = true; g.add(jet); r.anim.push(t => jet.scale.set(1 + Math.sin(t * 6) * .06, 1, 1 + Math.cos(t * 6) * .06));
    for (let k = 0; k < 2; k++) { const a = Math.PI / 2 - k * Math.PI / 2, bx = FX + Math.sin(a) * 2, bz = FZ + Math.cos(a) * 2;
      const q = new THREE.Group(); q.position.set(bx, 0, bz); q.rotation.y = a; g.add(q); B(q, 1.5, .42, .45, '#8b5e3c', 0, 0, 0); B(q, 1.5, .06, .45, '#a47148', 0, .42, 0); add(bx, bz, a + Math.PI, 'bench', { kind: 'leisure', back: .6 }); }
    // gold-capped columns and a ring chandelier over the medallion
    for (const [x, z] of [[-2.6, -D2 + 1.2], [2.6, -D2 + 1.2], [-2.6, D2 - 1.2], [2.6, D2 - 1.2]]) { CY(g, .32, 3.3, '#f3efe6', x, 0, z, { seg: 16 }); CY(g, .45, .25, GOLD, x, 0, z, { seg: 16 }); CY(g, .45, .2, GOLD, x, 3.14, z, { seg: 16 }); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, .05, 6, 32), new THREE.MeshStandardMaterial({ color: GOLD, metalness: .8, roughness: .3 })); ring.rotation.x = Math.PI / 2; ring.position.set(0, 3.1, 0); g.add(ring);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; SP(g, .1, '#fff3c4', Math.sin(a) * 1.1, 3, Math.cos(a) * 1.1, { seg: 8, cs: false, m: { emissive: '#ffd166', emissiveIntensity: 1.2 } }); }
    // directory screen + plants + art
    B(g, .1, 1.6, 1.1, '#111', -W2 + .12, .6, .3); { const dir = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.4), new THREE.MeshBasicMaterial({ map: textTex('📍 Sơ đồ', { color: '#fff', bg: '#24304c', w: 256, h: 360, font: 'bold 40px Segoe UI' }) })); dir.rotation.y = Math.PI / 2; dir.position.set(-W2 + .18, 1.4, .3); g.add(dir); }
    bigPlant(g, -2.2, -D2 + .7); bigPlant(g, 2.2, -D2 + .7); bigPlant(g, -2.2, D2 - .7); bigPlant(g, 2.2, D2 - .7);
    plant(g, W2 - .7, D2 - .7, 1.2); plant(g, -W2 + .7, D2 - .7, 1.1);
    art(g, W2 - .06, -D2 + 1.4, -Math.PI / 2, 1.4, 1);
  },
  cafe(g, r, L, add) {
    B(g, 8, 1.05, .8, '#6b4226', 1.6, 0, -6.1); B(g, 8.1, .08, .9, '#2b1d14', 1.6, 1.05, -6.1);
    B(g, .7, .65, .55, '#c0392b', -1, 1.13, -6.25); B(g, .7, .65, .55, '#7f8c8d', .2, 1.13, -6.25);
    for (const bx of [-1, .2]) add(bx, -7, 0, 'brew', { kind: 'leisure', back: .7, stand: true });
    for (let i = 0; i < 5; i++) CY(g, .06, .12, '#fff', 2 + i * .3, 1.13, -6.1, { seg: 8, cs: false });
    B(g, 1.4, .5, .5, '#e9dcc9', 4.6, 1.13, -6.3); for (let i = 0; i < 3; i++) SP(g, .12, pick(['#f4a261', '#e9c46a', '#d4a373']), 4.2 + i * .4, 1.75, -6.3, { seg: 8 });
    const n = [3, 5, 6][L - 1];
    for (let i = 0; i < n; i++) { const x = -1.6 + i * 1.25; stool(g, x, -5.1, '#e07a5f', .75); add(x, -5.1, Math.PI, 'coffee', { kind: 'leisure', back: -.8, y: .3, stool: true }); }
    const tables = [[-1.4, -1.2], [3.2, -1.2], [-1.4, 3.4], [3.2, 3.4], [5.8, -1.2], [5.8, 3.4]].slice(0, [2, 4, 6][L - 1]);
    for (const [tx, tz] of tables) {
      CY(g, .5, .05, '#f2efe9', tx, .72, tz); CY(g, .05, .72, '#333', tx, 0, tz, { seg: 8 }); CY(g, .25, .03, '#333', tx, 0, tz);
      CY(g, .05, .1, '#fff', tx + .1, .77, tz, { seg: 8, cs: false });
      chair(g, tx, tz - .85, 0, '#8a5a44'); add(tx, tz - .85, 0, 'coffee', { kind: 'leisure', back: .7 });
      chair(g, tx, tz + .85, Math.PI, '#8a5a44'); add(tx, tz + .85, Math.PI, 'coffee', { kind: 'leisure', back: .7 });
    }
    plant(g, 6.2, 6.2, 1.2); bigPlant(g, 6.2, -3.6);
    if (L >= 2) { sofa(g, 1.6, 6.3, Math.PI, '#8a5a44', 3); lampLight(g, 4, 6.2); }
  },
  canteen(g, r, L, add) {
    B(g, 9, .95, .8, '#d9d9d9', 1.6, 0, -6.2); B(g, 9, .08, .9, '#a0a7b0', 1.6, .95, -6.2);
    for (let i = 0; i < 10; i++) B(g, .6, .1, .5, pick(['#f5c242', '#e76f51', '#7bc96f', '#f4a261', '#fff', '#c1121f']), -2.4 + i * .85, 1.03, -6.2, 0, { cs: false });
    B(g, 9, .05, .3, '#c7ced8', 1.6, 1.6, -6.5); B(g, 1.1, 2, .8, '#e5e9ef', 6.3, 0, -6.3); B(g, 1, 1.4, .02, '#9fd6f5', 6.3, .4, -5.89, 0, { cs: false });
    const tables = [[0, -2.9], [4.3, -2.9], [0, 2], [4.3, 2]].slice(0, [2, 3, 4][L - 1]);
    for (const [tx, tz] of tables) {
      B(g, 3.2, .06, 1.1, '#fff8ee', tx, .72, tz); for (const sx of [-1.4, 1.4]) B(g, .08, .72, .9, '#888', tx + sx, 0, tz);
      for (let i = -1; i <= 1; i++) {
        B(g, .4, .45, .35, '#e94f4f', tx + i * 1, 0, tz - .8); add(tx + i * 1, tz - .8, 0, 'eat', { kind: 'leisure', back: .6 });
        B(g, .4, .45, .35, '#e94f4f', tx + i * 1, 0, tz + .8); add(tx + i * 1, tz + .8, Math.PI, 'eat', { kind: 'leisure', back: .6 });
        B(g, .3, .04, .22, '#fff', tx + i * 1, .78, tz - .3, 0, { cs: false }); B(g, .3, .04, .22, '#fff', tx + i * 1, .78, tz + .3, 0, { cs: false });
      }
    }
    plant(g, -4.2, 6.2, 1.1); if (L >= 3) { bigPlant(g, 6.2, 6.2); }
  },
  arcade(g, r, L, add) {
    const n = [3, 5, 6][L - 1];
    for (let i = 0; i < n; i++) {
      const x = -2.4 + i * 1.5, c = pick(['#e63946', '#4361ee', '#f72585', '#06d6a0', '#ffd166']);
      if (!kit(g, i % 3 === 2 ? 'arcade/pinball' : 'arcade/arcade-machine', x, 0, -6.2, 0, 1)) { B(g, 1, 1.9, .8, c, x, 0, -6.3); B(g, 1.05, .3, .85, '#111', x, 1.9, -6.3); B(g, .9, .1, .4, '#222', x, 1, -5.85);
      const s = screenPlane(g, .75, .5, x, 1.4, -5.89, 0, '#4cc9f0'); r.anim.push(t => s.material.color.setHSL((t * .4 + i * .2) % 1, .8, .55)); }
      add(x, -5.2, Math.PI, 'arcade', { kind: 'leisure', back: -.8 });
    }
    if (L >= 2) for (let i = 0; i < 2; i++) {
      const x = -.5 + i * 2.6; if (kit(g, 'arcade/dance-machine', x, 0, -.4, 0, 1.6)) { add(x, .2, Math.PI, 'dance', { kind: 'leisure', y: .1, back: -1.3 }); continue; } B(g, 1.6, .1, 1.6, '#222', x, 0, 0);
      for (let k = 0; k < 4; k++) { const tile = screenPlane(g, .55, .55, x + (k % 2 - .5) * .7, .11, (Math.floor(k / 2) - .5) * .7, 0, '#f0f'); tile.rotation.x = -Math.PI / 2; r.anim.push(t => tile.material.color.setHSL((t * 1.5 + k * .25) % 1, 1, .5)); }
      B(g, 1.6, 2, .3, '#333', x, 0, -1.1); const s = screenPlane(g, 1.3, .8, x, 1.4, -.94, 0, '#a0f'); r.anim.push(t => s.material.color.setHSL((t * .2) % 1, .7, .5));
      add(x, 0, Math.PI, 'dance', { kind: 'leisure', y: .1, back: -1.3 });
    }
    for (let i = 0; i < (L >= 3 ? 3 : 1); i++) { const x = 3 + i * 1.3; if (kit(g, ['arcade/claw-machine', 'arcade/prize-wheel', 'arcade/ticket-machine'][i], x, 0, 5.8, Math.PI, 1)) continue; B(g, 1, 1.8, 1, '#ff8fab', x, 0, 5.8); B(g, .9, .9, .9, '#bde0fe', x, .7, 5.8, 0, { m: { transparent: true, opacity: .5 } }); }
    const neon = new THREE.Mesh(BOXGEO(), dynM('#f0f')); neon.scale.set(12, .08, .08); neon.position.set(1, 2.2, -6.7); neon.userData.dyn = true; g.add(neon); r.anim.push(t => neon.material.color.setHSL((t * .1) % 1, 1, .6));
  },
  power(g, r, L, add) {
    rug(g, 1, -1.5, 11, 9, '#3a3f47');
    for (let i = 0; i < 12; i++) B(g, .5, .02, .12, i % 2 ? '#111' : '#ffd000', -4.5 + i * 1, .03, 3.4, .6, { cs: false });
    const gens = [-2.2, 1.4, 5.0].slice(0, L);
    for (const x of gens) {
      B(g, 2.8, 1.6, 2, '#f2b134', x, 0, -4.8); B(g, 2.9, .2, 2.1, '#333', x, 1.6, -4.8); B(g, .8, .4, .02, '#222', x - .6, .8, -3.79);
      const fan = new THREE.Group(); fan.position.set(x + .6, 1.82, -4.8); fan.userData.dyn = true; g.add(fan);
      CY(fan, .45, .05, '#555', 0, 0, 0); for (let k = 0; k < 4; k++) { const b = B(fan, .8, .02, .12, '#aaa', 0, .06, 0, k * Math.PI / 4); }
      r.anim.push((t, pw) => fan.rotation.y += pw.ok ? .3 : .02);
      CY(g, .15, 1.2, '#666', x - 1, 1.6, -5.4, { seg: 8 });
    }
    for (let i = 0; i < 2 + L; i++) {
      const x = -3.6 + i * 1.6; B(g, 1.1, 1.9, .7, '#3a4f6b', x, 0, 1.4);
      const bar = screenPlane(g, .7, .12, x, 1.4, 1.76, 0, '#39ff6a'); r.anim.push((t, pw) => bar.material.color.set(pw.ok ? (Math.sin(t * 2 + i) > 0 ? '#39ff6a' : '#1d9e41') : '#ff3030'));
    }
    B(g, 1.8, 2, .5, '#d9dde3', 5.6, 0, 1.4);
    for (let k = 0; k < 6; k++) { const l = screenPlane(g, .12, .12, 5.0 + (k % 3) * .4, 1.2 + Math.floor(k / 3) * .4, 1.66, 0, '#0f0'); r.anim.push((t, pw) => l.material.color.set(Math.sin(t * 5 + k * 2) > 0 ? (pw.ok ? '#3f3' : '#f33') : '#222')); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: textTex('⚡', { w: 128, h: 128, font: 'bold 100px Segoe UI', bg: '#ffd000', color: '#111', radius: 20 }) }));
    sign.position.set(-4.5, 1.6, -6.85); g.add(sign);
  },
  playstation(g, r, L, add) {   // TVs on the back wall, sofas + beanbags facing them, game shelves on the side wall
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, bz = -D2 + .6, n = Math.max(1, Math.min(L === 1 ? 1 : 3, Math.floor((2 * W2 - 1) / 4)));
    for (let k = 0; k < n; k++) {
      const sx = (k - (n - 1) / 2) * (2 * W2 - 1) / n, c = ['#e07a5f', '#3d405b', '#81b29a'][k % 3];
      B(g, 2.2, .5, .45, '#2b2b2b', sx, 0, bz); B(g, .35, .07, .25, '#f8f9fa', sx + .6, .5, bz); B(g, .35, .07, .25, '#111', sx - .6, .5, bz);
      B(g, 2.5, 1.45, .08, '#111', sx, .75, bz - .15); const s = screenPlane(g, 2.3, 1.25, sx, 1.47, bz - .1, 0, '#36f'); r.anim.push(t => s.material.color.setHSL((t * .07 + k * .3) % 1, .7, .5 + Math.sin(t * 9) * .05));
      rug(g, sx, bz + 2.6, 3.4, 3.2, ['#5a6ea8', '#a85a6e', '#5aa88e'][k % 3]);
      for (const v of sofa(g, sx, bz + 3.4, Math.PI, c, 3)) add(v.x, v.z, Math.PI, 'console', { kind: 'leisure', low: true, back: -.9 });
      if (L >= 2) for (const dx of [-.9, .9]) { const b = SP(g, .5, pick(['#ffbe0b', '#3a86ff', '#ff006e', '#8338ec']), sx + dx, .28, bz + 1.7); b.scale.set(.65, .38, .65); add(sx + dx, bz + 1.7, Math.PI, 'console', { kind: 'leisure', low: true, back: -.9 }); }
    }
    for (let z = bz + 1.5; z < D2 - 1.2; z += 1.9) shelf(g, -W2 + .35, z, Math.PI / 2, 1.7, 1.3, '#3d405b');
    plant(g, W2 - .6, D2 - .6, 1); plant(g, W2 - .6, bz + .3, 1);
  },

  gym(g, r, L, add) {
    B(g, 12, 2, .05, '#bcd7ef', 1, .3, -6.95, 0, { cs: false });
    const n = [2, 3, 4][L - 1];
    for (let i = 0; i < n; i++) {
      const x = -2.2 + i * 1.5; B(g, .85, .18, 2, '#333', x, 0, -5.2); B(g, .85, 1.15, .1, '#555', x, 0, -6.15); B(g, .85, .18, .35, '#e63946', x, 1.15, -6.05);
      add(x, -5.1, Math.PI, 'run', { kind: 'leisure', y: .18, back: -1.5 });
    }
    if (L >= 2) for (let i = 0; i < 3; i++) { const x = -2 + i * 1.6; B(g, .3, .9, 1.1, '#444', x, 0, -1.2); CY(g, .2, .05, '#e63946', x, .9, -1.4); add(x, -.9, Math.PI, 'bike', { kind: 'leisure', y: .35, back: -1 }); }
    for (let i = 0; i < (L >= 3 ? 2 : 1); i++) { const x = 3 + i * 2.2; B(g, .5, .45, 1.4, '#222', x, 0, 2.6); B(g, 1.6, .05, .05, '#aaa', x, 1.5, 2.1); B(g, .1, 1.5, .1, '#555', x - .7, 0, 2.1); B(g, .1, 1.5, .1, '#555', x + .7, 0, 2.1); add(x, 3.6, Math.PI, 'lift', { kind: 'leisure', back: -.8 }); }
    B(g, 2.4, .8, .5, '#555', -2, 0, 6.3); for (let k = 0; k < 6; k++) CY(g, .1, .25, '#222', -3 + k * .4, .8, 6.3, { seg: 8 });
    rug(g, 1, 4, 5, 3, '#2f6690');
  },
  yoga(g, r, L, add) {
    const cells = []; for (const z of [-4.6, -1.4, 1.8]) for (const x of [-2.2, .8, 3.8]) cells.push([x, z]);
    for (const [x, z] of cells.slice(0, [4, 6, 9][L - 1])) { B(g, .8, .02, 1.9, pick(['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc']), x, .01, z, 0, { cs: false }); add(x, z + .6, Math.PI, 'yoga', { kind: 'leisure', back: -1.2 }); }
    for (const [x, z] of [[-4.2, -6.2], [6.2, -6.2], [6.2, 6.2]]) bigPlant(g, x, z);
    B(g, .5, .9, .5, '#333', -4, 0, 6); for (let k = 0; k < 4; k++) CY(g, .05, 2, '#9bbf5a', 6.6 - k * .25, 0, 2 + k * .4, { seg: 6 });
  },
  // the owner's penthouse: staff pods in the middle, lounge + bar by the door, glass-walled CEO suite with a logo wall on the right
  hq(g, r, L, add) {
    // three zones left→right: lounge (TV + bar) | staff pods | CEO suite behind glass. An aquarium divides lounge and pods.
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, GOLD = '#d4a24c', NAVY = '#1f2a44', WOOD = '#3b2418', gold = { m: { metalness: .8, roughness: .3 } };
    const T1 = -W2 / 3, T2 = W2 / 3;
    const dlx = (() => { const dx = (r.innerX ?? r.cx) - r.cx, dz = (r.innerZ ?? r.cz) - r.cz, c = Math.cos(r.rot), sn = Math.sin(r.rot); return (dx * c - dz * sn) / K; })();
    // red carpet from the door to the middle of the room
    B(g, 1.8, .02, D2 - 1, '#7a1f2b', dlx, .01, D2 / 2 + .5, 0, { cs: false }); for (const sx of [-.95, .95]) B(g, .1, .03, D2 - 1, GOLD, dlx + sx, .01, D2 / 2 + .5, 0, { cs: false });
    B(g, 2 * W2 - .4, .08, .06, GOLD, 0, 2.35, -D2 + .1, 0, { cs: false, ...gold });
    // ---------- lounge ----------
    const LC = (-W2 + T1) / 2;
    rug(g, -W2 + 3.6, 0, 6, 6.4, '#5b2333'); B(g, 5.6, .03, 6, '#7a1f2b', -W2 + 3.6, .01, 0, 0, { cs: false });
    B(g, .55, .5, 4, WOOD, -W2 + .45, 0, 0); B(g, .14, 1.7, 3.6, '#111', -W2 + .3, .75, 0);   // media console + big TV
    const tv = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.55), new THREE.MeshBasicMaterial({ map: textTex('🎬 Chill TV', { color: '#fff', bg: '#1d3557', w: 512, h: 240, font: 'bold 64px Segoe UI' }) }));
    tv.rotation.y = Math.PI / 2; tv.position.set(-W2 + .38, 1.6, 0); tv.userData.dyn = true; g.add(tv);
    r.anim.push(t => tv.material.color.setHSL((t * .03) % 1, .35, .85));
    for (const sz of [-2, 2]) { B(g, .3, .9, .3, '#222', -W2 + .45, .5, sz * 1.15); }   // speakers
    lounge(g, add, -W2 + 5.8, 0, -Math.PI / 2, 'lounge', '#7a1f2b', 3);
    lounge(g, add, -W2 + 3.4, -2.8, 0, 'lounge', '#34497a', 2); lounge(g, add, -W2 + 3.4, 2.8, Math.PI, 'lounge', '#34497a', 2);
    CY(g, .75, .4, WOOD, -W2 + 3.4, 0, 0, { seg: 24 }); CY(g, .78, .04, GOLD, -W2 + 3.4, .4, 0, { seg: 24, ...gold }); SP(g, .15, '#e9c46a', -W2 + 3.4, .55, 0, { seg: 10 });
    // bar on the back wall
    const BL = Math.min(6, T1 + W2 - 2);
    B(g, BL, 1.1, .65, WOOD, LC, 0, -D2 + .55); B(g, BL + .1, .05, .7, '#f3efe6', LC, 1.1, -D2 + .55, 0, { cs: false }); B(g, BL, .06, .04, GOLD, LC, .8, -D2 + .89, 0, { cs: false, ...gold });
    B(g, BL, 1.2, .3, WOOD, LC, 1.4, -D2 + .2); for (let i = 0; i < 9; i++) CY(g, .05, .3, pick(['#7a1f2b', '#2a9d8f', '#d4a24c', '#e9ecef', '#5b8e7d']), LC - BL / 2 + .4 + i * (BL - .8) / 8, 1.55, -D2 + .22, { seg: 8, cs: false });
    for (let i = 0; i < 4; i++) { const x = LC - BL / 2 + .8 + i * (BL - 1.6) / 3; stool(g, x, -D2 + 1.5, '#7a1f2b', .7); add(x, -D2 + 1.5, Math.PI, 'brew', { kind: 'leisure', back: -.7, stand: true }); }
    bigPlant(g, -W2 + .8, -D2 + .8); bigPlant(g, -W2 + .8, D2 - .8); plant(g, T1 - .8, D2 - .8, 1.2);
    lampLight(g, -W2 + 6.6, -2.4, 1.7); lampLight(g, -W2 + 6.6, 2.4, 1.7);
    // ---------- aquarium divider ----------
    { const AL = Math.min(6, 2 * D2 - 8); B(g, .9, .5, AL + .2, WOOD, T1, 0, 0); B(g, .95, .06, AL + .25, GOLD, T1, 1.92, 0, 0, gold);
      const tank = new THREE.Mesh(BOXGEO(), new THREE.MeshBasicMaterial({ color: '#2b8fd6', transparent: true, opacity: .7, depthWrite: false })); tank.scale.set(.8, 1.4, AL); tank.position.set(T1, .5, 0); tank.userData.dyn = true; g.add(tank);
      B(g, .7, .1, AL - .2, '#e9d8a6', T1, .52, 0, 0, { cs: false }); for (let k = 0; k < 5; k++) { const pz = -AL / 2 + .6 + k * (AL - 1.2) / 4; CY(g, .05, .5 + (k % 2) * .3, '#2d6a4f', T1 + (k % 2 ? .15 : -.15), .6, pz, { seg: 6, cs: false }); }
      const fish = new THREE.Group(); fish.position.set(T1, 1.2, 0); fish.userData.dyn = true; g.add(fish);
      for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(geo('sp6', () => new THREE.SphereGeometry(1, 6, 4)), new THREE.MeshBasicMaterial({ color: pick(['#ff9f1c', '#ffd166', '#ef476f', '#06d6a0', '#118ab2']) })); f.scale.set(.06, .09, .16); f.userData.k = i; fish.add(f); }
      r.anim.push(t => fish.children.forEach(f => { const k = f.userData.k, ph = t * .35 + k * .7; f.position.set(Math.sin(t * .8 + k) * .22, Math.sin(t * .9 + k) * .35, Math.sin(ph) * (AL / 2 - .4)); f.rotation.y = Math.cos(ph) > 0 ? 0 : Math.PI; }));
      r.anim.push(t => tank.material.color.setHSL(.57 + Math.sin(t * .3) * .02, .65, .48)); }
    // ---------- staff pods ----------
    for (const px of [T1 / 2 + .4, T2 / 2 - .4]) for (const pz of [-D2 + 3.6, -.4]) {
      rug(g, px, pz, 4.6, 3.9, '#2c3e66'); B(g, 3.4, .45, .06, WOOD, px, .74, pz, 0); B(g, 3.4, .04, .1, GOLD, px, 1.19, pz, 0, { cs: false, ...gold });
      for (const sx of [-.86, .86]) { deskUnit(g, r, px + sx, pz, 1, 3, '#8fb8d8', add); deskUnit(g, r, px + sx, pz, -1, 3, '#8fb8d8', add); }
    }
    for (const x of [T1 + 1.2, T2 - 1.2]) bigPlant(g, x, D2 - .9);
    // ---------- CEO suite ----------
    const CX = (T2 + W2) / 2, SW = W2 - T2;
    const glass = new THREE.MeshStandardMaterial({ color: '#a8dcf5', roughness: .05, metalness: .1, transparent: true, opacity: .28 });
    { const z0 = -D2 + .2, z1 = D2 - 3.2, gw = new THREE.Mesh(BOXGEO(), glass); gw.scale.set(.06, 2.4, z1 - z0); gw.position.set(T2, 0, (z0 + z1) / 2); gw.userData.dyn = true; gw.userData.wall = true; g.add(gw);
      B(g, .1, .06, z1 - z0, GOLD, T2, 2.4, (z0 + z1) / 2, 0, gold); B(g, .12, .08, z1 - z0, GOLD, T2, 0, (z0 + z1) / 2, 0, gold); CY(g, .12, 2.5, GOLD, T2, 0, z1, { seg: 10, ...gold }); }
    B(g, SW - .6, .02, 2 * D2 - .8, GOLD, CX, .008, 0, 0, { cs: false }); B(g, SW - 1, .025, 2 * D2 - 1.2, '#34497a', CX, .01, 0, 0, { cs: false });
    B(g, Math.min(7, SW - 2), 2.2, .12, NAVY, CX, .15, -D2 + .14);
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6, SW - 2.6), 1.2), new THREE.MeshBasicMaterial({ map: textTex('🏛️ Chill Corp', { color: '#ffd77a', w: 1024, h: 220, font: 'bold 150px Segoe UI' }), transparent: true }));
    logo.position.set(CX, 1.4, -D2 + .22); logo.userData.dyn = true; g.add(logo);
    const glow = new THREE.Mesh(BOXGEO(), new THREE.MeshBasicMaterial({ color: '#ffd77a' })); glow.scale.set(Math.min(6.4, SW - 2.4), .05, .05); glow.position.set(CX, .55, -D2 + .25); glow.userData.dyn = true; g.add(glow);
    r.anim.push(t => glow.material.color.setHSL(.11, .9, .55 + Math.sin(t * 1.5) * .12));
    for (const sx of [-1, 1]) shelf(g, CX + sx * (Math.min(7, SW - 2) / 2 + .9), -D2 + .45, 0, 1.4, 2.1, WOOD);
    const DZ = -D2 + 3.4;   // CEO desk faces the room
    B(g, 3.2, .08, 1.3, WOOD, CX, .74, DZ); B(g, 3.1, .74, .12, '#2a180f', CX, 0, DZ + .55); for (const sx of [-1.5, 1.5]) B(g, .12, .74, 1.2, '#2a180f', CX + sx, 0, DZ);
    B(g, 3.25, .03, 1.35, GOLD, CX, .82, DZ, 0, { cs: false, ...gold });
    const scr = [];
    for (const mx of [-.62, 0, .62]) { B(g, .58, .38, .04, '#111', CX + mx, .95, DZ - .35, mx * -.5); scr.push(screenPlane(g, .52, .32, CX + mx, 1.13, DZ - .32, mx * -.5, '#1b2740')); }
    CY(g, .1, .25, GOLD, CX + 1.25, .82, DZ + .3, { seg: 12, ...gold }); SP(g, .12, GOLD, CX + 1.25, 1.17, DZ + .3, { seg: 12, ...gold });
    chair(g, CX, DZ - 1.05, 0, WOOD); add(CX, DZ - 1.05, 0, 'desk', { kind: 'desk', back: .85, screens: scr });
    for (const sx of [-1, 1]) chair(g, CX + sx * .8, DZ + 1.1, Math.PI, '#7a1f2b');   // guest chairs
    const MZ = D2 - 3.4, ML = Math.min(4.6, SW - 3);
    B(g, ML, .06, 1.5, '#cfe8f5', CX, .74, MZ, 0, { m: { transparent: true, opacity: .6, roughness: .05 } }); for (const sx of [-1, 1]) B(g, .1, .74, 1.2, GOLD, CX + sx * (ML / 2 - .3), 0, MZ, 0, gold);
    const nS = Math.max(2, Math.floor(ML / 1.1));
    for (let i = 0; i < nS; i++) { const x = CX - ML / 2 + .55 + i * (ML - 1.1) / Math.max(1, nS - 1);
      chair(g, x, MZ - 1.15, 0, '#7a1f2b'); add(x, MZ - 1.15, 0, 'meeting', { kind: 'meet', back: .8 });
      chair(g, x, MZ + 1.15, Math.PI, '#7a1f2b'); add(x, MZ + 1.15, Math.PI, 'meeting', { kind: 'meet', back: .8 }); }
    bigPlant(g, W2 - .8, -D2 + .8); bigPlant(g, W2 - .8, D2 - .8); lampLight(g, W2 - .9, 0, 1.7); lampLight(g, T2 + .9, -D2 + 1.2, 1.7);
    art(g, W2 - .06, -2, -Math.PI / 2, 1.6, 1.1);
  },
  meeting(g, r, L, add) {
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, th = r.sty?.theme || 'blue', ST = r.sty || {};
    const T = { blue: { top: '#e9eef5', leg: '#2b2d42', chair: '#1d3557', scr: '#2a6fe0', txt: '📈 KPI Q4 ↗' }, wood: { top: '#8b5e3c', leg: '#5b3a29', chair: '#bc4749', scr: '#e76f51', txt: '💡 Brainstorm' },
      green: { top: '#5b4636', leg: '#2d3a2e', chair: '#344e41', scr: '#2a9d8f', txt: '🌱 Kế hoạch 2027' }, gold: { top: '#2a180f', leg: '#d4a24c', chair: '#7a1f2b', scr: '#1f2a44', txt: '👑 Hội đồng quản trị' } }[th];
    const cz = .6, len = Math.max(2.4, Math.min(2 * W2 - 4.5, 3.2 + L * 1.6)), per = Math.max(2, Math.floor(len / 1.05));
    if (th === 'wood') { CY(g, len / 2 + .3, .06, T.top, 0, .72, cz, { seg: 24 }); g.children[g.children.length - 1].scale.z = .55; } else B(g, len, .08, 1.7, T.top, 0, .72, cz);
    B(g, len - .7, .72, .7, T.leg, 0, 0, cz);
    if (th === 'gold') B(g, len + .04, .02, 1.74, '#d4a24c', 0, .8, cz, 0, { cs: false, m: { metalness: .8, roughness: .3 } });
    for (let i = 0; i < per; i++) {
      const x = -len / 2 + .55 + i * ((len - 1.1) / Math.max(1, per - 1));
      chair(g, x, cz - 1.05, 0, T.chair); add(x, cz - 1.05, 0, 'meeting', { kind: 'meet', back: .8 });
      chair(g, x, cz + 1.05, Math.PI, T.chair); add(x, cz + 1.05, Math.PI, 'meeting', { kind: 'meet', back: .8 });
      B(g, .35, .02, .25, '#ddd', x, .77, cz - .45, 0, { cs: false }); B(g, .35, .02, .25, '#ddd', x, .77, cz + .45, 0, { cs: false });
    }
    // head of the table + screen on the back wall
    chair(g, len / 2 + .7, cz, -Math.PI / 2, T.chair); add(len / 2 + .7, cz, -Math.PI / 2, 'meeting', { kind: 'meet', back: .8 });
    const sw = Math.min(2.6, 2 * W2 - 3);   // free-standing TV in front of the back wall, below the windows
    B(g, sw + .6, .5, .5, T.leg, 0, 0, -D2 + .7); B(g, sw + .15, 1.25, .08, '#111', 0, .5, -D2 + .75);
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(sw, 1.7), new THREE.MeshBasicMaterial({ map: textTex(T.txt, { color: '#fff', bg: T.scr, w: 512, h: 256, font: 'bold 60px Segoe UI', radius: 10 }) }));
    sc.position.set(0, 1.125, -D2 + .8); sc.scale.set(1, .65, 1); g.add(sc);
    // per-theme decor along the side walls
    const SX = W2 - .7;
    if (th === 'blue') { B(g, 1.8, 1.1, .06, '#fff', -SX + .2, .9, -D2 + .12); bigPlant(g, SX, -D2 + .8); plant(g, -SX, D2 - .8, 1.1); for (let z = -D2 + 1.5; z < D2 - 1.5; z += 1.6) art(g, SX + .55, z, -Math.PI / 2, 1, .8); }
    if (th === 'wood') { shelf(g, -SX + .2, -D2 + .45, 0, 1.6, 1.9, '#8b5e3c'); shelf(g, SX - .2, -D2 + .45, 0, 1.6, 1.9, '#8b5e3c'); lampLight(g, SX, D2 - .9, 1.5); plant(g, -SX, D2 - .8, 1.2); CY(g, .25, .9, '#f4ece0', SX - .2, 0, cz, { seg: 12 }); SP(g, .18, '#e76f51', SX - .2, 1.05, cz, { seg: 10 }); }
    if (th === 'green') { for (let x = -SX; x <= SX; x += Math.max(1.2, (2 * SX) / 6)) plant(g, x, -D2 + .55, .9); bigPlant(g, SX, D2 - .9); bigPlant(g, -SX, D2 - .9); B(g, .06, 1.6, Math.min(4, 2 * D2 - 2), '#3a5a40', -W2 + .12, .4, 0, 0, { cs: false }); }
    if (th === 'gold') { for (const x of [-SX + .3, SX - .3]) { CY(g, .22, 2.3, '#f3efe6', x, 0, -D2 + .5, { seg: 14 }); CY(g, .3, .12, '#d4a24c', x, 2.2, -D2 + .5, { seg: 14 }); } shelf(g, -SX + .2, D2 - .5, Math.PI, 1.4, 1.8, '#3b2418'); bigPlant(g, SX, D2 - .9); B(g, 2 * W2 - 1, .02, 2 * D2 - 1.4, '#34497a', 0, .006, 0, 0, { cs: false }); }
  },
  karaoke(g, r, L, add) {   // KTV box: big TV on the back wall, U-shaped sofa around a low table, column speakers, neon
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, bz = -D2 + .4, tw = Math.min(2 * W2 - 4, 4.2), th = tw * .56;
    // TV wall: dark panel, screen, LED strip, speaker columns
    B(g, tw + 2.4, 2.6, .1, '#1b1026', 0, 0, bz - .05);
    B(g, tw + .2, th + .2, .1, '#0d0d0d', 0, 1.25 - th / 2 + .1, bz + .05);
    const s = screenPlane(g, tw, th, 0, 1.35, bz + .11, 0, '#f0f'); r.anim.push(t => s.material.color.setHSL((t * .12) % 1, .75, .5 + Math.sin(t * 3) * .08));
    const led = new THREE.Mesh(BOXGEO(), dynM('#f0f')); led.scale.set(tw + .5, .05, .05); led.position.set(0, 1.35 + th / 2 + .25, bz + .1); led.userData.dyn = true; g.add(led); r.anim.push(t => led.material.color.setHSL((t * .3) % 1, 1, .6));
    for (const x of [-tw / 2 - .75, tw / 2 + .75]) { B(g, .55, 1.9, .5, '#151515', x, 0, bz + .3); for (let k = 0; k < 3; k++) CY(g, .18, .04, '#3a3a3a', x, .45 + k * .55, bz + .56, { seg: 12 }).rotation.x = Math.PI / 2; }
    B(g, 1.6, .5, .45, '#2b2d42', 0, 0, bz + .3); B(g, .5, .08, .3, '#888', -.4, .5, bz + .3);
    // U-shaped sofa facing the TV + low table with mics
    const cz = bz + 3.3, w = Math.min(tw + .6, 2 * W2 - 2.5), col = pick(['#7b2cbf', '#c9184a', '#1d3557']);
    rug(g, 0, cz, w + 1.6, 3.4, '#3c096c');
    B(g, w - .6, .42, 1.1, '#111', 0, 0, cz); B(g, w - .5, .04, 1.2, '#f2f2f2', 0, .42, cz, 0, { m: { transparent: true, opacity: .5 } });
    CY(g, .04, .22, '#222', -.3, .44, cz, { seg: 8 }); CY(g, .04, .22, '#222', .3, .44, cz, { seg: 8 }); B(g, .3, .25, .3, '#ffd166', .8, .44, cz + .2);
    const seats = Math.min(6, Math.max(3, Math.round(w / .8)));
    for (const v of sofa(g, 0, cz + 1.3, Math.PI, col, seats)) add(v.x, v.z, Math.PI, 'cheer', { kind: 'leisure', low: true, back: -.9 });
    for (const sx of [-1, 1]) for (const v of sofa(g, sx * (w / 2 + .5), cz - .1, sx < 0 ? Math.PI / 2 : -Math.PI / 2, col, 2)) add(v.x, v.z, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 'cheer', { kind: 'leisure', low: true, back: -.9 });
    // singer spot between table and TV
    add(0, bz + 1.4, Math.PI, 'sing', { kind: 'leisure', back: -1.1 }); if (L >= 2) add(1.1, bz + 1.6, Math.PI, 'sing', { kind: 'leisure', back: -1.1 });
    // neon strips on the side walls, disco ball, corner speakers, plants
    for (const x of [-W2 + .15, W2 - .15]) { const n = new THREE.Mesh(BOXGEO(), dynM('#0ff')); n.scale.set(.04, .06, 2 * D2 - 2); n.position.set(x, 2.2, 0); n.userData.dyn = true; g.add(n); r.anim.push(t => n.material.color.setHSL((t * .2 + (x > 0 ? .5 : 0)) % 1, 1, .6)); }
    const ball = new THREE.Group(); ball.position.set(0, 2.6, cz); ball.userData.dyn = true; g.add(ball);
    SP(ball, .3, '#ddd', 0, 0, 0, { seg: 8, m: { metalness: .9, roughness: .2 } }); CY(ball, .01, .5, '#888', 0, .25, 0, { seg: 4 }); r.anim.push(t => ball.rotation.y = t * 2);
    for (const x of [-W2 + .7, W2 - .7]) { B(g, .45, 1.6, .45, '#151515', x, 0, D2 - .8); CY(g, .14, .04, '#3a3a3a', x, 1.1, D2 - 1.04, { seg: 10 }).rotation.x = Math.PI / 2; }
    if (L >= 3) { B(g, 1.8, 1, .55, '#3b1f4a', W2 - 1.4, 0, bz + 1.2); for (let k = 0; k < 4; k++) CY(g, .05, .28, pick(['#e63946', '#2a9d8f', '#ffd166']), W2 - 2 + k * .35, 1, bz + 1.2, { seg: 8 }); }
    plant(g, -W2 + .6, bz + .5, 1);
  },


  cinema(g, r, L, add) {   // big screen on the back wall, rows of seats facing it, projector, popcorn corner
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, sw = Math.min(2 * W2 - 3, 9), sh = Math.min(sw * .42, 2.1), bz = -D2 + .4;
    B(g, sw + .3, sh + .3, .12, '#111', 0, .45, bz); const s = screenPlane(g, sw, sh, 0, .6 + sh / 2, bz + .08, 0, '#fff');
    r.anim.push((t, pw) => s.material.color.setHSL(.58 + Math.sin(t * .7) * .08, .5, pw.ok ? .55 + Math.sin(t * 6.3) * .1 * Math.sin(t * 1.1) : .03));
    for (const x of [-sw / 2 - .6, sw / 2 + .6]) { B(g, .55, 2.3, .5, '#1a1a1a', x, 0, bz + .3); for (let k = 0; k < 3; k++) CY(g, .17, .04, '#444', x, .5 + k * .65, bz + .56, { seg: 12 }).rotation.x = Math.PI / 2; }
    rug(g, 0, 0, 2 * W2 - .4, 2 * D2 - .4, '#3d0f14');
    const rows = Math.min([2, 3, 4][L - 1], Math.floor((2 * D2 - 4.5) / 1.6)), per = Math.max(3, Math.floor((2 * W2 - 2) / .9));
    for (let k = 0; k < rows; k++) { const z = bz + 3.4 + k * 1.6, y = k * .22; if (y) B(g, 2 * W2 - .4, y, 1.6, '#2a0a0e', 0, 0, z);
      for (let i = 0; i < per; i++) { const x = (i - (per - 1) / 2) * .9; B(g, .72, .42, .62, '#b5172b', x, y, z); B(g, .72, .62, .14, '#8d0f20', x, y + .3, z + .3); B(g, .08, .62, .62, '#5a0a14', x + .4, y, z); add(x, z, Math.PI, 'movie', { kind: 'leisure', y, back: -.9 }); } }
    B(g, .5, .4, .6, '#333', 0, 2.1, D2 - .6); SP(g, .12, '#fff8e7', 0, 2.3, D2 - .95, { seg: 8, m: { emissive: '#fff', emissiveIntensity: 1 } });
    B(g, 1.2, 1.1, .7, '#d00000', W2 - 1, 0, D2 - .9); B(g, 1, .7, .6, '#fff3b0', W2 - 1, 1.1, D2 - .9, 0, { m: { transparent: true, opacity: .6 } });
  },

  server(g, r, L, add) {
    const rows = [-5.6, -2.6, .4].slice(0, L);
    for (const rz of rows) for (let i = 0; i < 7; i++) {
      const x = -2.6 + i * 1.25; B(g, 1.05, 2.2, .9, '#22262d', x, 0, rz); B(g, 1.1, .05, .95, '#3a3f47', x, 2.2, rz);
      for (let k = 0; k < 6; k++) { const l = screenPlane(g, .07, .05, x - .3 + (k % 3) * .3, .4 + Math.floor(k / 3) * .9 + (i % 2) * .3, rz + .46, 0, '#3f3'); const ph = Math.random() * 10; r.anim.push((t, pw) => l.material.color.set(!pw.ok ? '#111' : Math.sin(t * (3 + pw.cpu / 6) + ph * 7) > .2 ? (pw.cpu > 60 ? '#ff4040' : '#39ff6a') : '#0b3d1a')); }
    }
    B(g, 1.3, 1.1, 1, '#9aa5b1', 6, 0, 5.6); B(g, 1.3, 1.1, 1, '#9aa5b1', 6, 0, 4.2);
  },
  nap(g, r, L, add) {
    const beds = []; for (const bz of [-4.6, 1.4]) for (let i = 0; i < 5; i++) beds.push([-2.2 + i * 1.75, bz]);
    for (const [x, bz] of beds.slice(0, [3, 6, 10][L - 1])) {
      B(g, 1.25, .4, 2.3, '#e6e1d8', x, 0, bz); B(g, 1.2, .14, 1.55, pick(['#7aa6e8', '#e89ab4', '#9ad4a8', '#f2c46d', '#b8a9e0']), x, .4, bz + .3);
      B(g, .85, .14, .4, '#fff', x, .4, bz - .8); B(g, 1.25, .9, .08, '#c7b39b', x, 0, bz - 1.15);
      add(x, bz + .9, 0, 'sleep', { kind: 'bed', y: .52, back: -1 });
      if (L >= 2) { B(g, .06, 1.6, 2.3, '#e9e4f5', x + .85, 0, bz); }
    }
    lampLight(g, -4, 6, 1.4); plant(g, 6.2, 6.2, 1.1);
  },
  sauna(g, r, L, add) {   // cedar sauna: tiered benches on the back wall, heater with stones, cold plunge, showers, towel rack
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, BW = 2 * W2 - .6, CED = '#c58b52', DARK = '#8a5a32';
    for (let x = -W2 + .3; x < W2 - .2; x += .5) B(g, .46, 2.4, .08, x % 1 > 0 ? CED : '#b97a45', x + .23, 0, -D2 + .06, 0, { cs: false });   // slatted back wall
    for (const [z, y, d] of [[-D2 + .6, .9, .9], [-D2 + 1.5, .45, .9]]) { B(g, BW, y, d, DARK, 0, 0, z); B(g, BW, .06, d + .04, CED, 0, y, z); }
    const n = [5, 8, 12][L - 1], per = Math.ceil(n / 2), step = (BW - 1) / Math.max(1, per - 1);
    for (let i = 0; i < n; i++) { const top = i < per, x = -BW / 2 + .5 + (i % per) * step; add(x, top ? -D2 + .6 : -D2 + 1.5, 0, 'sauna', { kind: 'leisure', y: top ? .96 : .51, back: -1.2 }); }
    // heater + stones + bucket
    const HX = W2 - 1.1, HZ = -D2 + 3.2; B(g, .9, .8, .9, '#3a3a3a', HX, 0, HZ); B(g, 1, .08, 1, '#222', HX, .8, HZ);
    for (let k = 0; k < 9; k++) SP(g, .13, pick(['#6b6b6b', '#808080', '#5a5a5a']), HX - .25 + (k % 3) * .25, .93, HZ - .25 + Math.floor(k / 3) * .25, { seg: 6 });
    CY(g, .17, .26, DARK, HX - 1, 0, HZ + .3, { seg: 12 }); B(g, .04, .04, .55, '#6b4226', HX - 1, .3, HZ + .1, .3, { cs: false });
    const steam = new THREE.Group(); steam.userData.dyn = true; g.add(steam);
    const puffs = [...Array(12)].map(() => { const m = new THREE.Mesh(geo('sp8', () => new THREE.SphereGeometry(1, 8, 6)), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .3, depthWrite: false })); steam.add(m); m.userData.p = Math.random(); return m; });
    r.anim.push(t => puffs.forEach((m, i) => { const q = (t * .18 + m.userData.p) % 1; m.position.set(HX + Math.sin(i * 2 + t) * .4 - q * 2.5, 1 + q * 1.6, HZ + Math.cos(i + t) * .4 - q * 1.5); m.scale.setScalar(.2 + q * .7); m.material.opacity = .32 * (1 - q); }));
    // thermometer + hourglass + towels
    B(g, .25, .5, .04, '#f4ece0', -W2 + .9, 1.3, -D2 + .14, 0, { cs: false }); CY(g, .03, .38, '#e63946', -W2 + .9, 1.35, -D2 + .17, { seg: 6, cs: false });
    for (let k = 0; k < 5; k++) B(g, .5, .07, .3, pick(['#ffffff', '#e9c46a', '#a8dadc']), -W2 + .6, .3 + k * .08, D2 - 1.2, 0, { cs: false });
    B(g, .6, .25, .4, DARK, -W2 + .6, 0, D2 - 1.2);
    // cold plunge pool + showers along the front
    if (D2 > 5) { const PX = W2 - 1.6, PZ = D2 - 1.7; B(g, 2.4, .55, 2, '#d9dde3', PX, 0, PZ); B(g, 2.1, .02, 1.7, '#5ec8f2', PX, .52, PZ, 0, { m: { roughness: .1 } }); }
    for (let x = -W2 + 2.2; x < W2 - 3.5; x += 1.3) { B(g, .07, 2, 1, '#b9c4cc', x - .6, 0, D2 - .55); CY(g, .04, .5, '#c0c0c0', x, 1.8, D2 - .2, { seg: 6 }); CY(g, .14, .04, '#c0c0c0', x, 1.9, D2 - .35, { seg: 10 }); B(g, 1.1, .02, .9, '#8fb8d8', x, .01, D2 - .55, 0, { cs: false }); }
    plant(g, -W2 + .7, -D2 + 2.6, .9);
  },
  massage(g, r, L, add) {   // spa: beds in a row along the long side, candles, aroma diffuser, pebble path, little stone fountain
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, long = D2 > W2, LEN = long ? D2 : W2, SIDE = long ? W2 : D2;
    const P = (u, v) => long ? [v, u] : [u, v];   // u runs along the long axis, v across
    const n = Math.max(2, Math.min([2, 3, 5][L - 1] + 1, Math.floor((2 * LEN - 4) / 2.6)));
    const u0 = -LEN + 2.2, step = (2 * LEN - 4.4) / Math.max(1, n - 1), bv = -SIDE + 1.3;
    for (let i = 0; i < n; i++) {
      const u = u0 + i * step, [x, z] = P(u, bv), ry = long ? Math.PI / 2 : 0;
      const bed = new THREE.Group(); bed.position.set(x, 0, z); bed.rotation.y = ry; g.add(bed);
      B(bed, .8, .7, 2, '#f2efe9', 0, 0, 0); B(bed, .78, .1, 1.95, '#e0c9a6', 0, .7, 0); CY(bed, .14, .1, '#fff', 0, .75, -.8, { seg: 10 });
      B(bed, .5, .06, .4, pick(['#cdb4db', '#a8dadc', '#ffd6a5']), 0, .82, .6, 0, { cs: false });
      add(x + (long ? .9 : 0), z + (long ? 0 : .9), ry, 'massage', { kind: 'bed', y: .82, back: -1 });
      if (i < n - 1) { const [px, pz] = P(u + step / 2, bv - .2); plant(g, px, pz, .55); }
      const [sx, sz] = P(u, bv + 1.5); B(g, .4, .45, .4, '#8a5a44', sx, 0, sz); CY(g, .04, .1, '#fff8dc', sx, .45, sz, { seg: 8, cs: false });   // side stool + candle
    }
    // pebble path along the middle
    for (let k = 0; k < Math.floor(2 * LEN / .7) - 2; k++) { const [x, z] = P(-LEN + 1.4 + k * .7, SIDE - 1.6 + Math.sin(k) * .2); CY(g, .22, .02, pick(['#d6ccc2', '#b8b0a6', '#e3d5ca']), x, .005, z, { seg: 8, cs: false }); }
    // candle shelf, aroma diffuser with mist, stone fountain
    { const [x, z] = P(LEN - 1.2, -SIDE + .4); B(g, long ? 1.6 : .4, .9, long ? .4 : 1.6, '#6b4226', x, 0, z); for (let k = 0; k < 5; k++) { const [cx, cz] = P(LEN - 1.2 + (k - 2) * .28, -SIDE + .4); CY(g, .05, .12, '#fff8dc', cx, .9, cz, { seg: 8, cs: false }); } }
    { const [x, z] = P(LEN - 1, SIDE - .8); CY(g, .5, .35, '#9e9e9e', x, 0, z, { seg: 16 }); CY(g, .42, .03, '#5ec8f2', x, .35, z, { seg: 16, cs: false }); SP(g, .18, '#7d7d7d', x, .45, z, { seg: 8 }); SP(g, .12, '#8d8d8d', x, .62, z, { seg: 8 });
      const drop = new THREE.Mesh(geo('sp6', () => new THREE.SphereGeometry(1, 6, 4)), new THREE.MeshBasicMaterial({ color: '#bfe9ff' })); drop.userData.dyn = true; g.add(drop);
      r.anim.push(t => { const q = (t * 1.2) % 1; drop.position.set(x, .7 - q * .35, z); drop.scale.setScalar(.04); }); }
    { const [x, z] = P(-LEN + 1.2, SIDE - .8); CY(g, .14, .25, '#f4ece0', x, 0, z, { seg: 10 }); const mist = new THREE.Group(); mist.userData.dyn = true; g.add(mist);
      const ps = [...Array(5)].map(() => { const m = new THREE.Mesh(geo('sp8', () => new THREE.SphereGeometry(1, 8, 6)), new THREE.MeshBasicMaterial({ color: '#e9d8ff', transparent: true, opacity: .3, depthWrite: false })); m.userData.p = Math.random(); mist.add(m); return m; });
      r.anim.push(t => ps.forEach(m => { const q = (t * .25 + m.userData.p) % 1; m.position.set(x + Math.sin(t + m.userData.p * 6) * .1, .3 + q * 1.1, z); m.scale.setScalar(.06 + q * .2); m.material.opacity = .3 * (1 - q); })); }
    bigPlant(g, ...P(-LEN + .9, -SIDE + .9)); lampLight(g, ...P(0, SIDE - .7));
    for (let k = 0; k < 3; k++) { const [x, z] = P(-LEN + 2 + k * 2, -SIDE + .1); art(g, x, z, long ? Math.PI / 2 : 0, 1, .7); }
  },
  petpark(g, r, L, add) {
    for (const [x, z] of [[-3, -5], [5, -5.6], [5.5, 4.5]]) { CY(g, .12, 1.2, '#7a5236', x, 0, z, { seg: 8 }); SP(g, .9, '#4caf50', x, 1.7, z, { seg: 8 }); }
    B(g, 1.4, 1, 1.2, '#c1121f', -1, 0, -5.8); B(g, 1.6, .15, 1.4, '#780000', -1, 1, -5.8); B(g, .5, .6, .02, '#222', -1, 0, -5.19);
    for (let i = 0; i < (L >= 2 ? 3 : 2); i++) { const x = -2.2 + i * 2.4; B(g, 1.6, .45, .5, '#9c6644', x, 0, 2.6); B(g, 1.6, .5, .1, '#7f5539', x, .45, 2.85); add(x - .4, 2.5, Math.PI, 'bench', { kind: 'leisure', back: -.8 }); add(x + .4, 2.5, Math.PI, 'bench', { kind: 'leisure', back: -.8 }); }
    for (let i = 0; i < 3; i++) add(-1 + i * 2.2, -1.2, Math.PI, 'petplay', { kind: 'leisure', back: -1 });
    SP(g, .15, '#ffd166', 2, .15, -2, { seg: 8 }); CY(g, .5, .1, '#5ec8f2', 3, 0, 5.8);
    if (L >= 3) { for (let k = 0; k < 4; k++) B(g, .2, .6, .2, '#ffb703', -3 + k * 1.2, 0, 5.5); }
  },
  library(g, r, L, add) {   // quiet library: shelves on the walls, long reading tables with lamps, armchair nook, front desk
    const W2 = r.W / 2 / K, D2 = r.D / 2 / K, wood = r.sty?.wood || '#6b4226';
    rug(g, 0, .3, 2 * W2 - 1.2, 2 * D2 - 2.4, r.sty?.fab ? new THREE.Color(r.sty.fab).offsetHSL(0, -.2, .15).getStyle() : '#8a6f5a');
    for (let x = -W2 + 1; x <= W2 - 1; x += 1.7) shelf(g, x, -D2 + .35, 0, 1.6, 2.2, wood);                        // back wall
    for (let z = -D2 + 2; z <= D2 - 2.2; z += 1.7) shelf(g, -W2 + .35, z, Math.PI / 2, 1.6, 2.2, wood);             // left wall
    // freestanding double-sided book stacks on the left half
    for (let z = -D2 + 2.6; z <= D2 - 3.6; z += 2.1) for (let x = -W2 + 2.2; x <= -1.2; x += 1.75) { shelf(g, x, z - .21, Math.PI, 1.6, 1.9, wood); shelf(g, x, z + .21, 0, 1.6, 1.9, wood); }
    // reading tables on the right half: long table, chairs both sides, green banker lamps
    for (let z = -D2 + 2.6; z <= D2 - 4.2; z += 2.6) {
      const x0 = .2, len = Math.min(4.2, W2 - 1.2);
      B(g, len, .06, 1.1, wood, x0 + len / 2, .72, z); for (const dx of [.2, len - .2]) B(g, .1, .72, .9, wood, x0 + dx, 0, z);
      const per = Math.max(2, Math.floor(len / 1.1));
      for (let i = 0; i < per; i++) { const x = x0 + .55 + i * (len - 1.1) / Math.max(1, per - 1);
        chair(g, x, z - .8, 0); add(x, z - .8, 0, 'read', { kind: 'leisure', back: .7 }); chair(g, x, z + .8, Math.PI); add(x, z + .8, Math.PI, 'read', { kind: 'leisure', back: .7 });
        if (i % 2 === 0) { CY(g, .06, .3, '#c9a227', x, .78, z, { seg: 8 }); B(g, .32, .1, .16, '#1f6f43', x, 1.06, z); } }
    }
    // armchair nook on the right
    const nx = W2 - 1.6; rug(g, nx, D2 - 2.6, 3, 3, '#7f5539');
    for (const [dx, dz, ry] of [[-.8, -.6, Math.PI / 4], [.8, -.6, -Math.PI / 4]]) { if (!kit(g, 'loungeChair', nx + dx, 0, D2 - 2.6 + dz, ry, .9)) sofa(g, nx + dx, D2 - 2.6 + dz, ry, '#7f1d1d', 1); add(nx + dx, D2 - 2.6 + dz + .1, ry, 'read', { kind: 'leisure', low: true, back: -.5 }); }
    if (!kit(g, 'tableCoffee', nx, 0, D2 - 1.9, 0, .9)) B(g, .8, .4, .6, wood, nx, 0, D2 - 1.9); lampLight(g, nx + 1.3, D2 - 1.3, 1.5);
    // globe + librarian desk near the door side
    CY(g, .05, .9, '#6b4226', W2 - .8, 0, -D2 + 1.5, { seg: 8 }); SP(g, .32, '#3a86ff', W2 - .8, 1.15, -D2 + 1.5, { seg: 14 });
    B(g, 2, .95, .7, wood, -W2 + 4.4, 0, D2 - 2.2); B(g, 2.1, .05, .8, '#f2efe9', -W2 + 4.4, .95, D2 - 2.2); chair(g, -W2 + 4.4, D2 - 2.9, 0);
    plant(g, W2 - .6, D2 - .6, 1); plant(g, -W2 + .7, D2 - .7, 1);
  },

};
B_.restroom = function (g, r, L, add) {
  const T = r.theme, W2 = r.W / 2 / K, D2 = r.D / 2 / K, z0 = -D2;
  // subtle tile grid lines
  for (let x = -W2 + 1; x < W2; x += 1) B(g, .02, .004, 2 * D2, T.tile, x, .012, 0, 0, { cs: false, flat: true });
  for (let z = -D2 + 1; z < D2; z += 1) B(g, 2 * W2, .004, .02, T.tile, 0, .012, z, 0, { cs: false, flat: true });
  // stalls along the back wall
  const SW = 1.45, n = Math.max(2, Math.floor((2 * W2 - .6) / SW)), sx0 = -W2 + .3 + SW / 2;
  for (let i = 0; i < n; i++) {
    const x = sx0 + i * SW;
    WB(g, .07, 1.95, 1.85, T.part, x - SW / 2 + .04, .13, z0 + .93); if (i === n - 1) WB(g, .07, 1.95, 1.85, T.part, x + SW / 2 - .04, .13, z0 + .93);
    B(g, .16, 1.95, .07, T.part, x - SW / 2 + .12, .13, z0 + 1.85); B(g, .16, 1.95, .07, T.part, x + SW / 2 - .12, .13, z0 + 1.85);
    B(g, SW, .06, .1, T.rail, x, 2.1, z0 + 1.85, 0, { cs: false });
    for (const lx of [x - SW / 2 + .1, x + SW / 2 - .1]) CY(g, .025, .13, '#999', lx, 0, z0 + 1.85, { seg: 6 });
    const dg = new THREE.Group(); dg.position.set(x - SW / 2 + .2, .16, z0 + 1.85); dg.rotation.y = 1.25 + (i % 3) * .12; g.add(dg);
    B(dg, SW - .4, 1.82, .045, T.door, (SW - .4) / 2, 0, 0); SP(dg, .03, T.rail, SW - .5, .95, .04, { seg: 6 }); B(dg, .1, .05, .01, i % 3 ? '#2bb673' : '#e63946', SW - .5, 1.2, .03, 0, { cs: false });
    B(g, .44, .5, .18, '#f6f6f6', x, .38, z0 + .12); B(g, .46, .05, .2, '#e9e9e9', x, .88, z0 + .12); B(g, .08, .03, .03, '#bbb', x + .12, .9, z0 + .2, 0, { cs: false });
    if (!kit(g, 'toilet', x, 0, z0 + .4, 0, .5)) { CY(g, .17, .4, '#ffffff', x, 0, z0 + .55, { rt: .22, seg: 18 }); CY(g, .23, .04, '#f2f2f2', x, .4, z0 + .55, { seg: 18 }); CY(g, .2, .02, '#dcdcdc', x, .44, z0 + .5, { seg: 18 }); }
    CY(g, .06, .11, '#ffffff', x + .5, .62, z0 + .5, { seg: 10 }).rotation.z = Math.PI / 2;
    if (i % 2) CY(g, .1, .25, '#888', x - .45, 0, z0 + .3, { seg: 10 });
    add(x, z0 + .62, 0, 'toilet', { kind: 'toilet', back: -1.25 });
  }
  // urinal wall (mid) at L>=2
  if (L >= 2 && D2 > 9) {
    const uz = z0 + 5, ua = -W2 + 3.5, ub = W2 - 1.5;
    B(g, ub - ua, 1.35, .14, T.part, (ua + ub) / 2, 0, uz); B(g, ub - ua + .06, .06, .2, T.rail, (ua + ub) / 2, 1.35, uz, 0, { cs: false });
    for (let x = ua + .6; x < ub - .3; x += .9) for (const sd of [-1, 1]) { B(g, .34, .55, .22, '#ffffff', x, .45, uz + sd * .18); B(g, .05, .5, .3, T.part, x + .45, .2, uz + sd * .2); }
  }
  // vanity island with mirrors on both faces
  const vz = (L >= 2 && D2 > 9) ? z0 + 9 : z0 + 5.5, va = -W2 + 3.2, vb = W2 - 1.2, vl = vb - va, vc = (va + vb) / 2;
  B(g, vl, 1.6, .16, T.wall, vc, 0, vz); B(g, vl + .1, .08, .22, T.rail, vc, 1.6, vz, 0, { cs: false });
  for (const sd of [-1, 1]) {
    B(g, vl, .82, .5, T.counter, vc, 0, vz + sd * .33); B(g, vl + .04, .05, .54, '#f2efe9', vc, .82, vz + sd * .33);
    for (let x = va + .55; x < vb - .3; x += 1.05) {
      CY(g, .17, .06, '#ffffff', x, .83, vz + sd * .36, { seg: 16 }); CY(g, .13, .02, '#cfd8e0', x, .89, vz + sd * .36, { seg: 14, cs: false });
      CY(g, .02, .16, '#c0c0c0', x, .87, vz + sd * .16, { seg: 6 }); B(g, .02, .02, .12, '#c0c0c0', x, 1.02, vz + sd * .22, 0, { cs: false });
      B(g, .6, .72, .02, '#cfe8ff', x, 1.0, vz + sd * .09, 0, { cs: false, m: { metalness: .6, roughness: .08 } }); B(g, .66, .78, .015, T.rail, x, .97, vz + sd * .085, 0, { cs: false });
      CY(g, .03, .1, '#f4a261', x + .3, .87, vz + sd * .22, { seg: 6 });
      add(x, vz + sd * .95, sd > 0 ? Math.PI : 0, 'wash', { kind: 'wash', back: -.6, stand: true });
    }
    CY(g, .17, .45, '#555', va - .5, 0, vz + sd * .4, { seg: 10 });
  }
  // walls: hand dryers, towel boxes, plants, wet-floor sign, bench

  B(g, .3, .4, .12, '#f2f2f2', -W2 + .1, 1.1, vz); plant(g, W2 - .7, D2 - .7, 1.1); plant(g, -W2 + 3.6, D2 - .6, .9); bigPlant(g, W2 - .8, vz + 2.5);
  B(g, 1.6, .42, .45, '#8b5e3c', 2, 0, D2 - .55); B(g, 1.6, .06, .45, '#a47148', 2, .42, D2 - .55);
  if (L >= 3) for (let x = -W2 + 4; x < W2 - 1; x += 2.6) { B(g, .05, .7, .9, '#3b2f2f', W2 - .05, 1.2, x * 0 + 2); }
  { const fz = vz + 1.3, room = D2 - fz;   // space between the vanity and the front (door) wall
    const dlx = (() => { const dx = (r.innerX ?? r.cx) - r.cx, dz = (r.innerZ ?? r.cz) - r.cz, c = Math.cos(r.rot), sn = Math.sin(r.rot); return (dx * c - dz * sn) / K; })();
    if (room > 2.6) {   // second row of stalls against the front wall, doors facing the vanity; the doorway stays clear
      const z1 = D2;
      for (let x = -W2 + .3 + SW / 2; x + SW / 2 < W2 - .2; x += SW) {
        if (Math.abs(x - dlx) < SW / 2 + 1.1) continue;
        WB(g, .07, 1.95, 1.85, T.part, x - SW / 2 + .04, .13, z1 - .93); WB(g, .07, 1.95, 1.85, T.part, x + SW / 2 - .04, .13, z1 - .93);
        B(g, .16, 1.95, .07, T.part, x - SW / 2 + .12, .13, z1 - 1.85); B(g, .16, 1.95, .07, T.part, x + SW / 2 - .12, .13, z1 - 1.85);
        B(g, SW, .06, .1, T.rail, x, 2.1, z1 - 1.85, 0, { cs: false });
        const dg = new THREE.Group(); dg.position.set(x + SW / 2 - .2, .16, z1 - 1.85); dg.rotation.y = Math.PI + 1.25; g.add(dg);
        B(dg, SW - .4, 1.82, .045, T.door, (SW - .4) / 2, 0, 0); B(dg, .1, .05, .01, Math.random() < .5 ? '#2bb673' : '#e63946', SW - .5, 1.2, -.03, 0, { cs: false });
        B(g, .44, .5, .18, '#f6f6f6', x, .38, z1 - .12); B(g, .46, .05, .2, '#e9e9e9', x, .88, z1 - .12);
        if (!kit(g, 'toilet', x, 0, z1 - .4, Math.PI, .5)) { CY(g, .17, .4, '#ffffff', x, 0, z1 - .55, { rt: .22, seg: 18 }); CY(g, .23, .04, '#f2f2f2', x, .4, z1 - .55, { seg: 18 }); }
        CY(g, .06, .11, '#ffffff', x - .5, .62, z1 - .5, { seg: 10 }).rotation.z = Math.PI / 2;
        add(x, z1 - .62, Math.PI, 'toilet', { kind: 'toilet', back: -1.25 });
      }
    } else if (room > 1.6) {
      B(g, 1.1, .85, .6, '#f2efe9', W2 - .7, 0, fz + .5); B(g, 1, .05, .55, '#cdb4db', W2 - .7, .85, fz + .5);   // baby changing
      B(g, .5, 1.4, .4, '#3a86ff', -W2 + .45, 0, fz + .3);
    }
    // a row of hand dryers + paper towels along both side walls next to the vanity
    for (const sd of [-1, 1]) for (let k = -1; k <= 1; k++) { const z = vz + k * 1.1; if (z < z0 + 2.2 || z > D2 - .6) continue;
      B(g, .2, .32, .28, '#d9d9d9', sd * (W2 - .12), 1.1, z); B(g, .12, .04, .2, '#999', sd * (W2 - .22), 1.06, z); }
  }
};
B_.hall = function (g, r, L, add) {
  const W2 = r.W / 2 / K, D2 = r.D / 2 / K;
  // patterned centre rug
  B(g, 9, .02, 9, '#a83c3c', 0, .012, 0, 0, { cs: false, flat: true }); B(g, 8.2, .025, 8.2, '#e8b04a', 0, .013, 0, 0, { cs: false, flat: true }); B(g, 7.6, .03, 7.6, '#c0504d', 0, .014, 0, 0, { cs: false, flat: true });
  for (let k = 0; k < 4; k++) B(g, 6.6, .035, .25, '#e8b04a', 0, .015, 0, k * Math.PI / 4, { cs: false, flat: true });
  // tiered fountain with statue
  CY(g, 2.1, .5, '#d9dde3', 0, 0, 0, { seg: 24 }); CY(g, 1.9, .03, '#5ec8f2', 0, .5, 0, { seg: 24, m: { roughness: .1 } });
  CY(g, .3, 1, '#cfd6dd', 0, .4, 0, { seg: 12 }); CY(g, 1, .18, '#d9dde3', 0, 1.3, 0, { seg: 20 }); CY(g, .85, .03, '#5ec8f2', 0, 1.48, 0, { seg: 20 });
  CY(g, .2, .6, '#e6e6e6', 0, 1.45, 0, { seg: 10 }); SP(g, .22, '#f2f2f2', 0, 2.25, 0, { seg: 10 }); CY(g, .14, .5, '#efefef', 0, 1.95, 0, { seg: 10 });
  const water = new THREE.Mesh(new THREE.CylinderGeometry(.05, .5, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: .45 }));
  water.position.y = 1.0; water.userData.dyn = true; g.add(water); r.anim.push(t => { water.scale.set(1 + Math.sin(t * 6) * .05, 1, 1 + Math.cos(t * 6) * .05); });
  // pillars + planters
  for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { CY(g, .4, 3.3, '#f3ead8', x, 0, z, { seg: 16 }); CY(g, .55, .3, '#e8b04a', x, 0, z, { seg: 16 }); CY(g, .55, .2, '#e8b04a', x, 3.14, z, { seg: 16 }); }
  for (const [x, z] of [[-8.5, -9], [8.5, -9], [-8.5, 9], [8.5, 9], [0, -10.5]]) if (Math.abs(x) < W2 - 1 && Math.abs(z) < D2 - 1) { B(g, 2.2, .55, .8, '#c46a3a', x, 0, z); for (let k = 0; k < 3; k++) { plant(g, x - .7 + k * .7, z, .7, .55); } }
  // benches around fountain, sofa corners
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, x = Math.sin(a) * 3.6, z = Math.cos(a) * 3.6;
    const q = new THREE.Group(); q.position.set(x, 0, z); q.rotation.y = a; g.add(q); B(q, 1.8, .42, .5, '#8b5e3c', 0, 0, 0); B(q, 1.8, .06, .5, '#a47148', 0, .42, 0);
    for (const dx of [-.45, .45]) add(x + Math.cos(a) * dx, z - Math.sin(a) * dx, a + Math.PI, 'bench', { kind: 'leisure', back: .6 }); }
  const sofaSpots = [[-W2 + 2.2, 0, Math.PI / 2], [W2 - 2.2, 0, -Math.PI / 2]];
  for (const [x, z, ry] of sofaSpots.slice(0, L >= 2 ? 2 : 1)) { lounge(g, add, x, z - 2, ry, 'wait', '#e0a030', 3); lounge(g, add, x, z + 2, ry, 'wait', '#e0a030', 3); B(g, .9, .4, 1.6, '#3b2f2f', x + (ry > 0 ? 1.4 : -1.4), 0, z); }
  // display case + statues
  for (const x of [-3.5, 3.5]) { CY(g, .35, .9, '#f2efe9', x, 0, -D2 + 1.6, { seg: 12 }); SP(g, .3, '#c0c0c0', x, 1.15, -D2 + 1.6, { seg: 10, m: { metalness: .7, roughness: .25 } }); }
  if (L >= 2) { B(g, 2.4, 1.1, .7, '#6b4226', 0, 0, -D2 + .8); B(g, 2.3, .6, .6, '#cfe8ff', 0, 1.1, -D2 + .8, 0, { m: { transparent: true, opacity: .45 } }); for (let k = 0; k < 3; k++) SP(g, .12, pick(['#ffd166', '#e63946', '#4dabf7']), -.7 + k * .7, 1.25, -D2 + .8, { seg: 8 }); }
  for (let x = -W2 + 1; x < W2 - .5; x += 3) lampLight(g, x, D2 - .6, 1.6);
};
let _boxg; function BOXGEO() { return _boxg || (_boxg = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)); }


// =============== extra furniture filling the outer ring of big rooms ===============
// Core content sits in x∈[-6,7], z∈[-7,7]. The lane x≈-9.6 (door → inner path) stays clear.
// Zones: back strip z≈-D/2+1, right strip x≈W/2-1.2, front strip z≈D/2-1.1, left wall (hung items only).
const ART = ['#e76f51', '#2a9d8f', '#e9c46a', '#264653', '#8338ec', '#ff006e', '#3a86ff'];
function shelf(g, x, z, ry, w = 1.6, h = 1.9, c = '#8b6b4a', items = true) {
  const q = new THREE.Group(); q.position.set(x, 0, z); q.rotation.y = ry; g.add(q);
  if (kit(q, w > 1.3 ? 'bookcaseClosedWide' : 'bookcaseOpen', 0, 0, 0, 0, w)) return q;
  B(q, w, h, .4, c, 0, 0, 0); const n = Math.max(2, Math.round(h / .5));
  for (let i = 1; i < n; i++) B(q, w - .08, .04, .38, '#00000022', 0, i * h / n, .02, 0, { cs: false });
  if (items) for (let i = 0; i < n - 1; i++) for (let k = 0; k < Math.floor(w / .22); k++) if (Math.random() < .75) B(q, .12, rnd(.2, .34), .26, pick(ART), -w / 2 + .16 + k * .22, i * h / n + .05, .04, 0, { cs: false });
  return q;
}
function art(g, x, z, ry, w = 1.4, h = 1) {
  const q = new THREE.Group(); q.position.set(x, 1.05, z); q.rotation.y = ry; g.add(q);
  B(q, w, h, .05, '#2b2b2b', 0, 0, 0); B(q, w - .14, h - .14, .03, pick(ART), 0, .07, .03, 0, { cs: false });
  B(q, (w - .14) * .5, (h - .14) * .4, .02, pick(ART), rnd(-.2, .2), .2, .05, 0, { cs: false });
}
function cab(g, x, z, w, h, d, c, top) { B(g, w, h, d, c, x, 0, z); if (top) B(g, w + .04, .05, d + .04, top, x, h, z, 0, { cs: false }); }
function lounge(g, add, x, z, ry, act, c, seats = 2) { for (const v of sofa(g, x, z, ry, c, seats)) add(v.x, v.z, ry, act, { kind: 'leisure', back: .8 }); }
function tableSet(g, add, x, z, act, c = '#8a5a44', top = '#f2efe9') {
  if (!kit(g, g.userData.sty?.table || 'tableRound', x, 0, z, 0, .95)) { CY(g, .45, .05, top, x, .72, z); CY(g, .05, .72, '#333', x, 0, z, { seg: 8 }); CY(g, .22, .03, '#333', x, 0, z); }
  chair(g, x - .8, z, Math.PI / 2, c); add(x - .8, z, Math.PI / 2, act, { kind: 'leisure', back: .7 });
  chair(g, x + .8, z, -Math.PI / 2, c); add(x + .8, z, -Math.PI / 2, act, { kind: 'leisure', back: .7 });
}
function decorate(g, r, L, add) {
  const W2 = r.W / 2 / K, D2 = r.D / 2 / K, BZ = -D2 + .8, RX = W2 - 1, FZ = D2 - 1.1, LX = -W2 + .14;
  const t = r.type;
  // common: hung art on left wall, corner plants, ceiling-ish pendant lamps
  if (t !== 'petpark' && t !== 'server' && t !== 'power') { art(g, LX, -3, Math.PI / 2, 1.6, 1.1); art(g, LX, 3, Math.PI / 2, 1.2, .9); }
  if (t !== 'server' && t !== 'power') { bigPlant(g, RX, BZ + .2); plant(g, RX + .2, FZ, 1.3); plant(g, -6.8, BZ + .1, 1.1); }
  const backRow = (fn, x0 = -6, x1 = RX - 1.6, step = 2) => { for (let x = x0; x <= x1; x += step) fn(x); };
  const rightCol = (fn, z0 = BZ + 2, z1 = FZ - 1.6, step = 2) => { for (let z = z0; z <= z1; z += step) fn(z); };
  switch (t) {
    case 'office':
      backRow(x => cab(g, x, BZ - .1, 1.1, 1.25, .55, '#c9ced6', '#8d99ae'), -5.5, 1, 1.2);
      B(g, 1, 1, .7, '#e9ecef', 2.6, 0, BZ - .05); B(g, .8, .08, .5, '#343a40', 2.6, 1, BZ - .05); add(2.6, BZ + 1.1, Math.PI, 'print', { kind: 'leisure', back: -.7, stand: true });
      cab(g, -1.2, BZ - .1, 2.2, .95, .6, '#8b5e3c', '#f2efe9'); B(g, .45, .55, .4, '#c0392b', -1.6, .95, BZ - .1); B(g, .45, .55, .4, '#343a40', -.8, .95, BZ - .1);
      for (const bx of [-1.6, -.8]) add(bx, BZ + 1.1, Math.PI, 'brew', { kind: 'leisure', back: -.7, stand: true });
      B(g, 2.6, 1.3, .06, '#fff', 5.6, .9, BZ - .4); B(g, 2.7, 1.4, .04, '#adb5bd', 5.6, .85, BZ - .44, 0, { cs: false });
      B(g, 2.8, .6, .5, '#6c757d', RX + .1, 0, -2, Math.PI / 2);
      lounge(g, add, RX - .2, 1.6, -Math.PI / 2, 'wait', '#457b9d', 2); lounge(g, add, RX - .2, 5, -Math.PI / 2, 'wait', '#457b9d', 2);
      B(g, .9, .4, 1.6, '#e8e2d8', RX - 1.4, 0, 3.3); rug(g, RX - 1, 3.3, 3, 5, '#cbd5e1');
      B(g, .5, 1.1, .5, '#dfe6ee', RX, 0, -5); CY(g, .18, .5, '#7cc7f2', RX, 1.1, -5); add(RX - .8, -5, -Math.PI / 2, 'water', { kind: 'leisure', back: -.6, stand: true });
      backRow(x => plant(g, x, FZ, .9), -5, 5, 2.5);
      break;
    case 'lobby':
      for (const x of [-6, 6]) { lounge(g, add, x, FZ - .3, Math.PI, 'wait', '#1f6f78', 3); B(g, 1.6, .4, .8, '#e8e2d8', x, 0, FZ - 1.5); }
      B(g, 5, 2.4, .2, '#24304c', 7.5, .6, BZ - .3); const scr = screenPlane(g, 4.4, 2, 7.5, 1.8, BZ - .18, 0, '#3a86ff'); r.anim.push(tt => scr.material.color.setHSL(.6 + Math.sin(tt * .3) * .05, .7, .5));
      rightCol(z => lounge(g, add, RX, z, -Math.PI / 2, 'wait', '#8a5a44', 2), -5, 4, 4.5);
      backRow(x => bigPlant(g, x, BZ + .2), -8, -4, 4); bigPlant(g, 3.5, BZ + .2);
      shelf(g, RX + .2, 7, -Math.PI / 2, 1.4, 1.2, '#6b4226');
      break;
    case 'cafe':
      backRow(x => shelf(g, x, BZ - .1, 0, 1.6, 2, '#5c3d2e'), -6, -3, 1.8);
      for (const [x, z] of [[RX - 1, -5.5], [RX - 1, -2], [RX - 1, 1.5], [RX - 1, 5]].slice(0, L + 1)) tableSet(g, add, x, z, 'coffee');
      B(g, 1.4, 2, .1, '#2b2b2b', 8.2 - 6, 1, BZ - .3); B(g, 1.2, 1.7, .05, '#3e2a20', 2.2, 1.15, BZ - .25, 0, { cs: false });
      backRow(x => { lampLight(g, x, FZ, 1.6); }, -4, 6, 5); lounge(g, add, -3, FZ - .1, Math.PI, 'coffee', '#a0522d', 3);
      break;
    case 'canteen':
      backRow(x => { B(g, 1, 1.9, .7, '#dfe6ee', x, 0, BZ - .1); B(g, .9, 1.6, .02, '#bde0fe', x, .2, BZ + .26, 0, { cs: false }); }, -6, -2, 1.1);
      B(g, 4, .95, .8, '#adb5bd', 2, 0, BZ); for (let i = 0; i < 6; i++) B(g, .5, .08, .5, pick(['#ffb703', '#8ecae6', '#90be6d', '#f94144']), .3 + i * .65, .95, BZ, 0, { cs: false });
      for (const z of [-5, -1, 3, 6.5].slice(0, L + 1)) { B(g, 2.4, .05, .9, '#f8f9fa', RX - 1.2, .72, z); B(g, 2.2, .72, .1, '#888', RX - 1.2, 0, z); for (const dz of [-.75, .75]) for (const dx of [-.6, .6]) { B(g, .4, .45, .35, '#e94f4f', RX - 1.2 + dx, 0, z + dz); add(RX - 1.2 + dx, z + dz, dz < 0 ? 0 : Math.PI, 'eat', { kind: 'leisure', back: .6 }); } }
      backRow(x => plant(g, x, FZ, 1), -5, 5, 2.5);
      break;
    case 'arcade':
      rightCol(z => { if (kit(g, 'arcade/claw-machine', RX - .1, 0, z, -Math.PI / 2, 1)) return; B(g, 1, 1.8, 1, pick(['#ff8fab', '#ffd166', '#06d6a0']), RX + .1, 0, z); B(g, .9, .8, .9, '#bde0fe', RX + .1, .8, z, 0, { m: { transparent: true, opacity: .5 } }); }, 4, 7, 1.3);
      backRow(x => { B(g, .8, 2.2, .4, '#111', x, 0, BZ - .1); const s2 = screenPlane(g, .6, .6, x, 1.6, BZ + .11, 0, '#f0f'); r.anim.push(tt => s2.material.color.setHSL((tt * .5 + x) % 1, 1, .5)); }, -6, -4, 1);
      break;
    case 'power':
      rightCol(z => { B(g, 1.6, 2, 1, '#2d3142', RX - .3, 0, z); B(g, .2, .2, .05, '#06d6a0', RX - .3, 1.6, z + .52, 0, { cs: false }); }, BZ + 1, FZ - 1, 2);
      B(g, 1, .04, r.D - 4, '#ffd000', RX - 1.8, .01, 0, 0, { cs: false });
      backRow(x => { CY(g, .15, 3, '#adb5bd', x, 0, BZ - .3, { seg: 8 }); }, -6, 8, 1.5);
      B(g, r.W - 6, .2, .2, '#adb5bd', 1, 2.6, BZ - .3);
      break;
    case 'playstation':
      rightCol(z => shelf(g, RX + .2, z, -Math.PI / 2, 1.6, 1.4, '#3d405b'), -4, 4, 2.6);
      backRow(x => shelf(g, x, BZ - .1, 0, 1.6, 1.4, '#3d405b'), -6, -2.5, 1.8);
      break;
    case 'gym':
      rightCol(z => { B(g, .85, .18, 2, '#333', RX - .4, 0, z); B(g, .1, 1.15, .85, '#555', RX + .5, 0, z); add(RX - .5, z, -Math.PI / 2, 'run', { kind: 'leisure', y: .18, back: -1.3 }); }, -5, 5, 2.4);
      B(g, .5, 1.6, 4, '#555', 4.5 + 3.2, 0, BZ + 1.2); for (let k = 0; k < 8; k++) CY(g, .1, .25, '#222', 7.7, .3 + (k % 4) * .35, BZ - .3 + Math.floor(k / 4) * 2.6, { seg: 8 });
      backRow(x => { const ball = SP(g, .35, pick(['#4dabf7', '#ff6b6b', '#69db7c']), x, .35, FZ); }, -5, 3, 1.4);
      break;
    case 'yoga':
      rightCol(z => { B(g, .8, .02, 1.9, pick(['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc']), RX - .5, .01, z, Math.PI / 2, { cs: false }); add(RX - .5, z, -Math.PI / 2, 'yoga', { kind: 'leisure', back: -1.2 }); }, -4, 5, 2.6);
      B(g, 10, 2, .05, '#bcd7ef', 1, .3, BZ - .35, 0, { cs: false });
      backRow(x => { CY(g, .25, .6, '#e9c46a', x, 0, FZ, { seg: 10 }); SP(g, .12, '#fff4d6', x, .7, FZ, { seg: 8, m: { emissive: '#ffd98a', emissiveIntensity: .6 } }); }, -5, 5, 2.5);
      break;
    case 'meeting':
      shelf(g, RX + .2, -3, -Math.PI / 2, 2.4, 1, '#6b4226'); shelf(g, RX + .2, 3, -Math.PI / 2, 2.4, 1, '#6b4226');
      lounge(g, add, RX - .3, 0, -Math.PI / 2, 'wait', '#b07d62', 2);
      backRow(x => art(g, x, BZ - .35, 0), -5, 6, 3.5);
      break;
    case 'karaoke':
      rightCol(z => lounge(g, add, RX, z, -Math.PI / 2, 'cheer', pick(['#9d4edd', '#f72585', '#4361ee']), 3), -4.5, 4, 4.2);
      backRow(x => { B(g, .7, 1.6, .6, '#111', x, 0, BZ); CY(g, .22, .05, '#444', x, 1.1, BZ + .31).rotation.x = Math.PI / 2; }, -6, 7, 13);
      { const ball = SP(g, .4, '#ddd', 1, 2.6, 0, { m: { metalness: .9, roughness: .2 } }); }
      break;
    case 'cinema':
      B(g, 1.2, 1.8, .9, '#d00000', RX, 0, FZ - .5); B(g, 1, .8, .8, '#fff3b0', RX, 1, FZ - .5, 0, { m: { transparent: true, opacity: .6 } });
      rightCol(z => art(g, RX + .85, z, -Math.PI / 2, 1, 1.4), -6, 3, 3);
      lounge(g, add, RX - .4, -1, -Math.PI / 2, 'movie', '#7f1d1d', 3);
      break;
    case 'server':
      for (const z of [BZ + .4, -4, 0, 4, FZ - .6]) for (let x = 7.4; x <= RX; x += 1.2) { B(g, 1, 2.2, .9, '#1b1f2a', x, 0, z); const led = screenPlane(g, .7, .05, x, 1.6, z + .46, 0, '#06d6a0'); r.anim.push((tt, pw) => led.material.color.setHSL(pw.ok && Math.sin(tt * (6 + pw.cpu / 5) + x * 3 + z) > 0 ? .35 : .0, 1, pw.ok ? .5 : .1)); }
      break;
    case 'nap':
      rightCol(z => { B(g, 1.1, .4, 2.2, '#e7e1f5', RX - .3, 0, z); B(g, 1, .12, .5, '#fff', RX - .3, .4, z - .8); add(RX - .3, z, -Math.PI / 2, 'sleep', { kind: 'leisure', y: .25, back: -1.2 }); }, -5, 5, 3.2);
      backRow(x => { CY(g, .3, .6, '#b8a9e0', x, 0, BZ, { seg: 10 }); }, -6, 7, 3.2);
      break;
    case 'sauna':
      rightCol(z => { B(g, 1, .45, 2.5, '#a0673a', RX - .2, 0, z); add(RX - .2, z, -Math.PI / 2, 'sauna', { kind: 'leisure', back: -.8 }); }, -4, 3, 3.5);
      shelf(g, -5, BZ - .1, 0, 2, 1.6, '#a0673a'); B(g, 1, 1, 1, '#555', 6, 0, BZ); for (let i = 0; i < 5; i++) SP(g, .15, '#888', 5.7 + (i % 3) * .3, 1.05, BZ + (i > 2 ? .2 : -.2), { seg: 6 });
      break;
    case 'massage':
      rightCol(z => { B(g, .8, .7, 2, '#f1e4d0', RX - .4, 0, z); add(RX - .4, z, -Math.PI / 2, 'massage', { kind: 'leisure', y: .7, back: -1.1 }); }, -3, 3, 3.5);
      backRow(x => { CY(g, .3, .15, '#6b705c', x, 0, BZ); SP(g, .08, '#ffd166', x, .22, BZ, { seg: 6, m: { emissive: '#ff9f1c', emissiveIntensity: 1 } }); }, -6, 6, 2);
      shelf(g, 3, BZ - .1, 0, 2, 1.6, '#e8d3b8');
      break;
    case 'petpark':
      rightCol(z => { CY(g, .15, 1.2, '#7a5236', RX, 0, z, { seg: 8 }); SP(g, .8, '#4caf50', RX, 1.6, z, { seg: 7 }); }, BZ + 1, FZ, 3);
      B(g, 1.4, 1, 1.2, '#c1121f', 6.5, 0, FZ - .4); B(g, 1.6, .5, 1.4, '#780000', 6.5, 1, FZ - .4);
      for (const z of [-4, 2]) { B(g, .5, .1, 1.6, '#9c6644', RX - 1.4, .45, z); B(g, .1, .45, 1.6, '#9c6644', RX - 1.4, 0, z); add(RX - 1.4, z, -Math.PI / 2, 'bench', { kind: 'leisure', back: .7 }); }
      backRow(x => SP(g, .15, pick(['#ffd166', '#ff6b6b', '#4dabf7']), x, .15, BZ + .5), -6, 6, 1.5);
      break;
    case 'library':
      backRow(x => shelf(g, x, BZ - .1, 0, 1.8, 2.2), -6, RX - 2, 2);
      rightCol(z => shelf(g, RX + .2, z, -Math.PI / 2, 1.8, 2.2), BZ + 2.2, 0, 2);
      for (const z of [3, 6]) { B(g, .95, .42, .85, '#9c6644', RX - .6, 0, z); B(g, .22, .65, .85, '#9c6644', RX - .2, .42, z); add(RX - .6, z, -Math.PI / 2, 'read', { kind: 'leisure', low: true, back: .9 }); lampLight(g, RX - .2, z - .9, 1.3); }
      break;
  }
}


// second band of furniture between the core content (|x|,|z| < 7.5) and the wall strip
const BAND = (W2, D2) => [[-10, -9], [-10, -4.5], [-10, 0], [-10, 4.5], [10, -9], [10, -4.5], [10, 0], [10, 4.5], [10, 9], [-4.5, -9.6], [0, -9.6], [4.5, -9.6], [-4.5, 9.6], [0, 9.6], [4.5, 9.6]]
  .filter(([x, z]) => Math.abs(x) < W2 - 2.4 && Math.abs(z) < D2 - 2.2);
function fill(g, r, L, add) {
  if (!r.level || r.type === 'lobby') return;
  const W2 = r.W / 2 / K, D2 = r.D / 2 / K, pos = BAND(W2, D2), n = Math.round(pos.length * [0, .55, .8, 1][L]);
  const face = (x, z) => Math.atan2(-x, -z);           // face room centre
  pos.slice(0, n).forEach(([x, z], i) => {
    const ry = face(x, z);
    switch (r.type) {
      case 'office': if (i % 3 === 0) bigPlant(g, x, z); else if (i % 3 === 1) tableSet(g, add, x, z, 'wait', '#2f3b57', '#fff'); else { shelf(g, x, z, ry, 1.4, 1.3, '#c9ced6'); plant(g, x + .9, z, .7); } break;
      case 'cafe': tableSet(g, add, x, z, 'coffee'); if (i % 4 === 0) lampLight(g, x + 1.4, z); break;
      case 'canteen': tableSet(g, add, x, z, 'eat', '#e94f4f'); break;
      case 'arcade': {
        if (kit(g, pick(['arcade/arcade-machine', 'arcade/basketball-game', 'arcade/gambling-machine', 'arcade/pinball']), x, 0, z, 0, 1)) { add(x, z + .95, Math.PI, 'arcade', { kind: 'leisure', back: -.8 }); break; }
        const c = pick(['#e63946', '#4361ee', '#f72585', '#06d6a0']), q = new THREE.Group(); q.position.set(x, 0, z); q.rotation.y = ry = 0; g.add(q);
        B(q, 1, 1.9, .8, c, 0, 0, -.4); B(q, 1.05, .3, .85, '#111', 0, 1.9, -.4); B(q, .9, .1, .4, '#222', 0, 1, .05);
        const sc = screenPlane(q, .75, .5, 0, 1.4, .02, 0, '#4cc9f0'); r.anim.push(t => sc.material.color.setHSL((t * .4 + i * .13) % 1, .8, .55));
        add(x + Math.sin(ry) * .9, z + Math.cos(ry) * .9, ry + Math.PI, 'arcade', { kind: 'leisure', back: -.8 }); break; }
      case 'power': B(g, 1.6, 1.6, 1.2, pick(['#e9c46a', '#adb5bd']), x, 0, z); B(g, 1.7, .1, 1.3, '#333', x, 1.6, z); break;
      case 'playstation': { const b = SP(g, .55, pick(['#ffbe0b', '#3a86ff', '#ff006e', '#8338ec']), x, .3, z); b.scale.set(.6, .35, .6); add(x, z, Math.PI, 'console', { kind: 'leisure', low: true, back: -.9 }); break; }
      case 'gym': if (i % 2) { B(g, .85, .18, 2, '#333', x, 0, z, ry); B(g, .85, 1.15, .1, '#555', x - Math.sin(ry) * -1, 0, z - Math.cos(ry) * -1, ry); add(x, z, ry, 'run', { kind: 'leisure', y: .18, back: -1.3 }); } else { B(g, .3, .9, 1.1, '#444', x, 0, z, ry); add(x, z, ry, 'bike', { kind: 'leisure', y: .35, back: -1 }); } break;
      case 'yoga': B(g, .8, .02, 1.9, pick(['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc']), x, .01, z, ry, { cs: false }); add(x, z, ry, 'yoga', { kind: 'leisure', back: -1.2 }); break;
      case 'meeting': if (i % 2) bigPlant(g, x, z); else tableSet(g, add, x, z, 'wait', '#b07d62'); break;
      case 'karaoke': lounge(g, add, x, z, Math.PI, 'cheer', pick(['#9d4edd', '#f72585', '#4361ee']), 2); break;
      case 'cinema': if (i % 2) plant(g, x, z, 1.2); else lounge(g, add, x, z, Math.PI, 'movie', '#7f1d1d', 2); break;
      case 'server': B(g, 1, 2.2, .9, '#1b1f2a', x, 0, z, ry); break;
      case 'nap': B(g, 1.1, .4, 2.2, '#e7e1f5', x, 0, z, ry); add(x, z, ry, 'sleep', { kind: 'leisure', y: .25, back: -1.2 }); break;
      case 'sauna': B(g, 1, .45, 2.5, '#a0673a', x, 0, z, ry); add(x, z, ry, 'sauna', { kind: 'leisure', back: -.8 }); break;
      case 'massage': if (i % 2) plant(g, x, z, 1.1); else { B(g, .8, .7, 2, '#f1e4d0', x, 0, z, ry); add(x, z, ry, 'massage', { kind: 'leisure', y: .7, back: -1.1 }); } break;
      case 'petpark': if (i % 2) { bigPlant(g, x, z); } else { B(g, .5, .45, 1.6, '#9c6644', x, 0, z, ry); add(x, z, ry, 'bench', { kind: 'leisure', back: .7 }); } break;
      case 'library': if (i % 2) shelf(g, x, z, ry, 1.8, 2.2); else { B(g, .95, .42, .85, '#9c6644', x, 0, z, ry); add(x, z, ry, 'read', { kind: 'leisure', low: true, back: .9 }); } break;
    }
  });
}

// =============== room (re)build ===============
const lockMat = new THREE.MeshBasicMaterial({ visible: false });
export function buildRoom(r) {
  // release spots
  for (const s of r.spots) { s.dead = true; const i = spots.indexOf(s); if (i >= 0) spots.splice(i, 1); }
  r.spots = []; r.anim = [];
  if (r.group) disposeGroup(r.group);
  const F = floors[r.f];
  const g = r.group = new THREE.Group(); g.userData.sty = r.sty || null; g.position.set(r.cx, 0, r.cz); g.rotation.y = r.rot; g.scale.setScalar(K); F.g.add(g);
  const T = TYPES[r.type], hw = r.W / 2 / K, hd = r.D / 2 / K;
  const add = (x, z, ry, act, o = {}) => {
    const back = o.back ?? .9;
    const [wx, wz] = toW(r, x * K, z * K), [ax, az] = toW(r, (x - Math.sin(ry) * back) * K, (z - Math.cos(ry) * back) * K);
    const s = { room: r, f: r.f, x: wx, z: wz, ry: ry + r.rot, ax, az, act, owner: null, ...o, y: (o.y || 0) * K };
    r.spots.push(s); return s;
  };
  if (r.level > 0) {
    plane(g, -hw, -hd, hw, hd, .01, TEX[r.tex || T.tex], (T.tile || 2) / K, r.tint || T.tint || '#fff');
    RB.on = true; B_[r.type](g, r, r.level, add);
    if (!['hq', 'meeting', 'restroom', 'hall', 'office', 'tech', 'cinema', 'playstation', 'karaoke', 'library'].includes(r.type)) { decorate(g, r, r.level, add); fill(g, r, r.level, add); }
    RB.on = false;
  } else {
    plane(g, -hw, -hd, hw, hd, .01, TEX.concrete, 3 / K);
    for (let i = 0; i < 4; i++) { CY(g, .18, .5, '#ff7b00', -3 + i * 2.5, 0, 3.2, { rt: .03, seg: 8 }); }
    B(g, 1.2, .6, 1, '#c9a66b', 3, 0, -3); B(g, 1, .5, .9, '#b08850', 3.2, .6, -3.1); B(g, 2, .08, .1, '#ffd000', 0, .6, 3.2);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(`🔒 ${T.icon} $${r.cost.toLocaleString()}`, { bg: '#24304cee', font: 'bold 52px Segoe UI', w: 512, h: 128 }), depthTest: false, transparent: true }));
    sp.scale.set(4.4, 1.1, 1); sp.position.set(0, 2.2, 0); sp.renderOrder = 15; g.add(sp); r.lockSprite = sp;
  }
  // keep furniture inside the walls (rooms come in many sizes now)
  for (const c of [...g.children]) { if (c.isMesh && c.position.x === 0 && c.position.z === 0) continue; if (Math.abs(c.position.x) > hw - .12 || Math.abs(c.position.z) > hd - .12) { g.remove(c); } }
  r.spots = r.spots.filter(s => { const lx = (s.x - r.cx), lz = (s.z - r.cz), c = Math.cos(r.rot), sn = Math.sin(r.rot); const x = (lx * c - lz * sn) / K, z = (lx * sn + lz * c) / K; return Math.abs(x) < hw - .1 && Math.abs(z) < hd - .1; });
  // click target
  const pk = new THREE.Mesh(new THREE.PlaneGeometry((r.W - .3) / K, (r.D - .3) / K).rotateX(-Math.PI / 2), lockMat);
  pk.position.y = .05; pk.userData.room = r; pk.userData.dyn = true; g.add(pk);
  const pi = pickMeshes.findIndex(m => m.userData.room === r); if (pi >= 0) pickMeshes.splice(pi, 1); pickMeshes.push(pk);
  navSet(r.f, r.id, boxesOf(g, r.f * FH));
  bake(g);
  spots.push(...r.spots);
}

// =============== floors ===============
const glassM = mat('#a8dcf5', { roughness: .05, metalness: .1, transparent: true, opacity: .45 });
function wall(p, x0, z0, x1, z1, h, c = '#efe6d8', cap = '#d98e3a', m) {
  const t = .2, w = Math.max(t, Math.abs(x1 - x0)), d = Math.max(t, Math.abs(z1 - z0));
  const mm = B(p, w, h, d, m || c, (x0 + x1) / 2, 0, (z0 + z1) / 2);
  if (!m && h > 1.2) { const wc = new THREE.Color(c).offsetHSL(0, .05, -.14).getStyle(); B(p, w + .04, .85, d + .04, wc, (x0 + x1) / 2, .06, (z0 + z1) / 2, 0, { cs: false }); B(p, w + .06, .06, d + .06, '#f4e9d8', (x0 + x1) / 2, .9, (z0 + z1) / 2, 0, { cs: false }); }
  if (!m) { B(p, w + .03, .06, d + .03, cap, (x0 + x1) / 2, h, (z0 + z1) / 2, 0, { cs: false }); B(p, w + .03, .12, d + .03, '#8b7d6b', (x0 + x1) / 2, 0, (z0 + z1) / 2, 0, { cs: false }); }
  else B(p, w + .02, .08, d + .02, '#555', (x0 + x1) / 2, h, (z0 + z1) / 2, 0, { cs: false });
  return mm;
}
function wallGaps(p, axis, fixed, a0, a1, gaps, h, c, cap, m) {
  let cur = a0;
  for (const [g, w] of [...gaps].sort((a, b) => a[0] - b[0])) {
    if (g - w / 2 > cur) axis === 'x' ? wall(p, cur, fixed, g - w / 2, fixed, h, c, cap, m) : wall(p, fixed, cur, fixed, g - w / 2, h, c, cap, m);
    cur = g + w / 2;
    if (h > 1.5) { // door frame
      if (axis === 'x') { B(p, w + .3, .25, .3, '#8b7d6b', g, 2.15, fixed); } else B(p, .3, .25, w + .3, '#8b7d6b', fixed, 2.15, g);
    }
  }
  if (cur < a1) axis === 'x' ? wall(p, cur, fixed, a1, fixed, h, c, cap, m) : wall(p, fixed, cur, fixed, a1, h, c, cap, m);
}
const WALL_COLORS = { tech: '#d6d9de', hall: '#f3ead8', restroom: '#c7cde8', office: '#e9eef5', lobby: '#f3ead8', cafe: '#f4e1c6', canteen: '#fbe7d0', arcade: '#3b2d5c', power: '#d6d9de', playstation: '#2e3550', gym: '#dfe9f2', yoga: '#f6efe2', meeting: '#ece4d6', karaoke: '#4a2148', cinema: '#3b1219', server: '#cfd6de', nap: '#e7e1f5', sauna: '#c58b52', massage: '#f1e4d0', petpark: '#e3f1dc', library: '#efe2cf' };
const GLASSY = new Set(['meeting', 'gym', 'yoga', 'office']);
export const coreRooms = [];
function buildFloor(f) {
  const g = new THREE.Group(); g.position.y = f * FH; scene.add(g);
  const F = { g, f }; floors[f] = F;
  const st = new THREE.Group(); g.add(st);  // static (baked)
  B(st, X1 - X0 + .6, .3, Z1 - Z0 + .6, '#cbbfae', 0, -.3, 0);
  plane(st, X0, Z0, CW, Z1, .011, TEX.bigtile, 2.5, '#e8e2d7');
  const fr = ROOMS.filter(r => r.f === f), CC = ['#b8404c', '#3d5a80', '#6a4c93', '#2a7a6f'][f];
  const walk = [...CORR[f], ...fr.filter(r => r.type === 'hall').map(r => [r.x0, r.z0, r.x1, r.z1])];
  const inWalk = (x, z) => walk.some(c => x > c[0] && x < c[2] && z > c[1] && z < c[3]);
  const doors = fr.filter(r => r.type !== 'hall').map(r => [r.doorX, r.doorZ]);
  CORR[f].forEach((c, i) => {
    const [a0, b0, a1, b1] = c, y = .012 + i * .0025, horiz = a1 - a0 >= b1 - b0;
    plane(st, a0, b0, a1, b1, y, TEX.carpet, 2, CC);
    if (horiz) for (const zz of [b0 + .25, b1 - .25]) B(st, a1 - a0 - .3, .006, .08, '#e8b04a', (a0 + a1) / 2, y + .001, zz, 0, { cs: false, flat: true });
    else for (const xx of [a0 + .25, a1 - .25]) B(st, .08, .006, b1 - b0 - .3, '#e8b04a', xx, y + .001, (b0 + b1) / 2, 0, { cs: false, flat: true });
    // emergency floor lights (they stay on after hours)
    const L = horiz ? a1 - a0 : b1 - b0; for (let k = 1.5; k < L - 1; k += 3.5) { const x = horiz ? a0 + k : a0 + .45, z = horiz ? b0 + .45 : b0 + k; B(st, .16, .03, .16, '#7dffb0', x, y, z, 0, { cs: false, flat: true, m: { emissive: '#3dff8a', emissiveIntensity: 1.6 } }); }
    // dead ends get a plant (never in front of a door, never at a junction)
    const ends = horiz ? [[a0 + .7, (b0 + b1) / 2, a0 - .5, (b0 + b1) / 2], [a1 - .7, (b0 + b1) / 2, a1 + .5, (b0 + b1) / 2]] : [[(a0 + a1) / 2, b0 + .7, (a0 + a1) / 2, b0 - .5], [(a0 + a1) / 2, b1 - .7, (a0 + a1) / 2, b1 + .5]];
    for (const [x, z, ox, oz] of ends) if (!inWalk(ox, oz) && ox > CW && oz < Z1 && oz > Z0 && ox < X1 && !doors.some(([dx, dz]) => Math.hypot(dx - x, dz - z) < 2.6)) bigPlant(st, x, z);
  });
  // room walls: each room owns its 4 walls, inset so neighbours never overlap.
  // Walls that face the camera (south, west) are low cut-aways; north/east are full height.
  for (const r of fr) {
    if (r.type === 'hall') continue;
    const wc = r.wallColor || WALL_COLORS[r.type], t = .1, GAP = 1.9;
    const gap = side => side === r.face ? [[side === 's' || side === 'n' ? r.doorX : r.doorZ, GAP]] : [];
    const H = side => (side === 's' || side === 'w') ? .9 : 2.3;
    if (r.z0 > Z0) wallGaps(st, 'x', r.z0 + t, r.x0, r.x1, gap('n'), H('n'), wc);
    if (r.z1 < Z1) wallGaps(st, 'x', r.z1 - t, r.x0, r.x1, gap('s'), H('s'), wc);
    if (r.x0 > X0) wallGaps(st, 'z', r.x0 + t, r.z0 + .2, r.z1 - .2, gap('w'), H('w'), wc);
    if (r.x1 < X1) wallGaps(st, 'z', r.x1 - t, r.z0 + .2, r.z1 - .2, gap('e'), H('e'), wc);
    // electrical box on the corridor side (the IT crew repairs it after an outage)
    { const tx = -r.nz, tz = r.nx, bx = r.doorX - tx * 1.4 + r.nx * .15, bz = r.doorZ - tz * 1.4 + r.nz * .15;
      const bb = B(st, Math.abs(tx) > .5 ? .45 : .14, .6, Math.abs(tz) > .5 ? .45 : .14, '#9aa3ad', bx, .5, bz); B(st, .12, .12, .12, '#f5c400', bx + r.nx * .08, .9, bz + r.nz * .08, 0, { cs: false });
      r.box = { x: r.doorX - tx * 1.4 + r.nx * .75, z: r.doorZ - tz * 1.4 + r.nz * .75, ry: Math.atan2(-r.nx, -r.nz) }; }
    // door plaque on the corridor side
    const tx = -r.nz, tz = r.nx, px = r.doorX + tx * 1.35 + r.nx * .13, pz = r.doorZ + tz * 1.35 + r.nz * .13;
    const label = r.type === 'restroom' ? '🚻 WC' : r.type === 'office' ? r.num : TYPES[r.type].icon + ' ' + r.num;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(.8, .34), new THREE.MeshBasicMaterial({ map: textTex(label, { bg: r.type === 'restroom' ? '#1d3557' : '#8a4b2a', color: '#ffe8b0', font: 'bold 64px Segoe UI', w: 256, h: 112, radius: 10 }) }));
    plate.position.set(px, .62, pz); plate.rotation.y = Math.atan2(r.nx, r.nz); plate.userData.dyn = true; g.add(plate);
  }
  // core: elevator
  const steel = { metalness: .6, roughness: .3 };
  const ED = EZ + 2.9;   // elevator door line
  B(st, 4.6, 3.2, .2, '#8d99ae', EX, 0, Z0 + .3);
  wall(st, EX - 2.4, Z0 + .3, EX - 2.4, ED, 3.2, '#aab4c3', '#8d99ae'); wall(st, EX + 2.4, Z0 + .3, EX + 2.4, ED, 3.2, '#aab4c3', '#8d99ae');
  wallGaps(st, 'x', ED, EX - 2.4, EX + 2.4, [[EX - 1.2, 1.5], [EX + 1.2, 1.5]], 3.2, '#aab4c3', '#8d99ae');
  B(st, .12, 3.2, ED - Z0 - .4, '#8d99ae', EX, 0, (Z0 + .3 + ED) / 2);   // two shafts side by side
  for (const sx of [-1.2, 1.2]) { B(st, 1.7, .12, .08, '#c7ced8', EX + sx, 2.2, ED + .14, 0, { m: steel }); B(st, .22, .14, .05, '#ffb703', EX + sx, 2.45, ED + .16); }
  // stairs
  { const lx = f % 2 ? EX - 1.0 : EX - 2.15;   // two lanes, alternating per floor, so the landing above is always free
    for (let i = 0; i < 9; i++) B(st, 1.1, (i + 1) * FH / 9, .5, '#d8d2c8', lx, 0, -2.15 + i * .5);
    wall(st, lx + .6, -2.4, lx + .6, 2.2, 1.1, '#aab4c3', '#8d99ae'); if (f % 2) wall(st, lx - .6, -2.4, lx - .6, 2.2, 1.1, '#aab4c3', '#8d99ae'); }
  // exterior walls
  const ext = '#efe3cc', cap = '#e8a33d';
  wall(st, X0, Z0, X1, Z0, 3.3, ext, cap); wall(st, X1, Z0, X1, Z1, 3.3, ext, cap);
  for (let x = CW + 1.5; x < X1 - 1; x += 3.2) B(st, 2.2, 1.5, .06, '#8fd3ff', x, 1.1, Z0 + .12, 0, { cs: false, m: { roughness: .1 } });
  for (let z = Z0 + 1.6; z < Z1 - 1; z += 3.2) B(st, .06, 1.5, 2.2, '#8fd3ff', X1 - .12, 1.1, z, 0, { cs: false, m: { roughness: .1 } });
  navSet(f, 'st', boxesOf(st, f * FH));
  bake(st);
  const tall = new THREE.Group(), short = new THREE.Group(); g.add(tall, short);
  const sGaps = f === 0 ? [[ENT_X, 2.4]] : [];
  wallGaps(tall, 'x', Z1, X0, X1, sGaps, 3.3, ext, cap); wall(tall, X0, Z0, X0, Z1, 3.3, ext, cap);
  for (let x = X0 + 1.6; x < X1; x += 3.2) if (!(f === 0 && Math.abs(x - ENT_X) < 2.4)) B(tall, 2.4, 1.6, .08, '#8fd3ff', x, 1.0, Z1 + .1, 0, { cs: false, m: { roughness: .1, metalness: .2 } });
  for (let z = Z0 + 1.6; z < Z1; z += 3.2) B(tall, .08, 1.6, 2.4, '#8fd3ff', X0 - .1, 1.0, z, 0, { cs: false, m: { roughness: .1, metalness: .2 } });
  B(tall, X1 - X0 + .6, .3, .35, '#9c8b75', 0, 3.2, Z1 + .1); B(tall, .35, .3, Z1 - Z0 + .6, '#9c8b75', X0 - .1, 3.2, 0);
  for (let x = X0; x <= X1; x += 6.4) B(tall, .35, 3.3, .35, '#d6c8b2', x, 0, Z1 + .15);
  navSet(f, 'tall', boxesOf(tall, f * FH));
  bake(tall);
  wallGaps(short, 'x', Z1, X0, X1, sGaps, .5, ext, cap); wall(short, X0, Z0, X0, Z1, .5, ext, cap); bake(short);
  F.tall = tall; F.short = short;
  if (f === 0) {
    const ent = new THREE.Group(); g.add(ent);
    B(ent, 4, .18, 2, '#24304c', ENT_X, 2.9, Z1 + 1); for (const dx of [-1.8, 1.8]) CY(ent, .07, 2.9, '#24304c', ENT_X + dx, 0, Z1 + 1.8);
    B(ent, 2.2, .02, 1.5, '#7a2f2f', ENT_X, .02, Z1 + .9);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .55), new THREE.MeshBasicMaterial({ map: textTex('CHILL CORP TOWER', { color: '#fff', font: 'bold 64px Segoe UI' }), transparent: true }));
    sign.position.set(ENT_X, 3.18, Z1 + 2.02); ent.add(sign);
    navSet(f, 'ent', boxesOf(ent, f * FH));
    F.tall.add(ent);
  }
  for (const r of fr) buildRoom(r);
}
export const roof = new THREE.Group();
export function buildBuilding() {
  navInit(X0, Z0, X1, Z1, NF);
  for (let f = 0; f < NF; f++) navRooms(f, ROOMS.filter(r => r.f === f && !['lobby', 'hall'].includes(r.type)).map(r => [r.x0, r.z0, r.x1, r.z1]));
  for (let f = 0; f < NF; f++) buildFloor(f);
  scene.add(roof);
  B(roof, X1 - X0 + .6, .3, Z1 - Z0 + .6, '#b9b2a6', 0, -.3, 0);
  plane(roof, X0 + .2, Z0 + .2, X1 - .2, Z1 - .2, .01, TEX.grid, 3, '#c9c4bb');
  for (const [a, b, c, d] of [[X0, Z0, X1, Z0], [X0, Z1, X1, Z1], [X0, Z0, X0, Z1], [X1, Z0, X1, Z1]]) wall(roof, a, b, c, d, .7, '#e9dfcf');
  for (const [x, z] of [[-12, -10], [-8, -10], [-4, -10]]) { B(roof, 2.4, 1.2, 2, '#aeb6bf', x, 0, z); CY(roof, .7, .08, '#555', x, 1.2, z); }
  CY(roof, 4, .05, '#4a4f57', 22, 0, 8); const hl = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: textTex('H', { w: 256, h: 256, font: 'bold 200px Segoe UI', color: '#fff' }), transparent: true })); hl.position.set(22, .07, 8); roof.add(hl);
  B(roof, 5, 2.6, 6.4, '#aab4c3', EX, 0, EZ);
  const rs = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.4), new THREE.MeshBasicMaterial({ map: textTex('★ CHILL CORP ★', { color: '#ffd166', bg: '#24304c', font: 'bold 80px Segoe UI', radius: 20 }) }));
  rs.position.set(0, 2.2, Z1 - .2); roof.add(rs); B(roof, .25, 1.2, .25, '#333', -5, 0, Z1 - .35); B(roof, .25, 1.2, .25, '#333', 5, 0, Z1 - .35);
  roof.userData.solar = new THREE.Group(); roof.add(roof.userData.solar);
  for (let i = 0; i < 12; i++) { const p = B(roof.userData.solar, 2.6, .08, 1.6, '#1d3557', -2 + (i % 4) * 3, .8, -12 + Math.floor(i / 4) * 2.4, 0, { m: { metalness: .5, roughness: .3 } }); p.rotation.x = -.35; B(roof.userData.solar, .1, .8, .1, '#888', -2 + (i % 4) * 3, 0, -12 + Math.floor(i / 4) * 2.4); }
}
export function updateBuilding(t, pw) {
  for (const r of ROOMS) if (r.level > 0 && floors[r.f].g.visible) for (const fn of r.anim) fn(t, pw);
}
