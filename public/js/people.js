// People: human models (male/female, many builds), navigation, employees, NPC staff, pets, thought bubbles.
import { THREE, scene, cam, B, CY, SP, CAP, mesh, mat, geo, rnd, pick, hash, lerpAngle, S, hourNow } from './core.js';
import { BUS_STOP, BUS_DOOR, busState, CARTS } from './world.js';
import { preloadChars, charModel, CHAR_NAMES } from './models.js';
await preloadChars([...CHAR_NAMES.m, ...CHAR_NAMES.f].map(n => 'character-' + n).concat(['character-worker', 'character-soldier']));
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
function driveChar(C, M) {   // copy our procedural rig angles onto the Kenney bones
  { const sit = Math.max(0, Math.min(1, -M.body.position.y / .3)) * (Math.abs(M.body.rotation.x) < .3 ? 1 : 0); C.o.position.y = C.y0 + sit * (M.P.hip.position.y - C.hip); }
  const P = M.P, set = (k, x, y, z) => { const B = C.B[k]; if (!B) return; _q.setFromEuler(_e.set(x, y, z)); B.b.quaternion.copy(B.q).multiply(_q); };
  set('leg-left', P.thigh[0].rotation.x + P.knee[0].rotation.x * .35, 0, 0); set('leg-right', P.thigh[1].rotation.x + P.knee[1].rotation.x * .35, 0, 0);
  set('torso', P.spine.rotation.x, P.spine.rotation.y, 0); set('head', P.head.rotation.x, P.head.rotation.y, 0);
  set('arm-left', P.sh[0].rotation.x + P.el[0].rotation.x * .5, 0, P.sh[0].rotation.z); set('arm-right', P.sh[1].rotation.x + P.el[1].rotation.x * .5, 0, P.sh[1].rotation.z);
}
import { FH, ROOMS, spots, coreRooms, floors, DEPTS, state as bstate, ENT_X, EX, EZ, Z0, Z1, CW, X1, K, corrPoint, CORR } from './building.js';
import { navPath, isFree, wallHit, inWall } from './nav.js';
import { iconURL } from './procs.js';

export const people = new Set();
export const pickables = [];
const SKIN = ['#ffe0c4', '#f7d0ae', '#eac096', '#e0ac69', '#c68642', '#a86b3c', '#8d5524', '#5c3a21', '#f5cfa6'];
const HAIR = ['#1c1410', '#2b1d14', '#3b2516', '#4a2f1f', '#6b4423', '#8a5a2b', '#b07a3c', '#d9b26a', '#e8d6a8', '#a33b2b', '#111111'];
const PANTS = ['#2f3a52', '#3d3d3d', '#4b3b2a', '#1f2937', '#6b7280', '#283b6b', '#3f5f8a', '#c2a878', '#556b4a', '#7b6d8d', '#1d3557'];
const TOPS = ['#ffffff', '#f1f1f1', '#e63946', '#457b9d', '#2a9d8f', '#e9c46a', '#f4a261', '#264653', '#8ecae6', '#ffb4a2', '#b5838d', '#6d6875', '#90be6d', '#f8edeb', '#3a5a40', '#ffd6a5', '#cdb4db', '#a2d2ff', '#222831', '#9a8c98'];
const SHOES = ['#1b1b1b', '#3b2a1e', '#ffffff', '#6b4226', '#2b2d42', '#c1121f'];

// ---------------- sprites (bubbles / labels) ----------------
function canvasSprite(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.renderOrder = 30;
  s.userData = { c, ctx, t }; return s;
}
function drawBubble(s, icon, text) {
  const { ctx, t, c } = s.userData; ctx.clearRect(0, 0, c.width, c.height);
  if (!icon && !text) { s.visible = false; return; }
  s.visible = true;
  ctx.font = 'bold 26px Segoe UI';
  const tw = text ? Math.min(300, ctx.measureText(text).width) : 0;
  const w = text ? tw + (icon ? 70 : 34) : 76, h = 70, x = c.width / 2 - w / 2, y = 6;
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#4a90d9'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 34); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(c.width / 2 - 8, y + h + 12, 7, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(c.width / 2 - 16, y + h + 26, 4, 0, 7); ctx.fill(); ctx.stroke();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  if (icon) { ctx.font = '40px Segoe UI Emoji, Segoe UI'; ctx.fillText(icon, x + 16, y + h / 2 + 2); }
  if (text) { ctx.font = 'bold 26px Segoe UI'; ctx.fillStyle = '#1f2a44'; ctx.fillText(text, x + (icon ? 66 : 18), y + h / 2 + 2, 300); }
  t.needsUpdate = true;
}
function drawLabel(s, text, bg) {
  let { ctx, t, c } = s.userData;
  ctx.font = 'bold 28px Segoe UI'; const need = Math.max(256, Math.ceil((ctx.measureText(text).width + 40) / 32) * 32);
  if (need !== c.width) {   // grow the canvas (and the sprite) instead of squashing long names
    c.width = need; t.dispose(); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; s.material.map = t; s.material.needsUpdate = true; s.userData.t = t;
    s.scale.x = s.scale.y * need / c.height; ctx.font = 'bold 28px Segoe UI';
  }
  ctx.clearRect(0, 0, c.width, c.height); const w = Math.min(c.width - 8, ctx.measureText(text).width + 26);
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(c.width / 2 - w / 2, 8, w, 44, 20); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, c.width / 2, 31); t.needsUpdate = true;
}

// ---------------- human model ----------------
export function makeLook(seed, o = {}) {
  const h = typeof seed === 'number' ? seed : hash(seed);
  let st = h >>> 0; const R = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; }; const P = a => a[Math.floor(R() * a.length)];
  const female = o.female ?? R() < .5, old = R() < .15;
  const top = o.top || (female ? P(['tee', 'shirt', 'blouse', 'sweater', 'dress', 'hoodie', 'tee', 'shirt']) : P(['tee', 'shirt', 'polo', 'hoodie', 'sweater', 'shirt', 'tee']));
  return {
    female, old, skin: P(SKIN), hair: old ? P(['#9e9e9e', '#c8c8c8', '#e6e6e6', '#6b6b6b']) : P(HAIR),
    hairStyle: female ? P(['long', 'pony', 'bob', 'bun', 'wavy', 'pixie', 'braid', 'long']) : P(['short', 'side', 'spiky', 'buzz', 'curly', 'undercut', 'afro', 'bald', 'short', 'side']),
    build: o.build ?? P(['slim', 'avg', 'avg', 'avg', 'stocky', 'chubby']), height: (female ? .9 : .96) + R() * .16,
    top, shirt: o.shirt || P(TOPS), pants: o.pants || P(PANTS), shoes: P(SHOES), skirt: female && top !== 'dress' && (o.skirt ?? R() < .3),
    jacket: o.jacket ?? R() < .15, tie: o.tie, glasses: o.glasses ?? R() < .25, beard: !female && R() < .2, stubble: !female && R() < .3,
    headphones: o.headphones, hat: o.hat, accent: o.accent || '#e63946', longSleeve: top === 'sweater' || top === 'hoodie' || (top === 'shirt' && R() < .6), lanyard: o.lanyard,
  };
}
export function buildHuman(L) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const bw = { slim: .85, avg: 1, stocky: 1.12, chubby: 1.3 }[L.build], sh = L.female ? .17 : .2;
  body.scale.setScalar(L.height);
  const P = {};
  // hips / pelvis
  const hip = P.hip = new THREE.Group(); hip.position.y = .86; body.add(hip);
  const pelvis = CAP(hip, .15 * bw * (L.female ? 1.08 : 1), .32, L.pants, 0, 0, 0); pelvis.scale.z *= .75; pelvis.rotation.z = Math.PI / 2;
  // legs
  P.thigh = []; P.knee = [];
  for (const s of [-1, 1]) {
    const th = new THREE.Group(); th.position.set(s * .095 * bw, -.02, 0); hip.add(th);
    CAP(th, .075 * Math.sqrt(bw), .46, L.pants, 0, -.2, 0);
    const kn = new THREE.Group(); kn.position.y = -.42; th.add(kn);
    CAP(kn, .062, .44, L.skirt ? L.skin : L.pants, 0, -.2, 0);
    B(kn, .11, .07, .25, L.shoes || '#2b2b2b', 0, -.47, .05); B(kn, .115, .02, .26, '#eeeeee', 0, -.475, .05, 0, { cs: false });
    P.thigh.push(th); P.knee.push(kn);
  }
  if (L.skirt) { const sk = CY(hip, .24 * bw, .36, L.pants, 0, -.32, 0, { rt: .16 * bw, seg: 14 }); sk.scale.z *= .8; }
  if (L.top === 'dress') { const sk = CY(hip, .27 * bw, .5, L.shirt, 0, -.46, 0, { rt: .17 * bw, seg: 14 }); sk.scale.z *= .8; }
  // spine / torso
  const spine = P.spine = new THREE.Group(); spine.position.y = .04; hip.add(spine);
  const torso = CY(spine, sh * bw, .5, L.shirt, 0, 0, 0, { rt: (sh + .04) * bw, seg: 14 }); torso.scale.z *= .62;
  const chest = SP(spine, 1, L.shirt, 0, .46, 0, { seg: 12 }); chest.scale.set((sh + .05) * bw, .1, (sh + .02) * bw * .65);
  if (L.female) { const b = SP(spine, 1, L.shirt, 0, .36, .07 * bw, { seg: 10 }); b.scale.set(.15 * bw, .07, .07); }
  if (bw > 1.2) { const belly = SP(spine, 1, L.shirt, 0, .14, .06, { seg: 10 }); belly.scale.set(.2, .17, .16); }
  if (L.jacket) {
    const j = CY(spine, (sh + .01) * bw, .52, '#2b2d42', 0, -.02, 0, { rt: (sh + .05) * bw, seg: 14 }); j.scale.z *= .66;
    B(spine, .1, .44, .02, L.shirt, 0, .04, .13 * bw * .66 + .03, 0, { cs: false });
  }
  const fz = (sh + .04) * bw * .62;
  if (L.top === 'hoodie') { const hood = SP(spine, 1, L.shirt, 0, .5, -.1, { seg: 10 }); hood.scale.set(.15 * bw, .09, .09); B(spine, .2 * bw, .12, .02, new THREE.Color(L.shirt).offsetHSL(0, 0, -.08).getStyle(), 0, .1, fz, 0, { cs: false }); for (const x of [-.04, .04]) B(spine, .012, .14, .012, '#eee', x, .3, fz + .01, 0, { cs: false }); }
  if (L.top === 'polo' || L.top === 'shirt' || L.top === 'blouse') { B(spine, .04, .3, .015, new THREE.Color(L.shirt).offsetHSL(0, 0, -.1).getStyle(), 0, .2, fz, 0, { cs: false }); for (let i = 0; i < 3; i++) SP(spine, .01, '#ddd', 0, .34 - i * .09, fz + .012, { seg: 4, cs: false }); }
  if (L.top === 'sweater') B(spine, (sh + .06) * bw * 2, .05, (sh + .05) * bw * 1.3, new THREE.Color(L.shirt).offsetHSL(0, 0, -.12).getStyle(), 0, -.02, 0, 0, { cs: false });
  if (L.lanyard) { B(spine, .012, .2, .01, L.lanyard, -.05, .32, fz + .012, .25, { cs: false }); B(spine, .012, .2, .01, L.lanyard, .05, .32, fz + .012, -.25, { cs: false }); B(spine, .07, .09, .012, '#fff', 0, .16, fz + .015, 0, { cs: false }); B(spine, .05, .02, .013, L.lanyard, 0, .22, fz + .016, 0, { cs: false }); }
  if (L.tie) B(spine, .05, .3, .02, L.accent, 0, .14, (sh + .04) * bw * .62 + .005, 0, { cs: false });
  B(spine, .16, .04, .1, L.jacket ? '#2b2d42' : L.shirt, 0, .52, .04, 0, { cs: false }); // collar
  // badge (accent)

  CY(spine, .05, .1, L.skin, 0, .52, 0, { seg: 8 }); // neck
  // head
  const head = P.head = new THREE.Group(); head.position.y = .72; spine.add(head);
  const hm = SP(head, 1, L.skin, 0, 0, 0, { seg: 16 }); hm.scale.set(.122, .148, .132);
  const jaw = SP(head, 1, L.skin, 0, -.06, .02, { seg: 12 }); jaw.scale.set(.1, .08, .11);
  P.eyes = [];
  for (const s of [-1, 1]) {
    const pu = SP(head, 1, '#2a1d17', s * .045, .012, .118, { seg: 8, cs: false }); pu.scale.set(.014, .02, .008); P.eyes.push(pu, pu);
    SP(head, .004, '#ffffff', s * .045 + .004, .018, .126, { seg: 4, cs: false });
    B(head, .045, .01, .01, new THREE.Color(L.hair).offsetHSL(0, 0, -.1).getStyle(), s * .046, .05, .12, s * -.12, { cs: false });
  }
  const nose = SP(head, 1, new THREE.Color(L.skin).offsetHSL(0, 0, -.04).getStyle(), 0, -.025, .128, { seg: 6, cs: false }); nose.scale.set(.016, .026, .02);
  P.mouth = B(head, .04, .009, .01, L.female ? '#b5485a' : '#8a4a40', 0, -.072, .118, 0, { cs: false });
  if (L.stubble) { const st = SP(head, 1, new THREE.Color(L.skin).lerp(new THREE.Color(L.hair), .35).getStyle(), 0, -.075, .03, { seg: 10 }); st.scale.set(.104, .06, .105); }
  for (const s of [-1, 1]) { const ear = SP(head, 1, L.skin, s * .122, 0, 0, { seg: 6 }); ear.scale.set(.018, .032, .022); }
  // hair
  const hc = L.hair, hairCap = (sy = .62, y = .03) => { const c = SP(head, 1, hc, 0, y, -.012, { seg: 14 }); c.scale.set(.13, .15 * sy + .03, .142); return c; };
  switch (L.hairStyle) {
    case 'short': hairCap(.6); B(head, .26, .05, .08, hc, 0, .1, .1, 0); break;
    case 'side': hairCap(.62); { const f = B(head, .24, .06, .1, hc, .02, .1, .1); f.rotation.z = -.25; } break;
    case 'spiky': hairCap(.55); for (let i = 0; i < 6; i++) { const sp = B(head, .06, .1, .06, hc, -.1 + i * .04, .13, .02 - (i % 2) * .05); sp.rotation.z = (i - 2.5) * .15; } break;
    case 'buzz': hairCap(.5, .02); break;
    case 'curly': for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; SP(head, .05, hc, Math.cos(a) * .1, .1 + Math.sin(i) * .02, Math.sin(a) * .1 - .02, { seg: 6 }); } SP(head, .1, hc, 0, .12, -.02, { seg: 8 }); break;
    case 'long': hairCap(.68); B(head, .29, .32, .1, hc, 0, -.13, -.09); B(head, .05, .26, .1, hc, -.13, -.08, .02); B(head, .05, .26, .1, hc, .13, -.08, .02); break;
    case 'pony': hairCap(.66); { const p = CAP(head, .045, .3, hc, 0, -.04, -.18); p.rotation.x = .5; } SP(head, .04, L.accent, 0, .05, -.15, { seg: 6 }); break;
    case 'bob': hairCap(.7); B(head, .3, .2, .26, hc, 0, -.06, -.02).scale.z = .25; B(head, .05, .18, .16, hc, -.14, -.05, .03); B(head, .05, .18, .16, hc, .14, -.05, .03); break;
    case 'bun': hairCap(.66); SP(head, .07, hc, 0, .17, -.07, { seg: 8 }); break;
    case 'wavy': hairCap(.7); for (let i = 0; i < 7; i++) { const w = SP(head, .065, hc, (i - 3) * .045, -.1 - Math.abs(i - 3) * .01, -.09, { seg: 6 }); w.scale.y *= 2.2; } break;
    case 'pixie': hairCap(.62); { const f = SP(head, 1, hc, .03, .08, .07, { seg: 8 }); f.scale.set(.1, .05, .07); } break;
    case 'braid': hairCap(.68); for (let i = 0; i < 5; i++) SP(head, .04 - i * .004, hc, .08, -.06 - i * .07, -.08, { seg: 6 }); break;
    case 'undercut': hairCap(.45, 0); { const t = SP(head, 1, hc, 0, .1, .02, { seg: 10 }); t.scale.set(.1, .06, .13); } break;
    case 'afro': for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; SP(head, .08, hc, Math.cos(a) * .12, .08 + Math.sin(i * 1.7) * .04, Math.sin(a) * .11 - .03, { seg: 6 }); } SP(head, .15, hc, 0, .13, -.02, { seg: 10 }); break;
    case 'bald': break;
  }
  if (L.beard) { const b = SP(head, 1, L.hair, 0, -.085, .055, { seg: 8 }); b.scale.set(.1, .065, .08); }
  if (L.glasses) { for (const s of [-1, 1]) { const gl = new THREE.Mesh(geo('ring', () => new THREE.TorusGeometry(1, .14, 6, 14)), mat('#222')); gl.scale.setScalar(.026); gl.position.set(s * .045, .012, .13); head.add(gl); } B(head, .025, .006, .006, '#222', 0, .015, .132, 0, { cs: false }); }
  if (L.headphones) { const hp = new THREE.Mesh(geo('torusHalf', () => new THREE.TorusGeometry(.15, .018, 6, 16, Math.PI)), mat('#222')); hp.position.y = .02; head.add(hp); for (const s of [-1, 1]) { const c = CY(head, .045, .04, L.accent, s * .15, 0, 0, { seg: 10 }); c.rotation.z = Math.PI / 2; } }
  if (L.hat === 'guard') { CY(head, .155, .07, '#1d2a4d', 0, .1, 0, { seg: 14 }); B(head, .2, .02, .12, '#111', 0, .1, .13); SP(head, .025, '#ffd166', 0, .15, .15, { seg: 6 }); }
  if (L.hat === 'cap') { CY(head, .15, .06, L.accent, 0, .09, 0, { seg: 14 }); B(head, .2, .02, .13, L.accent, 0, .09, .13); }
  if (L.hat === 'hard') { const hh = SP(head, 1, '#ffc300', 0, .06, 0, { seg: 12 }); hh.scale.set(.165, .1, .17); B(head, .36, .02, .36, '#ffc300', 0, .06, .02); }
  // arms
  P.sh = []; P.el = []; P.hand = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * (sh + .06) * bw, .44, 0); spine.add(a);
    CAP(a, .052 * Math.sqrt(bw), .32, L.jacket ? '#2b2d42' : L.shirt, 0, -.14, 0);
    const el = new THREE.Group(); el.position.y = -.29; a.add(el);
    CAP(el, .045, .3, L.jacket ? '#2b2d42' : (L.longSleeve ? L.shirt : L.skin), 0, -.13, 0);
    const hand = SP(el, 1, L.skin, 0, -.29, .01, { seg: 8 }); hand.scale.set(.04, .05, .035);
    if (L.longSleeve && !L.jacket) CY(el, .05, .04, new THREE.Color(L.shirt).offsetHSL(0, 0, -.1).getStyle(), 0, -.27, 0, { seg: 8 });
    const hg = new THREE.Group(); hg.position.set(0, -.3, .03); el.add(hg);
    P.sh.push(a); P.el.push(el); P.hand.push(hg);
  }
  const shadow = new THREE.Mesh(geo('blob', () => new THREE.CircleGeometry(.32, 16)), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .2, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .03; root.add(shadow);
  root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  root.scale.setScalar(K);
  return { root, body, P, shadow, bw };
}
// pose: all joint targets, smoothed
const INVIS = new THREE.MeshBasicMaterial({ visible: false });
const POSE0 = () => ({ y: 0, x: 0, lie: 0, spine: 0, spineY: 0, th: [0, 0], kn: [0, 0], shx: [0, 0], shz: [0, 0], el: [0, 0], hx: 0, hy: 0, eye: 1 });
function applyPose(M, p, k) {
  const P = M.P, L = (o, key, v) => o[key] += (v - o[key]) * k;
  L(M.body.position, 'y', p.y); L(M.body.position, 'x', p.x); L(M.body.rotation, 'x', p.lie);
  L(P.spine.rotation, 'x', p.spine); L(P.spine.rotation, 'y', p.spineY);
  for (let i = 0; i < 2; i++) {
    L(P.thigh[i].rotation, 'x', p.th[i]); L(P.knee[i].rotation, 'x', p.kn[i]);
    L(P.sh[i].rotation, 'x', p.shx[i]); L(P.sh[i].rotation, 'z', p.shz[i] * (i ? 1 : -1)); L(P.el[i].rotation, 'x', p.el[i]);
  }
  L(P.head.rotation, 'x', p.hx); L(P.head.rotation, 'y', p.hy);
  for (let i = 0; i < P.eyes.length; i += 2) P.eyes[i].scale.y = .02 * p.eye;
}

// ---------------- navigation ----------------
export const CARS = [-1.2, 1.2].map(sx => { const g = new THREE.Group(), c = '#9aa5b5';
  B(g, 2.1, .1, 2.5, '#6b7280', 0, 0, 0); B(g, .07, 2.5, 2.5, c, -1.05, 0, 0); B(g, .07, 2.5, 2.5, c, 1.05, 0, 0); B(g, 2.1, 2.5, .07, '#b8c1cd', 0, 0, -1.25);
  B(g, 2.1, .08, 2.5, '#e5e9f0', 0, 2.5, 0); B(g, 1.2, .03, .4, '#fffbe6', 0, 2.47, 0); B(g, .9, .05, .05, '#c7ced8', 0, 1, -1.2);
  g.position.set(EX + sx, 0, EZ); g.userData.sx = sx; scene.add(g); return g; });
const laneX = f => f % 2 ? EX - 1.0 : EX - 2.15, ST_LO = -2.55, ST_HI = 1.6;   // stairwell: bottom (z) on floor f, top lands on floor f+1
const ENT_OUT = [{ x: BUS_STOP.x, z: BUS_STOP.z }, { x: ENT_X, z: Z1 + 4 }, { x: ENT_X, z: Z1 + .6 }];
// ---- rails: people walk the corridor centre-lines, enter and leave rooms only through their door ----
const RAILS = CORR.map(list => (list || []).map(([x0, z0, x1, z1]) => { const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1);
  return bx - ax >= bz - az ? { h: true, c: (az + bz) / 2, a: ax, b: bx } : { h: false, c: (ax + bx) / 2, a: az, b: bz }; }));
const railPt = (L, t) => L.h ? { x: t, z: L.c } : { x: L.c, z: t };
const railT = (L, x, z) => Math.max(L.a, Math.min(L.b, L.h ? x : z));
const railD = (L, x, z) => { const q = railPt(L, railT(L, x, z)); return Math.hypot(q.x - x, q.z - z); };
const railGraph = [];
function graphOf(f) {
  if (railGraph[f]) return railGraph[f];
  const Ls = RAILS[f] || [], stops = Ls.map(L => [L.a, L.b]);   // positions along each rail where you can switch
  for (let i = 0; i < Ls.length; i++) for (let j = i + 1; j < Ls.length; j++) {
    const A = Ls[i], Bq = Ls[j], T = 1.7;
    if (A.h !== Bq.h) { const H = A.h ? A : Bq, V = A.h ? Bq : A, hi = A.h ? i : j, vi = A.h ? j : i;
      if (V.c >= H.a - T && V.c <= H.b + T && H.c >= V.a - T && H.c <= V.b + T) { stops[hi].push(Math.max(H.a, Math.min(H.b, V.c))); stops[vi].push(Math.max(V.a, Math.min(V.b, H.c))); (H.links ||= []).push([V, H.c, V.c]); } }
    else if (Math.abs(A.c - Bq.c) < 1.6 && A.a <= Bq.b + T && Bq.a <= A.b + T) { const m = A.b < Bq.a ? (A.b + Bq.a) / 2 : Bq.b < A.a ? (Bq.b + A.a) / 2 : Math.max(A.a, Bq.a); stops[i].push(Math.max(A.a, Math.min(A.b, m))); stops[j].push(Math.max(Bq.a, Math.min(Bq.b, m))); }
  }
  return railGraph[f] = { Ls, stops };
}
/** corridor route between two corridor points along the centre-lines (Dijkstra over rail stops) */
function railRoute(f, S, T) {
  const { Ls, stops } = graphOf(f); if (!Ls.length) return null;
  const near = P => { let best = -1, bd = 1e9; Ls.forEach((L, i) => { const d = railD(L, P.x, P.z); if (d < bd) { bd = d; best = i; } }); return bd < 6 ? best : -1; };
  const si = near(S), ti = near(T); if (si < 0 || ti < 0) return null;
  const nodes = [], key = new Map(), add = (i, t) => { const k = i + ':' + t.toFixed(2); if (!key.has(k)) { key.set(k, nodes.length); nodes.push({ i, t, p: railPt(Ls[i], t) }); } return key.get(k); };
  const sN = add(si, railT(Ls[si], S.x, S.z)), tN = add(ti, railT(Ls[ti], T.x, T.z));
  stops.forEach((ts, i) => ts.forEach(t => add(i, t)));
  const adj = nodes.map(() => []), link = (a, b) => { const d = Math.hypot(nodes[a].p.x - nodes[b].p.x, nodes[a].p.z - nodes[b].p.z); adj[a].push([b, d]); adj[b].push([a, d]); };
  Ls.forEach((L, i) => { const on = nodes.map((n, k) => [n, k]).filter(([n]) => n.i === i).sort((a, b) => a[0].t - b[0].t); for (let k = 1; k < on.length; k++) link(on[k - 1][1], on[k][1]); });
  for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) if (nodes[a].i !== nodes[b].i && Math.hypot(nodes[a].p.x - nodes[b].p.x, nodes[a].p.z - nodes[b].p.z) < 2.6) link(a, b);   // rail switches
  const dist = nodes.map(() => 1e9), prev = nodes.map(() => -1), done = nodes.map(() => false); dist[sN] = 0;
  for (;;) { let u = -1; for (let k = 0; k < nodes.length; k++) if (!done[k] && (u < 0 || dist[k] < dist[u])) u = k; if (u < 0 || dist[u] >= 1e9) break; if (u === tN) break; done[u] = true; for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; } }
  if (dist[tN] >= 1e9) return null;
  const out = []; for (let k = tN; k >= 0; k = prev[k]) out.push(nodes[k].p); out.reverse();
  return out.filter((q, k) => !k || Math.hypot(q.x - out[k - 1].x, q.z - out[k - 1].z) > .3);
}
const LOBBY = ROOMS.find(r => r.type === 'lobby');
function roomAt(f, x, z) {
  if (f === 0 && z > Z1 - .2 && LOBBY) return LOBBY;   // the street side comes in through the lobby
  return ROOMS.find(r => r.f === f && r.type !== 'hall' && x > r.x0 + .05 && x < r.x1 - .05 && z > r.z0 + .05 && z < r.z1 - .05) || null;
}
const doorOut = r => ({ x: r.doorX + r.nx * 1.1, z: r.doorZ + r.nz * 1.1 });
function navTo(pts, f, from, x, z) {
  const push = list => { for (const p of list) pts.push({ x: p.x, z: p.z, f }); };
  const ra = roomAt(f, from.x, from.z), rb = roomAt(f, x, z);
  if ((ra && ra === rb) || (!ra && !rb && !railRoute(f, from, { x, z }))) { push(navPath(f, from.x, from.z, x, z)); return { x, z }; }
  let cur = from;
  if (ra) { push(navPath(f, cur.x, cur.z, ra.innerX, ra.innerZ)); const o = doorOut(ra); push([{ x: ra.doorX, z: ra.doorZ }, o]); cur = o; }
  const goal = rb ? doorOut(rb) : { x, z };
  const rail = railRoute(f, cur, goal);
  if (rail) push([...rail, goal]); else push(navPath(f, cur.x, cur.z, goal.x, goal.z));
  if (rb) { push([{ x: rb.doorX, z: rb.doorZ }, { x: rb.innerX, z: rb.innerZ }]); push(navPath(f, rb.innerX, rb.innerZ, x, z)); }
  return { x, z };
}
export function routeBetween(from, to) {
  // from/to: {outside} | {spot} | {f,x,z} ; returns waypoints {x,z,f,ride?,end?,out?}; A* on each floor's furniture grid
  const pts = []; let f0, cur;
  if (from.outside) { f0 = 0; ENT_OUT.forEach(p => pts.push({ ...p, f: 0 })); cur = ENT_OUT[2]; }
  else if (from.spot) { const s = from.spot; f0 = s.f; pts.push({ x: s.ax, z: s.az, f: f0 }); cur = { x: s.ax, z: s.az }; }
  else { f0 = from.f; cur = { x: from.x, z: from.z }; }
  const f1 = to.outside ? 0 : to.spot ? to.spot.f : to.f;
  if (f0 !== f1 && Math.abs(f1 - f0) === 1 && Math.random() < .45) {   // one floor: often just take the stairs
    const SX = laneX(Math.min(f0, f1));
    if (f1 > f0) { navTo(pts, f0, cur, SX, ST_LO - .5); pts.push({ x: SX, z: ST_LO, f: f0 }, { x: SX, z: ST_HI, f: f1, stair: f0 }, { x: SX, z: ST_HI - .3, f: f1 }); cur = { x: SX, z: ST_HI - .3 }; }
    else { navTo(pts, f0, cur, SX, ST_HI - .3); pts.push({ x: SX, z: ST_HI, f: f0 }, { x: SX, z: ST_LO, f: f1, stair: f1 }, { x: SX, z: ST_LO - .5, f: f1 }); cur = { x: SX, z: ST_LO - .5 }; }
  } else if (f0 !== f1) {
    const car = Math.random() < .5 ? 0 : 1, cx = EX + CARS[car].userData.sx;
    navTo(pts, f0, cur, cx, EZ + 3.6);
    pts.push({ x: cx, z: EZ + 1.6, f: f0 }, { x: cx, z: EZ, f: f0 }, { x: cx, z: EZ, f: f1, ride: true, car }, { x: cx, z: EZ + 1.6, f: f1 }, { x: cx, z: EZ + 3.6, f: f1 });
    cur = { x: cx, z: EZ + 3.6 };
  }
  if (to.outside) { navTo(pts, 0, cur, ENT_X, Z1 + .6); pts.push({ x: ENT_X, z: Z1 + 4, f: 0 }, { x: BUS_STOP.x + rnd(-1, 1), z: BUS_STOP.z, f: 0, out: true }); }
  else if (to.spot) { const s = to.spot; navTo(pts, f1, cur, s.ax, s.az); pts.push({ x: s.x, z: s.z, f: f1, end: true }); }
  else { navTo(pts, f1, cur, to.x, to.z); pts[pts.length - 1].end = true; }
  return pts;
}
// chat circles: idle people gather in small groups
const circles = [];
function randomOpenPoint(f) {
  const rooms = ROOMS.filter(r => r.f === f && r.level > 0 && (r.type === 'hall' || r.type === 'lobby' || r.type === 'cafe' || r.type === 'canteen' || r.type === 'petpark'));
  for (let k = 0; k < 20; k++) {
    let x, z;
    if (rooms.length && Math.random() < .6) { const r = pick(rooms); x = r.cx + rnd(-r.W / 2 + 2, r.W / 2 - 2) * (r.face === 's' || r.face === 'n' ? 1 : 0) + rnd(-r.D / 2 + 2, r.D / 2 - 2) * (r.face === 's' || r.face === 'n' ? 0 : 1); z = r.cz + (r.face === 's' || r.face === 'n' ? rnd(-r.D / 2 + 2, r.D / 2 - 2) : rnd(-r.W / 2 + 2, r.W / 2 - 2)); }
    else if (rooms.length) { const r = pick(rooms); x = r.cx + rnd(-1, 1); z = r.cz + rnd(-1, 1); } else return null;
    let ok = true; for (let a = 0; a < 6 && ok; a++) ok = isFree(f, x + Math.cos(a) * 1.1, z + Math.sin(a) * 1.1);
    if (ok && isFree(f, x, z)) return { x, z };
  }
  return null;
}
export const coColor = k => new THREE.Color().setHSL((hash(String(k)) % 360) / 360, .62, .5).getStyle();
class Walker {
  constructor() { this.path = []; this.f = 0; this.t = Math.random() * 100; this.spot = null; this.outside = true; this.seated = false; }
  where() { return this.outside ? { outside: true } : this.spot && this.seated ? { spot: this.spot } : this.spot && !this.path.length ? { spot: this.spot } : { f: this.f, x: this.g.position.x, z: this.g.position.z }; }
  goSpot(s) {
    if (s && !s._wallOk) { s._wallOk = true;
      if (wallHit(s.f, s.ax, s.az, s.x, s.z, -.01) || inWall(s.f, s.ax, s.az)) { const fx = 2 * s.x - s.ax, fz = 2 * s.z - s.az;
        if (!wallHit(s.f, fx, fz, s.x, s.z, -.01) && !inWall(s.f, fx, fz)) { s.ax = fx; s.az = fz; } else { s.dead = true; s.owner = null; return this.goPoint(s.f, s.x, s.z); } } }
    const from = this.where();
    if (this.spot && this.spot !== s && this.spot.owner === this && !this.spot.keepOwner) this.spot.owner = null;
    if (s) s.owner = this;
    this.path = routeBetween(this.path.length && !this.outside ? { f: this.f, x: this.g.position.x, z: this.g.position.z } : from, { spot: s });
    this.spot = s; this.seated = false; this.outside = false;
  }
  goPoint(f, x, z) {
    const from = this.path.length && !this.outside ? { f: this.f, x: this.g.position.x, z: this.g.position.z } : this.where();
    if (this.spot && this.spot.owner === this && !this.spot.keepOwner) this.spot.owner = null;
    this.path = routeBetween(from, { f, x, z }); this.spot = null; this.seated = false; this.outside = false;
  }
  goOutside() {
    const from = this.path.length && !this.outside ? { f: this.f, x: this.g.position.x, z: this.g.position.z } : this.where();
    if (this.spot && this.spot.owner === this) this.spot.owner = null;
    this.path = routeBetween(from, { outside: true }); this.spot = null; this.seated = false; this.leavingOut = true;
  }
  move(dt, speed) {
    const g = this.g; let walking = false, riding = false;
    if (this.path.length) {
      const wp = this.path[0];
      const ty = wp.f * FH + (wp.end ? (this.spot?.y || 0) : 0) + (wp.f === 0 && g.position.z > Z1 + .3 ? -.25 : 0);
      if (wp.ride) {
        riding = true; const C = CARS[wp.car ?? 0], cy = C.position.y - g.position.y, U = C.userData;
        if (U.who && U.who !== this && (U.who.gone || !U.who.path?.[0]?.ride)) U.who = null;   // stale lock
        if (U.who && U.who !== this) { const o = U.who; if (Math.abs(o.g.position.y - g.position.y) < .05 && o.path[0].f === wp.f) { g.position.y = o.g.position.y; } return { walking: false, riding }; }   // wait, or ride along to the same floor
        U.who = this;
        if (Math.abs(cy) > .05) { C.position.y += Math.sign(-cy) * Math.min(Math.abs(cy), 5 * dt); return { walking: false, riding }; }   // car comes to fetch you first
        const dy = ty - g.position.y;
        g.position.y += Math.sign(dy) * Math.min(Math.abs(dy), 3 * dt); C.position.y = g.position.y;
        if (Math.abs(dy) < .01) { this.path.shift(); this.f = wp.f; if (U.who === this) U.who = null; }
      } else {
        const dx = wp.x - g.position.x, dz = wp.z - g.position.z, d = Math.hypot(dx, dz), sp = speed * dt;
        if (wp.stair != null) g.position.y = (wp.stair + Math.max(0, Math.min(1, (ST_LO - g.position.z) / (ST_LO - ST_HI)))) * FH; else g.position.y += (ty - g.position.y) * Math.min(1, dt * 10);
        if (d <= sp) { g.position.x = wp.x; g.position.z = wp.z; this.path.shift(); this.f = wp.f; if (wp.out) { this.waitBus = true; this.path = []; } else if (wp.board) this.gone = true; else if (wp.snack && this.snack) { this.snack.phase = 'buy'; this.snack.until = this.t + rnd(5, 9); dispatchEvent(new CustomEvent('cart-buy', { detail: { c: this.snack.c, who: this } })); } }
        else {
          const nx = g.position.x + dx / d * sp, nz = g.position.z + dz / d * sp;
          const rad = wp.end ? -.01 : .14; if (!wp.ride && wp.stair == null && !(this.path[1]?.stair != null) && wallHit(wp.f, g.position.x, g.position.z, nx, nz, rad) && !inWall(wp.f, g.position.x, g.position.z, rad)) {
            const lastLeg = (() => { let j = 0; while (j + 1 < this.path.length && this.path[j + 1].f === wp.f && !this.path[j + 1].ride && !this.path[j].end && !this.path[j].out && !this.path[j].board) j++; return j; })();
            const goal = this.path[lastLeg], leg = (!this._wallT || this.t > this._wallT) ? navPath(wp.f, g.position.x, g.position.z, goal.x, goal.z) : [];
            this._wallT = this.t + .5;
            if (leg.length && !wallHit(wp.f, g.position.x, g.position.z, leg[0].x, leg[0].z, rad)) { const L2 = leg.map(q => ({ x: q.x, z: q.z, f: wp.f })); Object.assign(L2[L2.length - 1], goal, { x: L2[L2.length - 1].x, z: L2[L2.length - 1].z }); this.path.splice(0, lastLeg + 1, ...L2); }
            else { this.path = []; if (this.spot && this.spot.owner === this) this.spot.owner = null; this.spot = null; this.seated = false; this.actUntil = 0; }
            return { walking: false, riding: false };
          }
          if (!this._replanT || this.t > this._replanT) {
            const lastLeg = (() => { let j = 0; while (j + 1 < this.path.length && this.path[j + 1].f === wp.f && !this.path[j + 1].ride && !this.path[j].end && !this.path[j].out && !this.path[j].board) j++; return j; })();
            const goal = this.path[lastLeg], nearGoal = Math.hypot(goal.x - nx, goal.z - nz) < 1.3;
            if (!nearGoal && isFree(wp.f, g.position.x, g.position.z) && !isFree(wp.f, nx, nz)) {
              this._replanT = this.t + .6;
              const leg = navPath(wp.f, g.position.x, g.position.z, goal.x, goal.z).map(q => ({ x: q.x, z: q.z, f: wp.f }));
              if (leg.length) { Object.assign(leg[leg.length - 1], goal, { x: leg[leg.length - 1].x, z: leg[leg.length - 1].z }); this.path.splice(0, lastLeg + 1, ...leg); return { walking: true, riding: false }; } else { this.path = []; return { walking: false, riding: false }; }
            }
          }
          g.position.x = nx; g.position.z = nz; g.rotation.y = lerpAngle(g.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 12)); walking = true; }
      }
      if (!this.path.length && this.spot) this.seated = true;
    } else if (this.spot) { this.g.rotation.y = lerpAngle(this.g.rotation.y, this.spot.ry, Math.min(1, dt * 8)); this.seated = true; }
    return { walking, riding };
  }
  floorNow() { return Math.max(0, Math.min(3, Math.round(this.g.position.y / FH - .3))); }
}

// ---------------- activities ----------------
export const ACT = {
  desk: { icon: '💻', go: '💼' }, eat: { icon: '🍜', go: '🍔' }, coffee: { icon: '☕', go: '☕' }, arcade: { icon: '🕹️', go: '🕹️' },
  dance: { icon: '💃', go: '🎶' }, console: { icon: '🎮', go: '🎮' }, run: { icon: '🏃', go: '💪' }, bike: { icon: '🚴', go: '💪' },
  lift: { icon: '🏋️', go: '💪' }, yoga: { icon: '🧘', go: '🧘' }, meeting: { icon: '🗣️', go: '📋' }, sing: { icon: '🎤', go: '🎤' },
  cheer: { icon: '🎵', go: '🎤' }, movie: { icon: '🍿', go: '🎬' }, sleep: { icon: '💤', go: '😪' }, sauna: { icon: '🧖', go: '♨️' },
  massage: { icon: '💆', go: '💆' }, bench: { icon: '🌳', go: '🌳' }, petplay: { icon: '🐶', go: '🐾' }, read: { icon: '📖', go: '📚' },
  toilet: { icon: '🚽', go: '🚽' }, water: { icon: '💧', go: '💧' }, vend: { icon: '🥤', go: '🥤' }, wait: { icon: '📱', go: '🛋️' },
  pet: { icon: '❤️', go: '🐾' }, walk: { icon: '🚶', go: '🚶' }, guard: { icon: '👮', go: '👮' },
  brew: { icon: '☕', go: '☕' }, print: { icon: '🖨️', go: '📄' }, wash: { icon: '🧼', go: '🧼' }, chat: { icon: '💬', go: '💬' },
};
const SPA = {
  sauna: [['🥵', '💦', '♨️', '🧖'], ['Nóng quá trời', 'Thải độc thôi~', 'Ra mồ hôi rồi', 'Thêm nước vào đá đi', 'Đã ghê', '']],
  massage: [['💆', '😌', '✨', '😴'], ['Mạnh tay chút nữa', 'Ui da… đã quá', 'Hết mỏi vai rồi', 'Cho ngủ luôn ở đây', '']],
  toilet: [['📱', '🚽', '🎮'], ['Lướt Tiktok tí', 'Đợi chút…', '']],
  wash: [['🧼', '💧'], ['Rửa tay sạch sẽ', '']],
};
// mood-tagged small talk: [emoji, line]
const TALK = [
  // vui
  ['😄', 'Hôm nay trời đẹp ghê'], ['🥳', 'Tui vừa được tăng lương!'], ['😆', 'Tối qua xem phim cười muốn xỉu'], ['🤩', 'Cuối tuần đi Đà Lạt nè'],
  ['😂', 'Con mèo nhà tui biết mở tủ lạnh rồi'], ['🙌', 'Fix xong bug 3 ngày!'], ['😋', 'Trưa nay ăn bún bò không?'], ['🎉', 'Sinh nhật sếp, có bánh kem đó'],
  ['😎', 'Code tui chạy phát ăn ngay'], ['🥰', 'Crush rep tin nhắn rồi!!'], ['🤭', 'Biết gì chưa, phòng bên có đôi mới đó'],
  // buồn / mệt
  ['😢', 'Hôm qua mất ví trên xe buýt'], ['😮‍💨', 'Thứ hai dài như cả tuần'], ['🥲', 'Lương về rồi lương đi'], ['😴', 'Tối qua thức tới 3 giờ'],
  ['😞', 'Bị reject PR lần thứ 4'], ['🤧', 'Điều hoà lạnh quá, cảm luôn rồi'], ['💔', 'Chia tay rồi… thôi làm việc'], ['🫠', 'Não tui tan chảy rồi'],
  // giận / bực
  ['😤', 'Ai lấy cái cốc của tui vậy?!'], ['😡', 'Máy in lại kẹt giấy!'], ['🙄', 'Họp mà không có agenda'], ['💢', 'Wifi lag như rùa'],
  ['😠', 'Ai để đồ ăn trong tủ lạnh 2 tuần rồi?'], ['🤬', 'Merge conflict 200 dòng…'],
  // lo lắng / bất ngờ
  ['😰', 'Mai demo mà chưa xong gì'], ['😱', 'Lỡ xoá nhầm database test!'], ['😬', 'Sếp gọi riêng… lo quá'], ['😮', 'Ủa ai đậu xe trước cổng vậy?'],
  ['🫣', 'Quên tắt mic lúc họp…'], ['🤯', 'Requirement đổi lần thứ 7'], ['😳', 'Gửi nhầm meme vào group công ty'],
  // chuyện kể
  ['📖', 'Hồi đó tui suýt làm ca sĩ đó'], ['🐶', 'Chó nhà tui ăn mất cái tai nghe'], ['🚕', 'Sáng nay tài xế chở nhầm sang quận 7'], ['👻', 'Tầng 4 tối có tiếng gõ phím…'],
  ['🎣', 'Chủ nhật đi câu được con cá to bằng tay'], ['🍜', 'Quán phở đầu hẻm đóng cửa rồi, buồn ghê'], ['✈️', 'Tết này về quê ăn bánh chưng'],
  ['🎮', 'Tối qua leo rank lên Kim Cương'], ['👶', 'Đứa nhỏ nhà tui mới biết đi'], ['🌧️', 'Mưa ngập tới đầu gối luôn'],
  // tám chuyện / hằng ngày
  ['☕', 'Cà phê sữa đá chân ái'], ['🤔', 'Trưa nay ăn gì đây ta?'], ['📱', 'Điện thoại còn 2% pin'], ['🛒', 'Sale 12.12 hết tiền rồi'],
  ['🏃', 'Mai tui bắt đầu chạy bộ (lần thứ 10)'], ['💸', 'Còn 9 ngày nữa mới có lương'], ['📺', 'Phim mới ra hay lắm, xem chưa?'], ['🧘', 'Thở đều… bình tĩnh…'],
  ['🌱', 'Cái cây trên bàn tui ra lá mới'], ['💬', 'Ê kể nghe chuyện này nè'], ['👀', 'Hóng hớt chút thôi'], ['🍵', 'Uống trà cho tỉnh'],
];
const PHRASES = {
  crunch: ['Còn 5 phút nữa!!', 'Ai hiểu cảm giác này 😭', 'Cafe thứ 4 rồi', 'Đừng ai gọi tui', 'Deadline dí quá!', 'Đang render…', 'Cứu tôi với 😭', 'Cố lên!!!', 'Còn 99%…', 'Không kịp mất!'],
  work: ['Tập trung nào 💪', 'Sắp xong rồi', 'Viết test đã', 'Uống nước cái', 'Review code giùm nha', 'Ticket này dễ', 'Ơ sao chạy được?', 'Commit thôi', 'Code chạy rồi!', 'Văn phòng xịn ghê', 'Hôm nay ổn áp', 'Họp xong rồi làm', 'Tăng lương đi sếp'],
  idle: ['Ngồi đợi task mới…', 'Lướt tin tức chút', 'Ai cần giúp không?', 'Rảnh quá trời', 'Đi chơi thôi!', 'Ai rủ cà phê?', 'Chill chút', 'Hết việc rồi~'],
  hot: ['Nóng quá 🥵', 'Bật điều hoà đi!'], dark: ['Ai tắt điện vậy?!', 'Tối thui 😱'],
};
// pose per activity
function actPose(p, act, t, o) {
  const s = Math.sin;
  const sit = (low = false) => { p.th = [-1.5, -1.5]; p.kn = [1.45, 1.45]; p.y = low ? -.46 : -.38; };
  switch (act) {
    case 'desk': case 'desksleep': {
      sit(); const f = o.crunch ? 28 : 10, a = o.crunch ? .12 : .06;
      p.shx = [-.55 + s(t * f) * a, -.55 + s(t * f + 2) * a]; p.el = [-1.1, -1.1]; p.shz = [.1, .1]; p.spine = o.crunch ? .18 : .05;
      p.hx = o.crunch ? .2 + s(t * 7) * .05 : .08; p.hy = o.crunch ? s(t * 2.6) * .3 : s(t * .5) * .1;
      if (act === 'desksleep') { p.spine = .55; p.hx = .4; p.shx = [-1.3, -1.3]; p.el = [-1.6, -1.6]; p.eye = .1; }
      break; }
    case 'eat': sit(); p.shx = [-.5, -.9 - Math.max(0, s(t * 3)) * .6]; p.el = [-1.2, -1.6]; p.hx = .12; break;
    case 'coffee': if (o.stool) { p.y = 0; } else sit(); p.shx = [-.2, -.7 + s(t * .8) * .25]; p.el = [0, -1.8]; p.hy = s(t * .4) * .3; break;
    case 'wait': case 'bench': case 'cheer': case 'movie': case 'console': case 'read': {
      sit(act === 'read' || act === 'console' || act === 'cheer');
      if (act === 'console') { p.shx = [-.6, -.6]; p.el = [-1.1 + s(t * 11) * .08, -1.1 + s(t * 13) * .08]; p.shz = [.25, .25]; p.hx = .1; }
      if (act === 'read') { p.shx = [-.5, -.5]; p.el = [-1.3, -1.3]; p.shz = [.3, .3]; p.hx = .3; }
      if (act === 'wait') { p.shx = [-.2, -.7]; p.el = [0, -1.6]; p.hx = .35; }
      if (act === 'cheer') { const c = Math.max(0, s(t * 4)); p.shx = [-2.6 * c, -2.6 * c]; p.spineY = s(t * 2) * .15; }
      if (act === 'movie') { p.shx = [-.3, -.8]; p.el = [0, -1.6 + Math.max(0, s(t * 1.5)) * -.6]; p.spine = -.1; }
      if (o.sleepy) { p.eye = .1; p.hx = .4; }
      break; }
    case 'arcade': p.shx = [-.8, -.8]; p.el = [-.6, -.6]; p.shz = [s(t * 17) * .12, s(t * 15) * .15]; p.hx = .05; break;
    case 'dance': { const q = s(t * 6); p.th = [Math.max(0, q) * -.9, Math.max(0, -q) * -.9]; p.kn = [Math.max(0, q) * 1.2, Math.max(0, -q) * 1.2]; p.shx = [-1.2 + q, -1.2 - q]; p.shz = [.6, .6]; p.y = Math.abs(q) * .05; p.spineY = q * .3; break; }
    case 'run': { const q = s(t * 13); p.th = [q * .8, -q * .8]; p.kn = [Math.max(0, -q) * 1.4, Math.max(0, q) * 1.4]; p.shx = [-q * .9, q * .9]; p.el = [-1.4, -1.4]; p.y = Math.abs(q) * .06; p.spine = .1; break; }
    case 'bike': { sit(); const q = s(t * 8); p.th = [-1.2 + q * .35, -1.2 - q * .35]; p.kn = [1.5 - q * .4, 1.5 + q * .4]; p.shx = [-1, -1]; p.el = [-.3, -.3]; p.spine = .35; p.y = -.3; break; }
    case 'lift': { const q = Math.abs(s(t * 2)); p.shx = [-3 + q * 1.4, -3 + q * 1.4]; p.el = [-q * 1.8, -q * 1.8]; p.shz = [.3, .3]; p.th = [-.2, -.2]; p.kn = [.4, .4]; p.y = -.04; break; }
    case 'yoga': { const ph = Math.floor(t / 6) % 3; if (ph === 0) { p.shx = [-3.1, -3.1]; } else if (ph === 1) { p.th = [0, -1.6]; p.kn = [0, 0]; p.shz = [1.4, 1.4]; p.y = 0; } else { sit(true); p.y = -.78; p.th = [-1.5, -1.5]; p.kn = [2.4, 2.4]; p.shx = [-.3, -.3]; p.eye = .15; } break; }
    case 'meeting': sit(); p.shx = [-.5, -.9 + s(t * 3.5) * .4]; p.el = [-.9, -.9]; p.shz = [.1, .2 + s(t * 2.5) * .3]; p.hy = s(t * 1.3) * .4; break;
    case 'sing': { p.shx = [-.3, -1.6]; p.el = [0, -1.6]; p.spineY = s(t * 2) * .2; p.x = s(t * 2) * .05; p.hx = -.15; const c = Math.max(0, s(t * 3)); p.shz = [c * .8, 0]; break; }
    case 'sleep': p.lie = -Math.PI / 2; p.y = .22; p.eye = .05; p.shz = [.1, .1]; break;
    case 'massage': {   // face down, body pressed in rhythm, arms dangling, now and then a happy wriggle
      const k = Math.max(0, s(t * 5)), w = s(t * .35) > .9;
      p.lie = -Math.PI / 2; p.y = .22 - k * .025; p.eye = .05; p.shx = [-3 + s(t * 1.1) * .1, -3 - s(t * 1.1) * .1]; p.el = [-.4, -.4]; p.shz = [.25, .25];
      p.spineY = w ? s(t * 9) * .12 : 0; p.th = [s(t * .7) * .1, -s(t * .7) * .1]; p.kn = w ? [.6 + s(t * 6) * .5, .6 - s(t * 6) * .5] : [.1, .1]; break; }
    case 'sauna': {   // three moves in turn: fan the face, wipe the brow, lean back with arms up
      sit(); const ph = Math.floor(t / 5 + (o.seed || 0)) % 3; p.eye = .3; p.spine = -.15; p.hx = -.2;
      if (ph === 0) { p.shx = [-.2, -1.6]; p.el = [-.5, -1.4 + s(t * 14) * .25]; p.shz = [0, -.3 + s(t * 14) * .15]; }
      else if (ph === 1) { p.shx = [-.2, -2.2]; p.el = [-.5, -1.9]; p.shz = [0, .3 + s(t * 3) * .35]; p.hx = .1; }
      else { p.shx = [-2.9, -2.9]; p.el = [-.6, -.6]; p.spine = -.3; p.hx = -.4; p.eye = .05; }
      break; }
    case 'petplay': case 'pet': { p.th = [-1.6, -.4]; p.kn = [2.2, 1.9]; p.y = -.42; p.spine = .4; p.shx = [-.8, -1 + s(t * 4) * .3]; p.el = [-.2, -.2]; break; }
    case 'toilet': sit(); p.hx = .3; p.shx = [-.4, -.4]; p.el = [-1.2, -1.2]; break;
    case 'snack': { const b = Math.max(0, s(t * 1.3)); p.shx = [-.5, -.4 - b * 1.5]; p.el = [-1.5, -.4 - b * 1.3]; p.hx = .05 - b * .1; p.hy = s(t * .5) * .4; if (s(t * .23) > .9) { p.spine = -.15; p.hx = -.3; } break; }
    case 'water': case 'vend': p.shx = [-.2, -.7 + s(t * .8) * .25]; p.el = [0, -1.8]; break;
    case 'brew': p.shx = [-1 + s(t * 2) * .06, -1.15]; p.el = [-.5, -.7 + Math.max(0, s(t * 2.5)) * .3]; p.hx = .25; p.spine = .08; break;
    case 'print': p.shx = [-.95, -.8 + s(t * 1.6) * .2]; p.el = [-.6, -.5]; p.hx = .35; p.spine = .12; break;
    case 'wash': p.shx = [-.85, -.85]; p.el = [-.8 + s(t * 9) * .18, -.8 - s(t * 9) * .18]; p.shz = [-.15, -.15]; p.hx = .35; p.spine = .15; break;
    case 'chat': { const lg = s(t * .37) > .85; p.shx = [-.1, -.35 + s(t * 2.3) * .35]; p.el = [-.15, -1 + s(t * 3.1) * .4]; p.shz = [.05, .15 + s(t * 1.7) * .15]; p.hy = s(t * .6) * .35; p.spineY = s(t * .4) * .1; if (lg) { p.spine = -.12; p.hx = -.25; p.shx[0] = -.6; p.el[0] = -1.4; } break; }
    case 'guard': p.shx = [.15, .15]; p.el = [-.2, -.2]; p.shz = [.15, .15]; p.hy = s(t * .3) * .6; break;
    case 'mop': p.shx = [-.6 + s(t * 3) * .3, -.8 + s(t * 3) * .3]; p.el = [-.8, -.6]; p.spine = .25; p.spineY = s(t * 3) * .25; break;
    default: break;
  }
}
function walkPose(p, t, f) {
  const q = Math.sin(t * f);
  p.th = [q * .55, -q * .55]; p.kn = [Math.max(0, -q) * .9 + .1, Math.max(0, q) * .9 + .1]; p.shx = [-q * .5, q * .5]; p.el = [-.3, -.3]; p.y = Math.abs(q) * .03; p.spine = .03;
}
function propFor(act) {
  return { snack: 'cup', sauna: 'fan', toilet: 'phone', brew: 'cup', print: 'paper', coffee: 'cup', water: 'cup', vend: 'can', eat: 'chop', read: 'book', console: 'pad', sing: 'mic', lift: 'dumb', movie: 'pop', wait: 'phone', mop: 'mop', guard: 'radio' }[act] || null;
}
function setProp(hand, kind) {
  hand.clear(); if (!kind) return;
  if (kind === 'cup') { CY(hand, .04, .1, '#fff', 0, -.04, .02, { seg: 8, cs: false }); CY(hand, .036, .01, '#5b3a1e', 0, .06, .02, { seg: 8, cs: false }); }
  if (kind === 'fan') { B(hand, .2, .14, .01, pick(['#e63946', '#ffd166', '#2a9d8f']), 0, .04, .08, 0, { cs: false }); B(hand, .02, .1, .01, '#8b5e3c', 0, -.04, .04, 0, { cs: false }); }
  if (kind === 'phone') B(hand, .07, .13, .012, '#222', 0, 0, .05, 0, { cs: false });
  if (kind === 'can') CY(hand, .035, .11, '#e63946', 0, -.04, .02, { seg: 8, cs: false });
  if (kind === 'chop') { B(hand, .01, .01, .22, '#c49a6c', .015, 0, .08, 0, { cs: false }); B(hand, .01, .01, .22, '#c49a6c', -.015, 0, .08, 0, { cs: false }); }
  if (kind === 'book') B(hand, .22, .16, .03, pick(['#e63946', '#457b9d', '#2a9d8f']), -.1, 0, .06, 0, { cs: false });
  if (kind === 'pad') B(hand, .16, .04, .09, '#222', -.08, 0, .04, 0, { cs: false });
  if (kind === 'mic') { CY(hand, .015, .14, '#222', 0, -.02, .02, { seg: 6, cs: false }); SP(hand, .03, '#888', 0, .13, .02, { seg: 6, cs: false }); }
  if (kind === 'dumb') { B(hand, .03, .03, .26, '#555', 0, 0, 0, 0, { cs: false }); for (const z of [-.13, .13]) CY(hand, .05, .04, '#222', 0, -.02, z, { seg: 8, cs: false }).rotation.x = Math.PI / 2; }
  if (kind === 'pop') B(hand, .08, .1, .08, '#e63946', 0, -.03, .03, 0, { cs: false });
  if (kind === 'phone') B(hand, .06, .1, .015, '#111', 0, 0, .04, 0, { cs: false });
  if (kind === 'paper') B(hand, .21, .005, .28, '#ffffff', 0, 0, .1, 0, { cs: false });
  if (kind === 'radio') B(hand, .05, .1, .03, '#222', 0, 0, .03, 0, { cs: false });
  if (kind === 'mop') { CY(hand, .012, 1.2, '#9c6644', 0, -.9, .05, { seg: 6, cs: false }); B(hand, .3, .05, .12, '#4dabf7', 0, -.95, .05, 0, { cs: false }); }
}

// ---------------- base person (shared by employees & staff) ----------------
class Person extends Walker {
  constructor(look, labelBg) {
    super();
    this.look = look; this.M = buildHuman(look); this.g = this.M.root; scene.add(this.g);
    { const h = hash(JSON.stringify(look)), nm = look.hat === 'guard' ? 'soldier' : look.hat === 'hard' ? 'worker' : (look.female ? CHAR_NAMES.f : CHAR_NAMES.m)[h % (look.female ? 6 : 7)];
      const C = charModel('character-' + nm, 1.32 * look.height);
      if (C) { this.C = C; C.y0 = C.o.position.y; this.M.body.add(C.o); this.M.body.children.forEach(o => { if (o !== C.o) o.traverse(m => { if (m.isMesh) m.material = INVIS; }); }); } }
    this.bubble = canvasSprite(420, 100); this.bubble.scale.set(3.2 / K, .77 / K, 1); this.bubble.position.y = 2.45; this.bubble.center.set(.5, 0); this.g.add(this.bubble); this.bubble.visible = false;
    this.label = canvasSprite(256, 60); this.label.scale.set(1.7 / K, .4 / K, 1); this.label.position.y = 2.1; this.g.add(this.label);
    this.pose = POSE0(); this._prop = null; this._b = '';
    for (const m of [this.M.P.spine]) m.traverse(o => { if (o.isMesh) { o.userData.person = this; pickables.push(o); } });
    people.add(this);
  }
  say(icon, text = '', dur = 4) { const k = icon + '|' + text; if (k === this._b) { this.bubbleUntil = Math.max(this.bubbleUntil || 0, this.t + dur); return; } if (this.t < (this._sayLock || 0) && dur < 6) return; this._sayLock = this.t + 4; if (k !== this._b) { drawBubble(this.bubble, icon, text); this._b = k; } this.bubbleUntil = this.t + dur; }
  animate(dt, act, walking, riding, opt = {}) {
    // LOD: hidden people skip posing entirely; far ones re-pose a few times a second
    this._lodAcc = (this._lodAcc || 0) + dt;
    if (this.bubbleUntil && this.t > this.bubbleUntil) { this.bubbleUntil = 0; this._b = ''; drawBubble(this.bubble, '', ''); }
    if (!this.g.visible && this._posed) return;
    const step = 0;
    if (this._lodAcc < step) return;
    dt = this._lodAcc; this._lodAcc = 0; this._posed = true;
    const p = POSE0();
    if (walking) walkPose(p, this.t, opt.fast ? 13 : 9); else if (!riding && act) actPose(p, act, this.t, opt);
    applyPose(this.M, p, Math.min(1, dt * 10)); if (this.C) driveChar(this.C, this.M);
    const prop = walking ? (opt.carry || null) : propFor(act);
    if (prop !== this._prop) { this._prop = prop; setProp(this.M.P.hand[1], prop); }
    const lie = p.lie !== 0, low = p.y < -.2;
    const av = this.avatar ? .75 : 0;
    this.bubble.position.y = (lie ? 1.4 : low ? 2.05 : 2.4) + av;
    this.label.position.y = lie ? 1.2 : low ? 1.75 : 2.1;
    if (this.avatar) this.avatar.position.y = (lie ? 1.3 : low ? 1.95 : 2.3) + (this.label.visible ? .35 : 0);
    this.M.shadow.visible = !riding && !lie;
  }
  dispose() {
    this.leaveChat?.();
    scene.remove(this.g); people.delete(this);
    for (let i = pickables.length - 1; i >= 0; i--) if (pickables[i].userData.person === this) pickables.splice(i, 1);
    if (this.spot && this.spot.owner === this) this.spot.owner = null;
  }
}

// ---------------- Employees ----------------
export class Employee extends Person {
  constructor(p, CORES) {
    const dc = coColor(p.co || p.key), h = hash(p.id);
    const accent = new THREE.Color().setHSL((h % 360) / 360, .7, .5).getStyle();
    const look = makeLook(p.id, {
      accent, lanyard: dc,
      glasses: p.cat === 'dev' ? true : undefined, headphones: p.cat === 'dev' && h % 3 === 0,
      hat: p.cat === 'system' ? 'hard' : p.cat === 'security' ? 'guard' : undefined,
      jacket: p.boss0 ? true : undefined, tie: p.boss0 || h % 4 === 0,
    });
    super(look);
    this.id = p.id; this.p = p; this.cat = p.cat; this.load = p.load; this.gpu = p.gpu || 0; this.CORES = CORES;
    this.mode = 'arrive'; this.modeSince = 0; this.actUntil = 0; this.meetUntil = 0; this.idleSince = 0;
    this.g.position.set(BUS_STOP.x + rnd(-1.5, 1.5), -.25, BUS_STOP.z);
    this.nextChat = this.t + rnd(5, 15); this.nextErrand = performance.now() + rnd(40000, 120000); this.bladder = Math.random() * .6; this.bRate = 1 / rnd(240, 600);
    this.refreshLabel();
    if ((p.age || 0) > 0 && p.age < 120) this.interview = { phase: 'go' };   // brand-new process: job interview in the lobby first
  }
  makeAvatar() {
    const sp = canvasSprite(128, 128), { ctx, c, t } = sp.userData, col = DEPTS[this.cat].color;
    const draw = img => {
      ctx.clearRect(0, 0, 128, 128);
      ctx.beginPath(); ctx.arc(64, 64, 60, 0, 7); ctx.fillStyle = col; ctx.fill();
      ctx.beginPath(); ctx.arc(64, 64, 52, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
      if (img) { ctx.save(); ctx.beginPath(); ctx.arc(64, 64, 50, 0, 7); ctx.clip(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 26, 26, 76, 76); ctx.restore(); }
      else { ctx.fillStyle = col; ctx.font = 'bold 60px Segoe UI'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((this.p.name[0] || '?').toUpperCase(), 64, 68); }
      t.needsUpdate = true;
    };
    draw(null);
    if (this.p.icon) { const img = new Image(); img.onload = () => draw(img); img.src = iconURL(this.p.key); }
    else { const k = this.p.key, on = e => { if (!this.avatar || this.gone) return removeEventListener('appcorp-icon', on); if (e.detail !== k) return;
      removeEventListener('appcorp-icon', on); const img = new Image(); img.onload = () => draw(img); img.src = iconURL(k); }; addEventListener('appcorp-icon', on); }
    sp.scale.set(.62 / K, .62 / K, 1); sp.position.y = 2.3; this.g.add(sp); this.avatar = sp;
  }
  leaveChat() { if (this.chat) { this.chat.n--; if (this.chat.n <= 0) circles.splice(circles.indexOf(this.chat), 1); this.chat = null; } }
  badge() { const a = this.p.age || 0; return a >= 6 * 3600 ? '🏅' : a >= 3600 ? '⭐' : '🌱'; }
  refreshLabel() { this._badge = this.badge(); drawLabel(this.label, (this.p.boss0 ? '👔 ' : '') + this._badge + ' ' + this.p.name, new THREE.Color(coColor(this.p.co || this.p.key)).multiplyScalar(.7).getStyle()); }
  update(p) {
    const wasMgr = !!this.p.boss0; this.p = p; this.load = this.load * .5 + p.load * .5; this.gpu = this.gpu * .5 + (p.gpu || 0) * .5; this.leaving = false;
    if (!!p.boss0 !== wasMgr || this.badge() !== this._badge) this.refreshLabel();
  }
  get busy() { const c = this.load * this.CORES / 100; return Math.max(c, this.gpu / 25); }
  wanted(now, env) {
    if (this.leaving) return 'leave';
    if (env.blackout || this.inDark) return 'dark';
    if (this.rushUntil > now) return 'crunch';
    if (this.meetUntil > now) return 'meeting';
    const b = this.busy;
    if (this.load >= 25 || b >= 1.2 || this.gpu >= 40) return 'crunch';
    const h = hourNow();
    if (this.coBusy && b < 1.2 && !this.breakOk) return 'work';   // the app is busy: everyone at their computer
    if (b < 1.2 && ((h >= 11.5 && h < 12.5) || (h >= 10 && h < 10.25) || (h >= 15 && h < 15.25))) return 'idle';   // lunch & coffee breaks
    if ((this.stress ?? 0) > 85 && b < 1.2) return 'idle';   // burnt out: needs a break
    if (env.bossAway && b < .6 && (hash(this.id) + Math.floor(now / 60000)) % 3 !== 0) return 'idle';   // boss away: slacking
    if (b >= .1 || this.coBusy) return 'work';
    return 'idle';
  }
  think(now, env) {
    if (this.fireDuty) {   // fire! flee (own company) or help put it out
      const r = this.fireDuty.room;
      if (this.mode !== 'fire') { this.mode = 'fire'; this.modeSince = now; this.leaveChat(); this.chain = null; this.errand = null; this.wcAt = 0;
        if (this.fireDuty.flee) { const q = corrPoint(r.f); this.goPoint(r.f, q.x, q.z); this.say('😱', pick(['Cháy! Chạy mau!', 'Máy nóng quá cháy rồi!', 'Cứu với!']), 4); }
        else { this.goPoint(r.f, r.doorX - r.nx * .8, r.doorZ - r.nz * .8); this.say('🧯', pick(['Cháy! Dập lửa!', 'Mang bình cứu hoả!', 'Nước đâu!!']), 4); } }
      else if (!this.fireDuty.flee && this.seated !== true && !this.path.length && Math.random() < .02) this.say('🧯', '', 1.5);
      return;
    }
    if (this.mode === 'fire') { this.mode = 'reset'; this.modeSince = 0; }
    const want = this.wanted(now, env), busy = m => m === 'crunch' || m === 'work';
    const settled = this.seated || !this.path.length;
    // nature calls: think about it first, then go
    if (!this.wcAt && this.bladder > 1 && settled && (want === 'idle' || want === 'work') && this.spot?.act !== 'toilet') {
      this.wcAt = now + 2600; this.say('🚽', pick(['Mắc vệ sinh quá…', 'Đi WC cái đã!', 'Gấp gấp! 😣', 'Uống nhiều nước quá 😅']), 4);
    }
    if (this.wcAt && now > this.wcAt) {
      this.wcAt = 0; const s2 = this.nearest(['toilet']);
      if (s2) { this.bladder = 0; this.leaveChat(); if (want === 'work') this.errand = { then: ['wash'] }; else this.chain = ['wash']; this.goSpot(s2); this.actUntil = now + rnd(7000, 10000); return; }
    }
    if (this.errand && (want !== 'work' || (now > this.actUntil && settled))) {
      const next = want === 'work' && this.errand.then && this.nearest(this.errand.then);
      if (next) { this.goSpot(next); this.errand.then = null; this.actUntil = now + rnd(4000, 6000); this.say(ACT[next.act].go); }
      else { this.errand = null; if (busy(want) && this.desk) { this.goSpot(this.desk); this.mode = want; return; } }
      if (this.errand) return;
    }
    if (want === this.mode) {
      if (want === 'idle' && now > this.actUntil && settled) this.pickLeisure(now, env);
      else if (want === 'work' && this.desk && this.spot === this.desk && this.seated && now > this.nextErrand) {
        this.nextErrand = now + rnd(60000, 180000);
        const acts = pick([['brew'], ['water'], ['print'], ['toilet'], ['brew'], ['vend']]), s2 = this.nearest(acts);
        if (s2) { this.errand = { then: s2.act === 'toilet' ? ['wash'] : null }; this.goSpot(s2); this.actUntil = now + (s2.act === 'toilet' ? rnd(7000, 10000) : rnd(5000, 9000)); this.say(ACT[s2.act].go, s2.act === 'brew' ? pick(['Pha ly cà phê', 'Cần caffeine!', '']) : ''); }
      }
      return;
    }
    if (this.mode !== 'arrive' && now - this.modeSince < 4000 && !['leave', 'meeting', 'dark'].includes(want) && !(busy(want) && !busy(this.mode))) return;
    if (busy(want) && busy(this.mode)) { this.mode = want; return; }
    const prev = this.mode; this.mode = want; this.modeSince = now;
    this.leaveChat(); this.chain = null;
    if (want === 'leave') { this.releaseDesk(); this.goOutside(); this.say('👋', 'Về thôi!'); return; }
    if (want === 'dark') { const q = corrPoint(this.floorNow()); this.goPoint(this.floorNow(), q.x, q.z); this.say('😱', pick(PHRASES.dark)); return; }
    if (busy(want)) { if (this.desk) { this.goSpot(this.desk); this.say(want === 'crunch' ? '😤' : '💼', want === 'crunch' ? 'Vào việc!' : ''); } else { this.mode = 'idle'; this.pickLeisure(now, env); } return; }
    if (want === 'meeting') { const s = (this.meetRoom?.spots || []).find(s => s.kind === 'meet' && !s.owner && !s.dead) || spots.find(s => s.kind === 'meet' && !s.owner && !s.dead); if (s) { this.goSpot(s); this.say('📋', 'Họp nào'); } else { this.meetUntil = 0; this.mode = 'idle'; } return; }
    if (want === 'idle') { if (prev === 'arrive') this.idleSince = now; this.pickLeisure(now, env); }
  }
  nearest(acts) {
    const f = this.floorNow(), x = this.g.position.x, z = this.g.position.z;
    let best = null, bd = 1e9;
    for (const s of spots) if (acts.includes(s.act) && !s.owner && !s.dead && s.f < bstate.floorsOpen) { const d = Math.hypot(s.x - x, s.z - z) + Math.abs(s.f - f) * 40; if (d < bd) { bd = d; best = s; } }
    return best;
  }
  releaseDesk() { if (this.desk) { this.desk.owner = null; this.desk.keepOwner = false; for (const m of this.desk.screens || []) m.material.color.set('#1b2740'); this.desk = null; } }
  pickLeisure(now, env) {
    this.leaveChat();
    { const h = hourNow(); if (h > 9 && h < 19 && Math.random() < (['clear', 'partly', 'cloudy', 'overcast', 'heat', 'windy'].includes(env.wx || 'clear') ? .14 : 0)) {   // snack run to a street cart
      const c = pick(CARTS), from = this.path.length ? { f: this.f, x: this.g.position.x, z: this.g.position.z } : this.where();
      if (this.spot && this.spot.owner === this) this.spot.owner = null;
      const pts = routeBetween(from, { outside: true }); pts.pop(); pts.push({ x: c.x + rnd(-.8, .8), z: c.z - 1.3 + rnd(-.3, .3), f: 0, snack: true });
      this.path = pts; this.spot = null; this.seated = false; this.snack = { c, phase: 'go' }; this.mode = 'snack'; this.modeSince = now;
      this.say(pick(c.menu || ['🌭']), pick(['Ra mua ' + (c.name || 'đồ ăn vặt').replace(/^\S+ /, '').toLowerCase(), 'Đói quá', '']), 3); return; } }
    if (this.chain) { const s2 = this.nearest(this.chain); this.chain = null; if (s2) { this.goSpot(s2); this.walkAct = false; this.say(ACT[s2.act].go); this.actUntil = now + (s2.act === 'wash' ? rnd(4000, 6000) : rnd(25000, 50000)); return; } }
    const h = Math.floor(hourNow()), lunch = (h >= 11 && h < 13) || (h >= 18 && h < 19), late = h >= 23 || h < 6;
    const free = spots.filter(s => s.kind !== 'desk' && s.kind !== 'meet' && s.kind !== 'npc' && s.kind !== 'wash' && !s.owner && !s.dead && s !== this.spot && bstate.floorsOpen > s.f);
    const w = s => ({ eat: lunch ? 8 : .7, sleep: late ? 4 : .35, toilet: .5, massage: 2.4, sauna: 2.4, water: .6, vend: .6 }[s.act] ?? 1.2);
    const opts = free.map(s => [s, w(s)]);
    opts.push(['chat', Math.max(3, free.length * .15)]);
    const pet = env.pets.find(p => !p.petBy && p.f < bstate.floorsOpen); if (pet) opts.push([pet, 1.2]);
    let r = Math.random() * opts.reduce((a, o) => a + o[1], 0), pickd = opts[opts.length - 1][0];
    for (const [o, ww] of opts) { r -= ww; if (r <= 0) { pickd = o; break; } }
    this.petTarget = null;
    if (pickd === 'chat') {
      const f = this.floorNow();
      let c = circles.find(c => c.f === f && c.n < 5 && c.until > now + 8000);
      if (!c) { const p = randomOpenPoint(f); if (!p) { this.actUntil = now + 4000; return; } c = { f, x: p.x, z: p.z, n: 0, a: Math.random() * 6, until: now + rnd(30000, 60000) }; circles.push(c); }
      const a = c.a + c.n * 2 * Math.PI / 5; c.n++; this.chat = c;
      this.goPoint(f, c.x + Math.cos(a) * .7, c.z + Math.sin(a) * .7); this.walkAct = false; this.say('💬', Math.random() < .4 ? pick(['Ê kể nghe nè', 'Hóng chuyện~', 'Cà phê không?', 'Hôm qua xem phim chưa?']) : '');
      this.actUntil = Math.min(c.until, now + rnd(20000, 40000));
    } else if (pickd === 'walk') {
      const f = Math.floor(Math.random() * bstate.floorsOpen);
      const q = corrPoint(f); this.goPoint(f, q.x, q.z); this.walkAct = true; this.say('🚶', ''); this.actUntil = now + rnd(8000, 15000);
    } else if (pickd.isPet) {
      pickd.petBy = this; this.petTarget = pickd; this.goPoint(pickd.f, pickd.g.position.x + .6, pickd.g.position.z);
      this.say('🐾', pick(['Cún ơi!', 'Mèo ơi~', ''])); this.actUntil = now + rnd(12000, 20000);
    } else {
      this.goSpot(pickd); this.walkAct = false; this.say(ACT[pickd.act]?.go || '🙂', Math.random() < .25 ? pick(PHRASES.idle) : '');
      const A = pickd.act; if (A === 'toilet') this.bladder = 0; this.actUntil = now + (A === 'toilet' ? rnd(8000, 12000) : A === 'brew' ? rnd(6000, 9000) : A === 'print' || A === 'water' || A === 'vend' ? rnd(5000, 8000) : rnd(25000, 60000));
      this.chain = A === 'toilet' ? ['wash'] : A === 'brew' ? ['coffee'] : A === 'vend' ? ['bench', 'wait'] : A === 'sauna' && Math.random() < .5 ? ['massage'] : A === 'massage' && Math.random() < .5 ? ['water', 'vend'] : null;
    }
  }
  tick(dt, now, env) {
    if (this.mode === 'arrive' && !this.boarded) {   // waits on the shuttle bus, gets off when it stops
      busState.demand++; if (!busState.atStop) { this.hidden = true; return; }
      this.boarded = true; this.hidden = false; this.g.position.set(BUS_DOOR.x + rnd(-.4, .4), -.25, BUS_DOOR.z); this.say('🚌', '', 2);
    }
    if (this.p.hung && !this.waitBus && !this.hidden) {   // app not responding: the employee collapses, waits for the ambulance
      if (!this.faintAt) { this.faintAt = this.t; this.path = []; if (this.spot && this.spot.owner === this) this.spot.owner = null; this.spot = null; this.seated = false; this.say('😵', 'Đơ rồi… (Not responding)', 6); }
      this.animate(dt, 'sleep', false, false); this.label.visible = S.names; this.t += dt; return;
    } else if (this.faintAt) { this.faintAt = 0; this.mode = 'reset'; this.modeSince = 0; this.say('😮‍💨', 'Tỉnh lại rồi!', 3); }
    if (this.interview && !this.hidden && !this.waitBus) {   // interview at the lobby desk
      const I = this.interview, lob = ROOMS.find(r => r.type === 'lobby'); this.t += dt;
      if (I.phase === 'go') { this.goPoint(0, lob.cx + rnd(-1.5, 1.5), lob.cz + rnd(-1, 1)); I.phase = 'walk'; this.say('📝', 'Đến phỏng vấn', 3); }
      else if (I.phase === 'walk' && !this.path.length) { I.phase = 'talk'; I.until = this.t + 7; }
      else if (I.phase === 'talk') { if (Math.random() < dt * .4) this.say(pick(['🤝', '📄', '😅', '💼']), pick(['Em có 5 năm kinh nghiệm', 'Lương thoả thuận ạ', 'Em học nhanh lắm', '']), 2.5); if (this.t > I.until) { this.interview = null; this.say('🎉', 'Được nhận rồi!', 3); this.mode = 'reset'; this.modeSince = 0; } }
      const { walking } = this.move(dt, 2.6); this.animate(dt, walking ? null : 'chat', walking, false); this.label.visible = S.names; return;
    }
    if (this.waitBus) {   // at the stop: wait, board when the bus is here
      busState.demand++;
      if (busState.atStop && !this.path.length) this.path = [{ x: BUS_DOOR.x + rnd(-.3, .3), z: BUS_DOOR.z, f: 0, board: true }];
      else if (!this.path.length && Math.random() < dt * .1) this.say(pick(['🕒', '📱', '🥱']), '', 2);
      const { walking } = this.move(dt, 2.6); this.animate(dt, null, walking, false); this.label.visible = S.names; return;
    }
    if (this.snack) {   // at a street cart: order, chat, eat, then walk back in
      const S2 = this.snack; this.t += dt;
      if (S2.phase === 'buy') {
        this.g.rotation.y = lerpAngle(this.g.rotation.y, Math.atan2(S2.c.x - this.g.position.x, S2.c.z - this.g.position.z), .1);
        if (Math.random() < dt * .35) this.say(pick([...(S2.c.menu || ['🍜']), '😋', '💬']), pick([...(S2.c.lines || ['Cho 1 phần nhé!']), 'Ngon ghê', '']), 2.5);
        if (this.t > S2.until) { const c = S2.c, k = c.slots ? c.slots.indexOf(null) : -1;
          if (k >= 0) { c.slots[k] = this; S2.slot = k; const a = k / 6 * Math.PI * 2 + .4; S2.phase = 'hang'; S2.until = this.t + rnd(14, 28); this.path = [{ x: c.hx + Math.cos(a) * .85, z: c.hz + Math.sin(a) * .85, f: 0 }]; }
          else { S2.phase = 'back'; this.path = [{ x: ENT_X + rnd(-1, 1), z: Z1 + 4, f: 0 }, { x: ENT_X, z: Z1 + .6, f: 0 }]; } }
      } else if (S2.phase === 'hang') {
        if (!this.path.length) { this.g.rotation.y = lerpAngle(this.g.rotation.y, Math.atan2(S2.c.hx - this.g.position.x, S2.c.hz - this.g.position.z), .15);
          if (Math.random() < dt * .3) this.say(pick([...(S2.c.menu || ['🍢']), '😂', '😋', '💬', '🙌']), pick(['Ngon xỉu', 'Ăn xong làm tiếp', 'Sếp không biết đâu', 'Chiều nay họp gì?', 'Haha thật á?', 'Mai ăn tiếp nha', '', '']), 2.5); }
        if (this.t > S2.until) { if (S2.c.slots && S2.c.slots[S2.slot] === this) S2.c.slots[S2.slot] = null; S2.phase = 'back'; this.path = [{ x: ENT_X + rnd(-1, 1), z: Z1 + 4, f: 0 }, { x: ENT_X, z: Z1 + .6, f: 0 }]; }
      } else if (S2.phase === 'back' && !this.path.length) { this.snack = null; this.mode = 'reset'; this.modeSince = 0; }
      const { walking } = this.move(dt, 2.6); this.animate(dt, walking ? null : S2.phase === 'hang' ? 'snack' : 'chat', walking, false); this.label.visible = S.names; return;
    }
    this.t += dt; this.bladder += dt * this.bRate * (this.act === 'coffee' || this.act === 'water' ? 3 : 1); this.think(now, env);
    const crunch = this.mode === 'crunch';
    const { walking, riding } = this.move(dt, crunch ? 4.2 : this.mode === 'idle' ? 2.4 : 3);
    if (this.gone) return;
    let act = null, opt = { crunch };
    if (!walking && !riding) {
      if (this.spot && this.seated) act = this.spot === this.desk ? 'desk' : this.spot.act;
      else if (this.chat && !this.spot) { act = 'chat'; const c = this.chat; this.g.rotation.y = lerpAngle(this.g.rotation.y, Math.atan2(c.x - this.g.position.x, c.z - this.g.position.z), .15); }
      else if (this.mode === 'fire' && !this.fireDuty?.flee) { act = 'mop'; const r = this.fireDuty.room; this.g.rotation.y = lerpAngle(this.g.rotation.y, Math.atan2(r.cx - this.g.position.x, r.cz - this.g.position.z), .2); }
      else if (this.petTarget) { act = 'pet'; this.g.rotation.y = lerpAngle(this.g.rotation.y, Math.atan2(this.petTarget.g.position.x - this.g.position.x, this.petTarget.g.position.z - this.g.position.z), .2); }
    }
    if (this.petTarget && (this.mode !== 'idle' || now > this.actUntil)) { this.petTarget.petBy = null; this.petTarget = null; }
    if (act === 'sleep' || (act === 'read' && this.load < .02 && now - this.modeSince > 60000)) opt.sleepy = true;
    opt.stool = this.spot?.stool; opt.seed = this.seedN ??= Math.floor(Math.random() * 3);
    this.animate(dt, act, walking, riding, { ...opt, fast: crunch });
    // bubbles
    if (riding && !this.bubbleUntil) this.say('🛗', '', 2);
    if (this.t > this.nextChat && !walking) {
      this.nextChat = this.t + rnd(8, 18);
      if (act === 'desk') {
        if (crunch) this.say(pick(['😫', '🔥', '💦', '⏰']), Math.random() < .5 ? pick(PHRASES.crunch) : '', 4);
        else if (env.hot) this.say('🥵', pick(PHRASES.hot)); else this.say(pick(['💡', '💰', '📈', '✅', '🙂']), Math.random() < .3 ? pick(PHRASES.work) : '', 3);
      } else if (act === 'chat') this.say(...(Math.random() < .55 ? pick(TALK) : [pick(['💬', '😂', '👍', '🤔', '😄', '🙌', '😮']), pick(['Haha thật á?', 'Chuẩn luôn!', 'Trời ơi 😂', 'Tối nay đi ăn không?', 'Sếp tới kìa!', 'Deadline sao rồi?', 'Kể tiếp đi!', 'Rồi sao nữa?', 'Hả thiệt hông?', ''])]), 3.5);
      else if (SPA[act] && Math.random() < .7) this.say(pick(SPA[act][0]), pick(SPA[act][1]), 3.5);
      else if (act) this.say(ACT[act]?.icon || '🙂', act === 'pet' ? '' : Math.random() < .2 ? pick(PHRASES.idle) : '', 3);
    }
    if (crunch && act === 'desk' && !this.bubbleUntil && Math.random() < dt * .5) this.say(pick(['😫', '🔥', '💦']), '', 2);
    // desk screens
    if (this.desk && this.desk.screens) {
      const on = act === 'desk' && !env.blackout && !this.inDark;
      for (const m of this.desk.screens) {
        if (!on) m.material.color.set('#1b2740');
        else if (crunch) m.material.color.set(Math.floor(this.t * 8) % 2 ? '#ff5050' : '#ffb347');
        else if (this.gpu > 10) m.material.color.setHSL((this.t * .3) % 1, .7, .55);
        else m.material.color.setHSL(.55 + Math.sin(this.t * .8) * .05, .6, .55 + Math.sin(this.t * 3) * .05);
      }
    }
    this.label.visible = S.names;
    this.act = act; this.walking = walking;
  }
  status() {
    if (this.walking) return '🚶 đang đi';
    if (this.mode === 'dark') return '😱 mất điện';
    if (this.act === 'desk') return this.mode === 'crunch' ? '🔥 bù đầu' : '💻 làm việc';
    if (this.act === 'chat') return '💬 tán gẫu';
    if (this.act) return (ACT[this.act]?.icon || '') + ' ' + ({ brew: 'pha cà phê', print: 'in tài liệu', wash: 'rửa tay', water: 'lấy nước', vend: 'mua nước' }[this.act] || this.spot?.room?.name?.replace(/^\S+\s/, '') || '');
    return { arrive: '🚶 đang đến', leave: '👋 về nhà', idle: '🙂 rảnh' }[this.mode] || '';
  }
}

// ---------------- Small-job NPCs (processes that belong to no app) ----------------
export const ROLES = {
  guard:   { icon: '👮', name: 'Bảo vệ', color: '#22325c' },
  janitor: { icon: '🧹', name: 'Lao công', color: '#2a9d8f' },
  tech:    { icon: '🔧', name: 'Kỹ thuật', color: '#f77f00' },
  vendor:  { icon: '🌭', name: 'Bán hàng rong', color: '#e63946' },
};
export class Staff extends Person {
  constructor(role, p, cart) {
    const seed = role + '-' + (p?.id || Math.random());
    const look = role === 'guard' ? makeLook(seed, { shirt: '#22325c', top: 'shirt', pants: '#1b2238', hat: 'guard', jacket: false, tie: false, glasses: false, female: false, build: 'stocky' })
      : role === 'janitor' ? makeLook(seed, { shirt: '#2a9d8f', top: 'polo', pants: '#264653', hat: 'cap', accent: '#2a9d8f', jacket: false, tie: false })
      : role === 'tech' ? makeLook(seed, { shirt: '#f77f00', top: 'polo', pants: '#3d405b', hat: 'hard', accent: '#f77f00', jacket: false, tie: false })
      : makeLook(seed, { top: 'tee', hat: 'cap', accent: '#e63946', jacket: false, tie: false });
    super(look); this.role = role; this.p = p; this.id = p?.id; this.nextAt = 0; this.cart = cart;
    drawLabel(this.label, `${ROLES[role].icon} ${p ? p.name : ROLES[role].name}`, ROLES[role].color);
    if (role === 'vendor') { this.g.position.set(cart.x, -.25, cart.z); this.g.rotation.y = cart.ry; this.outside = true; }
    else { this.g.position.set(ENT_X + rnd(-2, 2), 0, 14); this.outside = false; }
    this.f = 0;
  }
  update(p) { this.p = p; this.leaving = false; }
  tick(dt, now, env) {
    this.t += dt;
    if (this.leaving && !this.leavingOut) { if (this.role === 'vendor') { this.gone = true; return; } this.goOutside(); }
    if (this.job && !this.leaving) {
      const r = this.job.room, b = r.box;
      if (!this.job.go) { this.job.go = true; this.goPoint(r.f, b.x, b.z); this.say('🔧', 'Đi sửa điện ' + r.name.replace(/^\S+\s/, ''), 4); }
      else if (!this.path.length && !this.job.until) { this.job.until = now + 6000; this.say('⚡', 'Đang sửa hộp điện…', 5); }
      else if (this.job.until && now > this.job.until) { this.job.done = true; this.say('✅', 'Xong!', 2); this.nextAt = now + 4000; }
      const { walking, riding } = this.move(dt, 3);
      if (!walking && !riding && this.job?.until) this.g.rotation.y = lerpAngle(this.g.rotation.y, b.ry, .2);
      this.animate(dt, walking || riding ? null : 'print', walking, riding, { carry: 'paper' }); this.label.visible = S.names; return;
    }
    if (!this.leaving && this.role !== 'vendor' && now > this.nextAt && (this.seated || !this.path.length)) {
      const open = ROOMS.filter(r => r.level > 0 && r.f < bstate.floorsOpen);
      if (this.role === 'guard') {
        const post = ROOMS.find(r => r.type === 'lobby').spots.find(s => s.act === 'guard' && (!s.owner || s.owner === this));
        if (!post || this.spot === post || Math.random() < .4) { const f = Math.floor(Math.random() * bstate.floorsOpen), q = corrPoint(f); this.goPoint(f, q.x, q.z); this.nextAt = now + 15000; this.say('🔦', 'Tuần tra', 3); }
        else { this.goSpot(post); this.nextAt = now + rnd(30000, 60000); }
      } else if (this.role === 'tech') {
        const ws = spots.filter(s => s.kind === 'npc' && !s.owner && !s.dead && s.f < bstate.floorsOpen);
        if (ws.length && Math.random() < .5) { this.goSpot(pick(ws)); this.nextAt = now + rnd(20000, 40000); this.say('☕', '', 2); }
        else { const rs = open.filter(r => r.type === 'server' || r.type === 'power'), r = rs.length ? pick(rs) : pick(open);
        this.goPoint(r.f, r.innerX, r.innerZ); } this.nextAt = now + rnd(12000, 22000); this.say('🔧', Math.random() < .4 ? pick(['Kiểm tra máy chủ', 'Thay cầu chì', 'Đi dây mạng']) : '', 3);
      } else {
        const r = pick(open), f = r.f;
        if (Math.random() < .5) { const q = corrPoint(f); this.goPoint(f, q.x, q.z); } else this.goPoint(f, r.innerX, r.innerZ);
        this.nextAt = now + rnd(9000, 16000); this.say(pick(['🧹', '🧽', '✨']), Math.random() < .3 ? 'Sàn ướt nha!' : '', 3);
      }
    }
    if (this.role === 'vendor') {
      if (now > this.nextAt) { this.nextAt = now + rnd(9000, 20000); this.say(pick(['🌭', '🥖', '🧋', '🍦']), pick(['Bánh mì nóng đây!', 'Trà sữa không?', 'Kem mát lạnh~', '']), 3); }
      this.animate(dt, 'guard', false, false); this.label.visible = S.names; return;
    }
    const { walking, riding } = this.move(dt, 2.2);
    if (this.gone) return;
    let act = null;
    if (!walking && !riding) act = this.role === 'guard' ? 'guard' : this.role === 'tech' ? 'print' : 'mop';
    this.animate(dt, act, walking, riding, { carry: this.role === 'janitor' ? 'mop' : this.role === 'tech' ? 'paper' : null });
    this.label.visible = S.names;
  }
  status() { return this.walking ? '🚶 đang đi' : ROLES[this.role].icon + ' ' + ROLES[this.role].name; }
}

// ---------------- Pets ----------------
export class Pet {
  constructor(kind, f) {
    this.kind = kind; this.f = f; this.isPet = true; this.t = Math.random() * 10; this.path = []; this.nextAt = 0;
    const g = this.g = new THREE.Group(); scene.add(g);
    const c = kind === 'dog' ? pick(['#c68642', '#f5deb3', '#3b2f2f', '#fff']) : pick(['#f4a261', '#555', '#eee', '#222']);
    const s = (kind === 'dog' ? 1 : .8) * K;
    const body = this.body = new THREE.Group(); body.scale.setScalar(s); g.add(body);
    const tor = CAP(body, .14, .55, c, 0, .32, 0); tor.rotation.x = Math.PI / 2;
    const head = this.head = new THREE.Group(); head.position.set(0, .48, .3); body.add(head);
    SP(head, .13, c, 0, 0, 0, { seg: 10 });
    if (kind === 'dog') { const sn = SP(head, 1, c, 0, -.03, .12, { seg: 8 }); sn.scale.set(.07, .06, .08); SP(head, .025, '#111', 0, -.01, .2, { seg: 6 }); for (const x of [-1, 1]) { const e = B(head, .06, .12, .03, new THREE.Color(c).multiplyScalar(.7).getStyle(), x * .1, -.02, -.02); e.rotation.z = x * .3; } }
    else for (const x of [-1, 1]) { const e = CY(head, .05, .1, c, x * .07, .08, 0, { rt: .001, seg: 4 }); }
    for (const x of [-1, 1]) SP(head, .02, '#111', x * .05, .03, .11, { seg: 6 });
    this.legs = [];
    for (const [x, z] of [[-.08, .18], [.08, .18], [-.08, -.18], [.08, -.18]]) { const l = new THREE.Group(); l.position.set(x, .26, z); body.add(l); CAP(l, .04, .26, c, 0, -.13, 0); this.legs.push(l); }
    this.tail = new THREE.Group(); this.tail.position.set(0, .38, -.28); body.add(this.tail); CAP(this.tail, .03, kind === 'cat' ? .4 : .22, c, 0, .12, 0).rotation.x = -.4;
    const pr = floors[f] ? f * FH : 0; const q0 = corrPoint(f); g.position.set(q0.x, pr, q0.z);
    this.bubble = canvasSprite(420, 100); this.bubble.scale.set(2, .48, 1); this.bubble.position.y = .8; this.bubble.center.set(.5, 0); g.add(this.bubble); this.bubble.visible = false;
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; } });
  }
  tick(dt, now) {
    this.t += dt;
    if (this.petBy) { this.path = []; if (!this.bubble.visible || Math.random() < dt * .3) drawBubble(this.bubble, '💕', ''); }
    else if (this.bubble.visible && Math.random() < dt) drawBubble(this.bubble, '', '');
    if (!this.petBy && now > this.nextAt && !this.path.length) {
      const rooms = ROOMS.filter(r => r.f === this.f && r.level > 0);
      const r = rooms.length && Math.random() < .5 ? pick(rooms) : null;
      const to = r ? { f: this.f, x: (r.innerX + r.cx) / 2, z: (r.innerZ + r.cz) / 2 } : { f: this.f, ...corrPoint(this.f) };
      this.path = routeBetween({ f: this.f, x: this.g.position.x, z: this.g.position.z }, to).filter(p => !p.ride);
      this.nextAt = now + rnd(6000, 14000);
    }
    let walking = false;
    if (this.path.length) {
      const wp = this.path[0], dx = wp.x - this.g.position.x, dz = wp.z - this.g.position.z, d = Math.hypot(dx, dz), sp = (this.kind === 'dog' ? 2.6 : 2) * dt;
      if (d <= sp) { this.g.position.x = wp.x; this.g.position.z = wp.z; this.path.shift(); }
      else { this.g.position.x += dx / d * sp; this.g.position.z += dz / d * sp; this.g.rotation.y = lerpAngle(this.g.rotation.y, Math.atan2(dx, dz), .2); walking = true; }
    }
    const q = Math.sin(this.t * 14);
    this.legs.forEach((l, i) => l.rotation.x = walking ? (i % 2 ? q : -q) * .6 : 0);
    this.tail.rotation.z = Math.sin(this.t * (this.petBy ? 18 : 6)) * .5;
    this.body.position.y = walking ? Math.abs(q) * .02 : this.petBy && this.kind === 'cat' ? -.1 : 0;
    this.head.rotation.x = this.petBy ? -.3 : 0;
  }
  floorNow() { return this.f; }
  dispose() { scene.remove(this.g); }
}
