// Game: economy (rent), power grid, build/upgrade shop, staff panel, data sync, main loop.
import { demoSnapshot } from './demo.js';
import { tauriSnapshot, iconURL } from './procs.js';
import { THREE, sun, scene, cam, controls, renderer, S, saveSettings, rnd, pick, fmt, B, CY, DEV, hourNow, hash, CLOCK, tickClock, WEEKDAYS } from './core.js';
import { FH, NF, X0, X1, Z0, Z1, ROOMS, TYPES, DEPTS, FLOOR_COST, POWER_BASE, floors, spots, pickMeshes, buildBuilding, buildRoom, roof, updateBuilding, upgradeCost, state as bstate } from './building.js';
import { mountAmbient } from './ambient.js';
import { Employee, Staff, Pet, people, pickables, ROLES, coColor, ACT, CARS } from './people.js';
import { WX, TYPES as WTYPES, set as wxSet, onChange as wxOn, weatherTick, fetchReal, locateMe, searchCity, useCity, strikes as wxStrikes } from './weather.js';
import { dayNight, updateWorld, dish, acFans, CARTS, fireTruck, busState, ambulance, ambState, storagePile } from './world.js';

const $ = id => document.getElementById(id);
const RENT = 0.35, OFFICE_MULT = [1, 1.8, 3];

// ---------------- save ----------------
const DEFG = { money: 1000, revenue: 0, floors: 1, levels: {}, t: Date.now(), rate: 0, intro: false, cos: {}, leases: {}, fakes: [], v: 2 };
let G; try { G = { ...DEFG, ...JSON.parse(localStorage.appcorpGame || '{}') }; } catch { G = { ...DEFG }; }
let DEMO = false; const APP = !!window.__TAURI__;   // desktop app: data comes from Rust, saves stay in localStorage
{ let disk = null; if (!APP) try { const r = await fetch('/api/save'); if ((r.headers.get('content-type') || '').includes('json')) disk = await r.json(); } catch {}
  if (disk && disk.v === 2 && (!G.t || disk.t > G.t)) G = { ...DEFG, ...disk };
  if (G.clock) { CLOCK.h = G.clock.h; CLOCK.day = G.clock.day; } }
G.hist ||= {};
if (G.v !== 2) { G.v = 2; G.cos = {}; G.leases = {}; G.fakes = []; }
const saveGame = () => { if (typeof resetting !== 'undefined' && resetting) return; G.t = Date.now(); G.clock = { h: CLOCK.h, day: CLOCK.day }; G.levels = Object.fromEntries(ROOMS.map(r => [r.id + ':' + r.type, r.level])); const j = JSON.stringify(G); localStorage.appcorpGame = j; if (!DEMO && !APP) fetch('/api/save', { method: 'POST', body: j, keepalive: true }).catch(() => {}); };

// ---------------- build world ----------------
buildBuilding();
bstate.floorsOpen = G.floors;
{ const moved = {}; for (const k in G.levels) { const [id, ty] = k.split(':'); if (!ROOMS.some(r => r.id === id && r.type === ty)) moved[ty] = Math.max(moved[ty] || 0, G.levels[k]); }
  for (const r of ROOMS) if (G.levels[r.id + ':' + r.type] == null && moved[r.type] != null && ['power', 'tech', 'library', 'petpark'].includes(r.type)) { G.levels[r.id + ':' + r.type] = moved[r.type]; delete moved[r.type]; } }
for (const r of ROOMS) { const L = G.levels[r.id + ':' + r.type]; if (L != null && L !== r.level && !(L === 0 && r.level > 0)) { r.level = L; buildRoom(r); } }
dish.position.set(14, 0, Z0 + 8); roof.add(dish);
for (const x of [-12, -8, -4]) { const f = new THREE.Group(); f.position.set(x, 1.3, -10); for (let k = 0; k < 3; k++) B(f, 1.2, .03, .2, '#333', 0, 0, 0, k * Math.PI / 3); roof.add(f); acFans.push(f); }

// ---------------- toasts ----------------
function toast(msg) { const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = msg; $('toasts').append(d); setTimeout(() => d.remove(), 4200); }
if (G.t && Date.now() - G.t > 60000 && G.rate > 0) {
  const secs = Math.min((Date.now() - G.t) / 1000, 4 * 3600), earn = secs * G.rate / 60 * .5;
  G.money += earn; setTimeout(() => toast(`💤 Lúc bạn vắng mặt, các công ty trả thêm <b>$${fmt(earn)}</b> tiền thuê`), 800);
}
if (!G.intro) { $('intro').style.display = 'grid'; G.intro = true; }

// ---------------- view / floors ----------------
let view = Math.min(G.floors - 1, 0);
function setView(v) {
  view = v;
  floors.forEach((F, f) => {
    const open = f < bstate.floorsOpen;
    F.g.visible = open && (v === NF || f <= v);
    const top = v !== NF && f === v; F.tall.visible = !top; F.short.visible = top;
  });
  roof.position.y = bstate.floorsOpen * FH; roof.visible = v === NF;
  const pr = ROOMS.find(r => r.type === 'power'); roof.userData.solar.visible = pr.level >= 2;
  const ty = v === NF ? FH * bstate.floorsOpen : v * FH, d = ty - controls.target.y;
  controls.target.y += d; cam.position.y += d;
  renderFloors(); renderer.shadowMap.needsUpdate = true; if (typeof visTick === 'function') visTick();
}
function renderFloors() {
  const c = Array(NF).fill(0); for (const p of people) if (!p.outside && p.floorNow) c[p.floorNow()]++;
  let h = `<button class="btn ${view === NF ? 'on' : ''}" data-v="${NF}">🏙️<small>Mái</small></button>`;
  for (let f = NF - 1; f >= 0; f--) {
    if (f < bstate.floorsOpen) h += `<button class="btn ${view === f ? 'on' : ''}" data-v="${f}">${f + 1}F<small>👤${c[f]}</small></button>`;
    else if (f === bstate.floorsOpen) h += `<button class="btn locked" data-buyfloor="${f}">🔒 ${f + 1}F<small>$${fmt(FLOOR_COST[f])}</small></button>`;
  }
  if ($('floors').dataset.h !== h) { $('floors').innerHTML = h; $('floors').dataset.h = h; } $('lvl').textContent = bstate.floorsOpen + 'F';
}
$('floors').addEventListener('click', e => {
  const b = e.target.closest('.btn'); if (!b) return;
  if (b.dataset.buyfloor) return buyFloor(+b.dataset.buyfloor);
  setView(+b.dataset.v);
});
function buyFloor(f) {
  const cost = FLOOR_COST[f];
  if (G.money < cost) return toast(`Cần $${fmt(cost)} để mở tầng ${f + 1}`);
  G.money -= cost; G.floors = bstate.floorsOpen = f + 1; saveGame(); setView(f); toast(`🎉 Đã mở <b>Tầng ${f + 1}</b>! Vào 🏗️ Xây dựng để mở phòng mới.`); refreshBuild();
}

// ---------------- rooms: buy / upgrade ----------------
function roomInfo(r) {
  const T = TYPES[r.type], L = r.level;
  const desks = r.spots.filter(s => s.kind === 'desk').length, seats = r.spots.filter(s => s.kind !== 'desk' && s.kind !== 'npc').length;
  let info = r.type === 'office' ? `${desks} bàn · giá gợi ý $${fmt(fairRent(r))}/phút` : r.type === 'power' ? `ngưỡng RAM +${L * 3}%` : r.type === 'server' ? 'Máy chủ (trang trí, ăn điện)' : `${seats} chỗ`;
  return info;
}
function upgradeRoom(r) {
  if (r.f >= bstate.floorsOpen && r.type !== 'power') return toast(`Mở Tầng ${r.f + 1} trước đã`);
  if (r.level >= 3) return;
  const cost = upgradeCost(r);
  if (G.money < cost) return toast(`Không đủ tiền: cần $${fmt(cost)}`);
  G.money -= cost; r.level++; buildRoom(r); afterRebuild(); saveGame();
  toast(r.level === 1 ? `🎉 Đã xây <b>${r.name}</b>` : `⭐ Nâng cấp <b>${r.name}</b> lên cấp ${r.level}`);
  if (r.type === 'petpark') syncPets();
  if (r.type === 'power') setView(view);
  refreshBuild(); showCard(r);
}
function afterRebuild() {
  for (const e of emps.values()) {
    if (e.desk?.dead) e.desk = null;
    if (e.spot?.dead) { e.spot = null; e.path = []; e.seated = false; e.mode = 'reset'; e.modeSince = 0; }
  }
  for (const p of people) if (p.role && p.spot?.dead) { p.spot = null; p.path = []; p.nextAt = 0; }
  assignDesks();
}
function refreshBuild() {
  if ($('buildM').style.display !== 'grid') return;
  let h = '';
  for (let f = 0; f < NF; f++) {
    const open = f < bstate.floorsOpen;
    h += `<div class="fl"><h3 style="margin:2px 0 8px;display:flex;justify-content:space-between">Tầng ${f + 1} ${open ? '' : `<button class="btn buy" data-buyfloor="${f}" ${f !== bstate.floorsOpen || G.money < FLOOR_COST[f] ? 'disabled' : ''}>🔓 Mở tầng · $${fmt(FLOOR_COST[f])}</button>`}</h3><div class="rooms">`;
    for (const r of ROOMS.filter(r => r.f === f)) {
      const cost = upgradeCost(r), can = (open || r.type === 'power') && r.level < 3 && G.money >= cost;
      h += `<div class="rc ${r.level ? '' : 'lock'}"><b>${r.name}</b><div class="stars">${'★'.repeat(r.level)}${'☆'.repeat(3 - r.level)}</div><div class="meta">${r.level ? roomInfo(r) : 'Chưa xây'}</div>
        ${r.level >= 3 ? '<span style="opacity:.7">✅ Tối đa</span>' : `<button class="btn buy" data-room="${r.id}" ${can ? '' : 'disabled'}>${r.level ? '⬆ Nâng cấp' : '🔨 Xây'} · $${fmt(cost)}</button>`}</div>`;
    }
    h += '</div></div>';
  }
  $('buildList').innerHTML = h;
}
$('buildList').addEventListener('click', e => {
  const b = e.target.closest('[data-room]'); if (b) return upgradeRoom(ROOMS.find(r => r.id === b.dataset.room));
  const f = e.target.closest('[data-buyfloor]'); if (f) buyFloor(+f.dataset.buyfloor);
});
$('buildBtn').onclick = () => { $('buildM').style.display = 'grid'; refreshBuild(); };
let cardRoom = null;
function showCard(r) {
  cardRoom = r; if (!r) { $('card').style.display = 'none'; return; }
  const cost = upgradeCost(r);
  const SZ = r.type === 'office' ? ['', '🟢 Nhỏ', '🔵 Vừa', '🟣 Lớn'][r.tier] : '';
  let lease = '';
  if (r.type === 'hq') {
    const ls = Object.values(G.leases).filter(l => l && !l.hq), inc = ls.reduce((a, l) => a + (l.price || 0), 0), cos = new Set(ls.map(l => l.co)).size;
    const offices = ROOMS.filter(q => q.type === 'office' && q.level && q.f < bstate.floorsOpen).length, amen = ROOMS.filter(q => q.level && !['office', 'hq', 'lobby', 'restroom', 'hall'].includes(q.type)).length;
    lease = `<div class="lease"><div class="ttl">🏛️ <b>Chill Corp</b> <span style="color:#d4a24c">👑 Chủ tòa nhà</span></div>
      <div class="kv"><span>🏢 Tầng đã mở</span><b>${bstate.floorsOpen}/4</b></div>
      <div class="kv"><span>💼 Văn phòng cho thuê</span><b>${ls.length}/${offices} phòng</b></div>
      <div class="kv"><span>🤝 Công ty đang thuê</span><b>${cos}</b></div>
      <div class="kv"><span>💵 Tổng tiền thuê</span><b style="color:#4ade80">$${fmt(inc)}/ph</b></div>
      <div class="kv"><span>🎡 Phòng tiện ích</span><b>${amen}</b></div>
      <div class="kv"><span>🌭 Phí hàng rong</span><b style="color:#4ade80">$${fmt(G.cartIncome || 0)}</b></div>
      <div class="kv"><span>💰 Quỹ hiện có</span><b>$${fmt(G.money)}</b></div></div>`;
  }
  if (r.type === 'office' && r.level) {
    const L = G.leases[r.id], c = L && COS.get(L.co);
    if (L) lease = `<div class="lease"><div class="ttl">${logoHTML(L.co)} <b>${c?.name || L.co}</b> <span class="stars">${starsHTML(c?.stars)}</span></div>
      <div class="kv"><span>💵 Tiền thuê</span><b style="color:#4ade80">$${fmt(L.price)}/ph${r.buff ? ' ⚡+30%' : ''}</b></div>
      <div class="kv"><span>📄 Hợp đồng</span><b>còn ${Math.max(0, (L.end || 0) - dayNow()).toFixed(1)} tháng</b></div>
      <div class="kv"><span>${satIcon(L.co)} Hài lòng</span><b>${Math.round(G.sat[L.co] ?? 60)}/100</b></div>
      <div class="kv"><span>💻 Đang làm</span><b>${r.working || 0}/${desksOf(r)} bàn${r.working ? '' : ' · không có ai nên không thu tiền'}</b></div>
      ${L?.hq ? '' : '<button class="btn" id="cardEvict">🚪 Chấm dứt</button>'}</div>`;
    else {
      const os = offers.filter(o => o.rooms.includes(r.id));
      lease = `<div class="lease"><div class="ttl">🏷️ <b>Phòng trống</b></div>` + os.map(o => offerHTML(o)).join('') + `<button class="btn buy" id="cardInvite">✉️ Mời công ty thuê</button><div id="invite"></div></div>`;
    }
  }
  $('card').style.display = 'block';
  $('card').innerHTML = `<h3><span>${r.name.replace(/ [SML]$/, '')}</span><span class="stars">${'★'.repeat(r.level)}${'☆'.repeat(3 - r.level)}</span></h3>
    <div class="tags"><span>${r.f + 1}F</span>${SZ ? `<span>${SZ}</span><span>🪑 ${desksOf(r)} bàn</span>` : ''}${r.level ? '' : '<span>Chưa xây</span>'}</div>${lease}
    <div style="display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:8px">${r.level >= 3 ? '<small style="opacity:.7">Cấp tối đa</small>' : `<button class="btn buy" id="cardBuy" ${G.money >= cost && r.f < bstate.floorsOpen ? '' : 'disabled'}>${r.level ? '⬆ Nâng cấp' : '🔨 Xây'} · $${fmt(cost)}</button>`}<button class="btn" id="cardX">✖</button></div>`;
  { const L = G.leases[r.id];
    if (L && r.type !== 'hq') {
      const list = [...emps.values()].filter(e => !e.gone && (e.desk?.room === r || (e.p.co === L.co && e.room === r)));
      const pane = document.createElement('div'); pane.className = 'empPane'; pane.style.display = 'none';
      pane.innerHTML = list.length ? list.sort((a, b) => b.p.load - a.p.load).map(e => `<div class="empRow" data-follow="${e.id}">${empDot(e)}<b>${e.p.name}</b><span>${ACT[actOf(e)]?.icon || '💻'} ${e.p.load.toFixed(1)}% · ${e.p.memMB} MB</span></div>`).join('') : '<div style="opacity:.7;padding:6px 0">Chưa có nhân viên nào trong phòng.</div>';
      const tabs = document.createElement('div'); tabs.className = 'cardTabs';
      tabs.innerHTML = `<button class="on" data-tab="info">ℹ️ Thông tin</button><button data-tab="emp">👥 Nhân viên (${list.length})</button>`;
      const info = $('card').querySelector('.lease'); info.before(tabs); info.after(pane);
      tabs.onclick = ev => { const b = ev.target.closest('[data-tab]'); if (!b) return; tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); info.style.display = b.dataset.tab === 'info' ? '' : 'none'; pane.style.display = b.dataset.tab === 'emp' ? '' : 'none'; };
      pane.onclick = ev => { const row = ev.target.closest('[data-follow]'); if (row) followPerson(emps.get(row.dataset.follow)); };
    } }
  $('cardX').onclick = () => showCard(null);
  if ($('cardBuy')) $('cardBuy').onclick = () => upgradeRoom(r);
  if ($('cardInvite')) $('cardInvite').onclick = () => inviteUI(r);
  if ($('cardEvict')) $('cardEvict').onclick = () => { const co = G.leases[r.id]?.co; endLease(r, `🚪 Bạn đã chấm dứt hợp đồng với <b>${COS.get(co)?.name || co}</b>`); if (COS.get(co)) COS.get(co).nextOffer = performance.now() + 60000; showCard(r); };
}
$('card').addEventListener('click', e => { const b = e.target.closest('[data-offer]'); if (b) { answerOffer(+b.dataset.offer, b.dataset.yes === '1'); cardRoom && showCard(cardRoom); } });

// ---------------- pets ----------------
const pets = [];
function syncPets() {
  const want = [['dog', 0], ['cat', Math.min(1, bstate.floorsOpen - 1)]];
  const pp = ROOMS.find(r => r.type === 'petpark');
  if (pp.level >= 1) want.push(['dog', 3]); if (pp.level >= 2) want.push(['cat', 3]); if (pp.level >= 3) want.push(['dog', 3], ['cat', 2]);
  while (pets.length < want.length) { const [k, f] = want[pets.length]; pets.push(new Pet(k, f)); }
}
syncPets();

// ---------------- companies (one per real app) ----------------
const COS = new Map();       // key -> company
const emps = new Map();      // company employees (one per process)
const crew = new Map();      // small-job NPCs (processes of no app)
let lastData = null, CORES = 8;
const CAT_NAMES = { app: 'Ứng dụng', dev: 'Dev', security: 'An ninh', system: 'Hệ thống', background: 'Nền' };
const FAKE_CO = ['Mèo Mập Studio', 'Bánh Mì Tech', 'Phở AI', 'Cà Phê Cloud', 'Lúa Labs', 'Bún Bò Games', 'Dừa Data', 'Sen Vàng Soft', 'Trà Đá Ventures', 'Chè Ba Màu UX'];
const FAKE_JOBS = ['Designer', 'Intern', 'Tester', 'Kế toán', 'Sales', 'PM', 'Dev', 'Marketing', 'HR', 'Data'];
const desksOf = r => r.spots.filter(s => s.kind === 'desk' && !s.dead).length;
const priceFor = (r, c) => { const need = Math.max(1, c.want - desksHave(c)), share = Math.min(1, desksOf(r) / need); return Math.max(5, Math.round(Math.min(fairRent(r), (c.inc || 1) * 60 * .35 * share) / 5) * 5); };
const fairRent = r => Math.round(Math.max(4, desksOf(r)) * 7 * [1, 1.5, 2.2][Math.max(0, r.level - 1)] * (1 + .12 * r.f));
const OWNER_KEYS = new Set(['chillcorp', 'appcorp']);
const isOwner = k => OWNER_KEYS.has(k);
const HQ = ROOMS.find(r => r.type === 'hq');
function ownerTick() {
  if (!HQ) return;
  const me = [...COS.keys()].find(isOwner) || 'chillcorp';   // the tower always belongs to Chill Corp, even before its process is seen
  for (const id in G.leases) { const L = G.leases[id]; if (L && isOwner(L.co) && id !== HQ.id) { delete G.leases[id]; const r = ROOMS.find(q => q.id === id); if (r) drawSign(r); } }
  for (const id in G.leases) if (!ROOMS.some(r => r.id === id)) delete G.leases[id];   // rooms merged into the HQ
  const L = G.leases[HQ.id];
  if (me && (!L || L.co !== me)) { G.leases[HQ.id] = { co: me, price: 0, start: dayNow(), end: 0, hq: true }; drawSign(HQ); assignDesks(); }
}
const leasesOf = co => ROOMS.filter(r => G.leases[r.id]?.co === co);
const vacantOffices = () => ROOMS.filter(r => r.type === 'office' && r.level > 0 && r.f < bstate.floorsOpen && !G.leases[r.id]);
// schedule: shift times differ a little per person; meetings differ per company and per day
const shift = id => { const h = hash(String(id)); return { in: 7.3 + (h % 100) / 100 * 1.2, out: 17.2 + ((h >> 7) % 100) / 100 * 1.1 }; };
const meetSlot = co => { const h = hash(co + ':' + CLOCK.day); if (h % 3 === 0) return null; const k = (h >> 3) % 6; return 9 + k + (k >= 2 ? 1.5 : 0); };   // ~2/3 of days, avoids lunch
const isBusy = p => p.load * CORES / 100 >= .1 || (p.gpu || 0) >= 5 || p.load >= 3;
function onDuty(p) { const h = hourNow(), s = shift(p.id); if (h >= s.in && h < s.out && CLOCK.day % 7 !== 0) return 'shift'; return isBusy(p) ? 'ot' : null; }
const logoImg = new Map();
function logoOf(co) {
  let o = logoImg.get(co); if (!o) logoImg.set(co, o = { img: null, ok: false, tried: false });
  const c = COS.get(co);
  if (!o.tried && c?.icon) { o.tried = true; const im = new Image(); im.onload = () => { o.img = im; o.ok = true; for (const r of leasesOf(co)) drawSign(r); }; im.src = iconURL(co); }
  return o;
}
// a logo that arrives after the room sign was painted: repaint those signs now
addEventListener('appcorp-icon', e => { const co = e.detail, c = COS.get(co); if (c) c.icon = true; const o = logoImg.get(co); if (o) o.tried = false; logoOf(co); });
const logoHTML = co => COS.get(co)?.icon ? `<img src="${iconURL(co)}" style="width:18px;height:18px;vertical-align:-4px;border-radius:4px">` : `<span class="dot" style="display:inline-block;background:${coColor(co)}"></span>`;
// company sign floating over every rented room
const signs = new Map();
function drawSign(r) {
  const L = G.leases[r.id]; let sp = signs.get(r.id);
  if (!L) { if (sp) { scene.remove(sp); sp.material.map.dispose(); signs.delete(r.id); } return; }
  const c = COS.get(L.co), name = L.hq ? 'Chill Corp' : c?.name || L.co, col = L.hq ? '#d4a24c' : coColor(L.co);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 150; const x = cv.getContext('2d');
  const HQS = false;   // HQ sign uses the same readable white card as every room (gold ring + crown line mark it)
  x.fillStyle = HQS ? '#1f2a44f2' : '#ffffffee'; x.beginPath(); x.roundRect(4, 4, 504, 142, 30); x.fill(); x.lineWidth = 8; x.strokeStyle = HQS ? '#d4a24c' : col; x.stroke();
  x.beginPath(); x.arc(75, 75, 52, 0, 7); x.fillStyle = col; x.fill(); x.beginPath(); x.arc(75, 75, 45, 0, 7); x.fillStyle = '#fff'; x.fill();
  const lo = logoOf(L.co);
  if (lo.ok) x.drawImage(lo.img, 43, 43, 64, 64); else { x.fillStyle = col; x.font = 'bold 56px Segoe UI'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name[0].toUpperCase(), 75, 79); }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = HQS ? '#ffd77a' : '#1d2433'; x.font = 'bold 46px Segoe UI'; x.fillText(name.length > 15 ? name.slice(0, 14) + '…' : name, 145, 70);
  x.fillStyle = L.hq ? '#b7791f' : '#16a34a'; x.font = 'bold 32px Segoe UI'; x.fillText(L.hq ? '👑 Chủ tòa nhà' : `$${fmt(L.price)}/phút · ${r.name.split(' ').pop()}`, 145, 118);
  if (G.crown === L.co) { x.font = '44px Segoe UI Emoji'; x.textAlign = 'center'; x.fillText('👑', 75, 30); x.textAlign = 'left'; }
  const base = cv, cv2 = document.createElement('canvas'); cv2.width = 512; cv2.height = 150; cv2.getContext('2d').drawImage(base, 0, 0);
  const tex = new THREE.CanvasTexture(cv2); tex.colorSpace = THREE.SRGBColorSpace;
  if (!sp) { sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); sp.renderOrder = 20; scene.add(sp); signs.set(r.id, sp); }
  else { sp.material.map.dispose(); sp.material.map = tex; }
  sp.userData = { base, cv: cv2, col, r }; sp.scale.set(5.2, 1.52, 1); sp.position.set(r.cx, r.f * FH + 3.4, r.cz);
}
const PERIM = 2 * (504 + 142) - (8 - 2 * Math.PI) * 30;
function signTick(now) {
  for (const [id, sp] of signs) {
    const L = G.leases[id]; if (!L) continue;
    L.t0 ||= now; const ph = ((now - L.t0) % 5000) / 5000;
    if (L.ph != null && ph < L.ph) {   // lap done: collect the rent of the last 5 s
      const amt = L.acc || 0; L.acc = 0; G.money += amt;
      if (sp.visible && amt > 0) cashPop(null, amt, sp.position.clone().add(new THREE.Vector3(0, 1.1, 0)));
    }
    L.ph = ph;
    if (!sp.visible) continue;
    const x = sp.userData.cv.getContext('2d'); 
    const R = ROOMS.find(q => q.id === id);
    if (!R?.working) { if (sp.userData.zz !== 1) { sp.userData.zz = 1; x.clearRect(0, 0, 512, 150); x.globalAlpha = .55; x.drawImage(sp.userData.base, 0, 0); x.globalAlpha = 1; x.font = 'bold 44px Segoe UI'; x.fillStyle = '#6c7a96'; x.textAlign = 'right'; x.fillText('💤 Zzz', 495, 62); x.textAlign = 'left'; sp.material.map.needsUpdate = true; } continue; }
    sp.userData.zz = 0; x.clearRect(0, 0, 512, 150); x.drawImage(sp.userData.base, 0, 0);
    x.beginPath(); x.roundRect(4, 4, 504, 142, 30); x.lineWidth = 9; x.strokeStyle = fires.has(id) ? '#ff4d1a' : '#22c55e'; x.lineCap = 'round';
    x.setLineDash([PERIM * ph, PERIM]); x.lineDashOffset = 0; x.stroke(); x.setLineDash([]);
    sp.material.map.needsUpdate = true;
  }
}
let signsNamed = false;
function startLease(r, co, price, months = 6) { G.leases[r.id] = { co, price, start: dayNow(), end: dayNow() + months }; drawSign(r); assignDesks(); }
function endLease(r, msg) {
  if (G.leases[r.id]?.hq) return;
  const L = G.leases[r.id]; if (!L) return; delete G.leases[r.id]; drawSign(r);
  for (const e of emps.values()) if (e.desk?.room === r) e.releaseDesk();
  if (msg) toastS(msg); saveGame();
}
const FIRE_CPU = 35, fires = new Map();
const flameMat = [new THREE.MeshBasicMaterial({ color: '#ff4d00', transparent: true, opacity: .92 }), new THREE.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: .92 })];
const smokeMat = new THREE.MeshBasicMaterial({ color: '#555', transparent: true, opacity: .35, depthWrite: false });
function ignite(r, c, why) {
  if (fires.has(r.id)) return;
  const fx = new THREE.Group(); fx.position.set(r.cx, 0, r.cz); floors[r.f].g.add(fx);
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const x = rnd(-r.W / 2 + 1.5, r.W / 2 - 1.5) * (r.rot % Math.PI ? 0 : 1) + rnd(-r.D / 2 + 1.5, r.D / 2 - 1.5) * (r.rot % Math.PI ? 1 : 0), z = rnd(-3, 3);
    const f = new THREE.Mesh(new THREE.ConeGeometry(.45, 1.6, 7), flameMat[i % 2]); f.position.set(x, .8, z); fx.add(f);
    const sm = new THREE.Mesh(new THREE.SphereGeometry(.6, 8, 6), smokeMat); sm.position.set(x, 2.4, z); fx.add(sm); parts.push({ f, sm, k: Math.random() * 6 });
  }
  const light = new THREE.PointLight('#ff7a1a', 10, 16); light.position.y = 1.6; fx.add(light);
  const F = { r, co: c.key, fx, parts, light, cool: 0, t0: performance.now(), minUntil: performance.now() + 15000, crew: [] }; fires.set(r.id, F);
  // own staff flee, colleagues from the building run in with extinguishers
  for (const e of emps.values()) if (e.desk?.room === r || (e.p.co === c.key && e.floorNow() === r.f)) { e.fireDuty = { room: r, flee: true }; F.crew.push(e); }
  const helpers = [...emps.values()].filter(e => !e.fireDuty && !e.leaving && !e.outside).sort((a, b) => Math.abs(a.floorNow() - r.f) - Math.abs(b.floorNow() - r.f)).slice(0, 6);
  for (const e of helpers) { e.fireDuty = { room: r }; F.crew.push(e); }
  fireTruck(true);
  toast(`🔥 <b>Cháy ở ${r.name}!</b> ${c.name} ${why}. Giảm tải CPU để dập lửa.`);
}
function extinguish(id, forced) {
  const F = fires.get(id); if (!F) return; fires.delete(id);
  if (forced) { const now = performance.now(), c = COS.get(F.co); if (c) c.immuneUntil = now + 150000; for (const e of emps.values()) if (e.p.co === F.co) e.rushUntil = now + 150000; toast(`🧯 Lính cứu hoả đã dập lửa ở <b>${F.r.name}</b>. ${c?.name || ''} tăng tốc hết công suất!`); }
  floors[F.r.f].g.remove(F.fx); F.parts.forEach(p => { p.f.geometry.dispose(); p.sm.geometry.dispose(); });
  for (const e of F.crew) e.fireDuty = null;
  if (!fires.size) fireTruck(false);
  toastS(`🧯 Đã dập lửa ở <b>${F.r.name}</b>`);
}
function fireTick() {
  for (const c of COS.values()) {
    if (c.fake) continue;
    const share = (c.load || 0) + (DEV.fireCo === c.key ? 99 : 0);
    c.hot = share >= FIRE_CPU ? (c.hot || 0) + 1 : 0;
    if (c.hot >= 8 && !(c.immuneUntil > performance.now())) { const r = leasesOf(c.key).find(r => !fires.has(r.id)); if (r && ![...fires.values()].some(f => f.co === c.key)) ignite(r, c, `đang ngốn ${share.toFixed(0)}% CPU`); }
  }
  for (const [id, F] of fires) { const c = COS.get(F.co); const hot = c && ((c.load || 0) >= FIRE_CPU * .6 || DEV.fireCo === c.key); F.cool = hot ? 0 : F.cool + 1; if (F.cool >= 6 && performance.now() > F.minUntil) extinguish(id); else if (performance.now() > F.minUntil + 15000) extinguish(id, true);
    else for (const e of emps.values()) if (e.desk?.room === F.r && !e.fireDuty) { e.fireDuty = { room: F.r, flee: true }; F.crew.push(e); } }
}
function fireAnim(t) {
  for (const F of fires.values()) { for (const p of F.parts) { const q = 1 + Math.sin(t * 9 + p.k) * .25; p.f.scale.set(q, 1 + Math.sin(t * 13 + p.k) * .35, q); p.sm.position.y = 2.2 + ((t * .8 + p.k) % 2); p.sm.material.opacity = .35; } F.light.intensity = 8 + Math.sin(t * 20) * 3; }
}
// offers: companies ask to rent rooms, the player decides
let offers = [], offerN = 0;
function offerHTML(o) {
  const c = COS.get(o.co), rs = o.rooms.map(id => ROOMS.find(r => r.id === id));
  const what = o.floor != null ? `<b>cả tầng ${o.floor + 1}</b> (${rs.length} phòng)` : rs.map(r => `<b>${r.name}</b> (T${r.f + 1}, ${desksOf(r)} bàn)`).join(', ');
  return `<div class="offer">${logoHTML(o.co)} <b>${c?.name || o.co}</b>${c?.fake ? ' <small style="opacity:.6">(startup)</small>' : ` <small style="opacity:.6">${c?.n || 0} nhân viên</small>`} ${o.renew ? 'muốn <b>gia hạn</b>' : 'muốn thuê'} ${what} giá <b style="color:#4ade80">$${fmt(o.price)}/phút</b> · ${o.months || 6} tháng
    <div style="text-align:right;margin-top:4px"><button class="btn buy" data-offer="${o.id}" data-yes="1">✅ Đồng ý</button> <button class="btn" data-offer="${o.id}" data-yes="0">✖ Từ chối</button></div></div>`;
}
function answerOffer(id, yes) {
  const o = offers.find(o => o.id === id); if (!o) return;
  if (o.renew && yes) for (const id of o.rooms) if (G.leases[id]?.co === o.co) delete G.leases[id];
  offers = offers.filter(x => x !== o);
  const c = COS.get(o.co);
  if (yes) {
    const rs = o.rooms.map(id => ROOMS.find(r => r.id === id)).filter(r => !G.leases[r.id]);
    if (!rs.length) { toast('Phòng đã có người thuê rồi'); return renderOffers(); }
    const per = Math.round(o.price / o.rooms.length);
    if (o.renew) for (const id of o.rooms) if (G.leases[id]?.co === o.co) delete G.leases[id];
    for (const r of rs) startLease(r, o.co, per, o.months || 6);
    if (c) c.nextOffer = performance.now() + rnd(90000, 150000);
    offers = offers.filter(x => !x.rooms.some(id => G.leases[id]));
    toastS(`🤝 <b>${c?.name || o.co}</b> dọn vào ${rs.map(r => r.name).join(', ')}`); saveGame();
  } else if (c) c.nextOffer = performance.now() + 45000;
  renderOffers();
}
function makeOffer(c, now) {
  const need = c.want - leasesOf(c.key).reduce((a, r) => a + desksOf(r), 0);
  if (need <= 0) return;
  const vac = vacantOffices().filter(r => !offers.some(o => o.co === c.key && o.rooms.includes(r.id)));
  if (!vac.length) return;
  const wealth = Math.max(.75, Math.min(1.35, .8 + (c.inc || 0) * 60 / 400)) * rnd(.9, 1.1);
  let rooms, floor = null;
  // a big company asks for a whole floor when it fits
  const byF = {}; for (const r of vac) (byF[r.f] ||= []).push(r);
  for (const f in byF) { const all = ROOMS.filter(r => r.f === +f && r.type === 'office' && r.level > 0); const d = byF[f].reduce((a, r) => a + desksOf(r), 0);
    if (byF[f].length >= 2 && byF[f].length === all.length && need >= d * .8) { rooms = byF[f]; floor = +f; break; } }
  if (!rooms) { const mine = leasesOf(c.key), near = r => mine.length ? Math.min(...mine.map(m => Math.hypot(m.cx - r.cx, m.cz - r.cz) + Math.abs(m.f - r.f) * 60)) : 0, sc = r => Math.abs(desksOf(r) - need) * 1.5 + near(r) * .6; vac.sort((a, b) => sc(a) - sc(b)); rooms = [vac[0]]; }
  let price = Math.round(rooms.reduce((a, r) => a + fairRent(r), 0) * wealth * (floor != null ? .92 : 1));
  if (c.budget < price * 3) price = Math.round(Math.max(price * .6, c.budget / 3));
  if (c.budget < price) { c.nextOffer = now + 30000; return; }
  const o = { id: ++offerN, co: c.key, rooms: rooms.map(r => r.id), floor, price, months: pick([3, 6, 6, 12]), until: now + 120000 };
  offers.push(o); c.nextOffer = now + rnd(30000, 50000);
  toastS(`📨 <b>${c.name}</b> gửi đề nghị muốn thuê ${floor != null ? `cả tầng ${floor + 1}` : rooms[0].name}.`); renderOffers();
}
function companyTick(now) {
  offers = offers.filter(o => o.until > now && COS.has(o.co));
  // invent startups so empty offices don't stay empty for long
  G.fakes = [];
  if (false && vacantOffices().length > offers.length && G.fakes.length < 6 && Math.random() < .08) {
    const name = FAKE_CO.find(n => !G.fakes.some(f => f.name === n)); if (name) G.fakes.push({ key: 'fake:' + hash(name + Date.now()), name, n: Math.round(rnd(3, 9)), base: rnd(1.5, 4) });
  }
  ownerTick();
  for (const c of COS.values()) {
    if (isOwner(c.key)) continue;
    const ls = leasesOf(c.key), cap = ls.reduce((a, r) => a + desksOf(r), 0);
    if (now > (c.nextOffer || 0) && c.want > cap && !offers.some(o => o.co === c.key)) makeOffer(c, now);
    if (ls.length > 1 && c.want < cap - Math.min(...ls.map(desksOf))) { const r = ls.sort((a, b) => desksOf(a) - desksOf(b))[0]; endLease(r, `📦 <b>${c.name}</b> thu hẹp, trả lại ${r.name}`); }
    if (c.budget < 0) { c.broke = (c.broke || 0) + 1; if (c.broke > 15 && ls.length) { const r = ls.sort((a, b) => G.leases[b.id].price - G.leases[a.id].price)[0]; endLease(r, `💸 <b>${c.name}</b> hết tiền, trả lại ${r.name}`); c.broke = 0; } } else c.broke = 0;
  }
  // a company whose app was closed moves out
  for (const r of ROOMS) { const L = G.leases[r.id]; if (!L) continue; const c = COS.get(L.co);
    if (!c) { if (!L.gone) L.gone = now; else if (now - L.gone > 30000) endLease(r, `👋 Công ty <b>${L.co}</b> đã đóng cửa, ${r.name} trống`); } else L.gone = 0; }
  renderOffers();
}
setInterval(() => companyTick(performance.now()), 3000);
G.sat ||= {};
for (const r of ROOMS) { const L = G.leases[r.id]; if (L && !L.end && !L.hq) { L.start = dayNow(); L.end = dayNow() + 6; } }
function dayNow() { return CLOCK.day + CLOCK.h / 24; }   // 1 game day = 1 "month" of contract
function stars(c) { return Math.max(1, Math.min(10, Math.round(1 + Math.log2(1 + Math.max(0, c.budget || 0) / 400) + (c.want || 1) / 5))); }
function starsHTML(n = 1) { return `<i style="color:#ffd166;font-style:normal">${'★'.repeat(n)}</i><i style="opacity:.25;font-style:normal">${'★'.repeat(10 - n)}</i>`; }
function satIcon(co) { const v = G.sat[co] ?? 60; return v >= 80 ? '😍' : v >= 60 ? '🙂' : v >= 40 ? '😐' : '😠'; }
const desksHave = c => leasesOf(c.key).reduce((a, r) => a + desksOf(r), 0);
// contracts + satisfaction
setInterval(() => {
  const now = performance.now(), d = dayNow();
  const amen = Math.min(25, ROOMS.filter(r => r.level && r.f < bstate.floorsOpen && !['office', 'power', 'server', 'lobby', 'tech'].includes(r.type)).reduce((a, r) => a + r.level, 0) * 1.2);
  for (const c of COS.values()) {
    const ls = leasesOf(c.key); if (!ls.length) continue;
    const pf = ls.reduce((a, r) => a + fairRent(r), 0) / Math.max(1, ls.reduce((a, r) => a + G.leases[r.id].price, 0));
    const t = 45 + amen + Math.max(-25, Math.min(20, (pf - 1) * 50)) - (ls.some(r => fires.has(r.id)) ? 25 : 0) - (ls.some(r => dark.has(r.id)) ? 15 : 0);
    const v = G.sat[c.key] ?? 60; G.sat[c.key] = Math.max(0, Math.min(100, v + (t - v) * .03));
  }
  for (const r of ROOMS) {
    const L = G.leases[r.id]; if (!L || !L.end) continue;
    const c = COS.get(L.co);
    if (d >= L.end && !L.asked) {
      L.asked = true;
      if (c && (G.sat[L.co] ?? 60) >= 60) { offers.push({ id: ++offerN, co: L.co, rooms: [r.id], price: Math.round(L.price * rnd(.97, 1.12)), months: pick([6, 12]), renew: true, until: now + 180000 }); toastS(`📄 <b>${c.name}</b> ${satIcon(L.co)} hài lòng, muốn gia hạn ${r.name}`); renderOffers(); }
      else endLease(r, `📄 Hết hợp đồng: <b>${c?.name || L.co}</b> ${satIcon(L.co)} không gia hạn ${r.name}`);
    } else if (L.asked && d >= L.end + .5 && !offers.some(o => o.renew && o.rooms.includes(r.id))) endLease(r, `📄 Hết hợp đồng ${r.name}, phòng trống`);
  }
}, 3000);
// rooms without power: IT crew walks to the room's electrical box and fixes it once RAM is back under the limit
setInterval(() => {
  const now = performance.now(); computePower();
  for (const e of emps.values()) e.inDark = dark.has(e.desk?.room.id);
  for (const [id, D] of dark) {
    { const L = G.leases[id], c = L && COS.get(L.co); D.forced = now - D.t0 > 30000; if (c && !D.forced && (DEV.blackout || coShare(c) > powerCap - 1)) continue; }
    if (!D.fixer && !D.autoAt) {
      const s = [...crew.values()].filter(s => !s.gone && !s.leaving && !s.job && s.role !== 'vendor').sort((a, b) => (b.role === 'tech') - (a.role === 'tech'))[0];
      if (s) { s.job = { room: D.r }; D.fixer = s; toastS(`🔧 ${ROLES[s.role].icon} ${s.p?.name || ROLES[s.role].name} đi sửa hộp điện ${D.r.name}`); } else D.autoAt = now + 12000;
    }
    if ((D.fixer && (D.fixer.job?.done || D.fixer.gone)) || (D.autoAt && now > D.autoAt)) restorePower(id);
  }
}, 1000);
// invitation: the player picks a company, a price and a contract length; the company answers after a moment
function inviteUI(r) {
  const el = $('invite'), fair = fairRent(r);
  const cs = [...COS.values()].filter(c => !c.fake).sort((a, b) => (b.want - desksHave(b)) - (a.want - desksHave(a)) || (b.stars || 0) - (a.stars || 0));
  el.innerHTML = `<div class="inv"><select id="invCo">${cs.map(c => `<option value="${c.key}">${c.stars || 1}★ ${c.name} · lãi ~$${fmt((c.inc || 0) * 60)}/ph · cần ${Math.max(0, c.want - desksHave(c))} chỗ ${satIcon(c.key)}</option>`).join('')}</select>
    <div>Giá/phút <input id="invP" type="number" value="${fair}"> <button data-d=".8">-20%</button><button data-d=".9">-10%</button><button data-d="1">gợi ý</button><button data-d="1.15">+15%</button></div>
    <div>Thời hạn <select id="invM"><option value="3">3 tháng</option><option value="6" selected>6 tháng</option><option value="12">12 tháng</option></select> <button class="btn buy" id="invGo">📨 Gửi thư mời</button></div>
    <small style="opacity:.7">1 tháng = 1 ngày trong game (~5 phút). Giá thấp + nhiều tiện ích → công ty dễ nhận lời và hài lòng hơn.</small></div>`;
  const sug = () => priceFor(r, COS.get($('invCo').value)); $('invP').value = sug(); $('invCo').onchange = () => { $('invP').value = sug(); };
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { $('invP').value = Math.round(sug() * b.dataset.d); });
  $('invGo').onclick = () => inviteSend(r, $('invCo').value, +$('invP').value, +$('invM').value);
}
function inviteSend(r, co, price, months) {
  const c = COS.get(co); if (!c || !(price > 0)) return;
  toastS(`✉️ Bạn đã gửi thư mời <b>${c.name}</b> về thuê ${r.name}.`); showCard(null);
  setTimeout(() => {
    if (G.leases[r.id]) return toastS(`${r.name} đã có người thuê`);
    const need = c.want - desksHave(c), afford = (c.inc || 0) * 60 * .5 + Math.max(0, c.budget) / 30 - leasesOf(co).reduce((a, q) => a + G.leases[q.id].price, 0);
    const p = Math.min(1.2, afford / price) * (need > 0 ? 1 : .15) * (.6 + (G.sat[co] ?? 60) / 100 * .6) * (months === 12 ? .9 : months === 3 ? 1.05 : 1) * Math.min(1.3, priceFor(r, c) / price);
    if (Math.random() < p) { startLease(r, co, price, months); offers = offers.filter(o => !o.rooms.includes(r.id)); toastS(`🤝 <b>${c.name}</b> nhận lời! Dọn vào ${r.name}`); saveGame(); renderOffers(); }
    else toastS(`🙅 <b>${c.name}</b> từ chối: ${need <= 0 ? 'đã đủ chỗ ngồi' : afford < price ? 'giá quá cao so với ngân sách' : 'chưa muốn chuyển'}`);
  }, rnd(2500, 5000));
}
// alerts: fires and outages, click to fly there
const alertsEl = document.createElement('div'); alertsEl.id = 'alerts'; document.body.append(alertsEl);
function renderAlerts() {
  const items = [...[...fires.values()].map(F => ['🔥', F.r, 'đang cháy']), ...[...dark.values()].map(D => ['⚡', D.r, D.fixer ? 'đang sửa' : 'mất điện'])];
  const h = items.map(([i, r, t]) => `<button class="al" data-r="${r.id}">${i} ${r.name.replace(/^\S+\s/, '')} <small>${t}</small></button>`).join('');
  if (alertsEl.dataset.h !== h) { alertsEl.innerHTML = h; alertsEl.dataset.h = h; }
}
alertsEl.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; const r = ROOMS.find(q => q.id === b.dataset.r); flyTo(r.f, r.cx, r.cz, 34); showCard(r); };
// compact header: machine stats go into a 📊 drop-down
{
  const stats = document.createElement('div'); stats.id = 'statsP';
  for (const id of ['rev', 'cpu', 'ram', 'gpu', 'net']) { const pill = $(id).closest('.pill'); if (pill) stats.append(pill); }
  const b = document.createElement('button'); b.className = 'btn'; b.textContent = '📊'; b.title = 'Số liệu máy thật'; $('setBtn').before(b); document.body.append(stats);
  mountAmbient(b);
  { const sb = $('staffBtn'); sb.innerHTML = '📋<span id="staffMode" hidden></span>'; sb.title = 'Công ty'; b.before(sb); }
  b.onclick = () => { const on = stats.classList.toggle('on'), sf = $('staff'); if (on && $('perfP')?.classList.contains('on')) document.querySelector('[title="Hiệu suất"]').click(); if (on) { stats._hid = sf.style.display !== 'none'; sf.style.display = 'none'; } else if (stats._hid) sf.style.display = ''; };
  $('pwPill').title = 'Hạn mức điện: mỗi công ty chỉ được dùng tối đa X% RAM máy thật. App nào vượt → phòng của công ty đó bị cúp điện. Nâng cấp Phòng năng lượng để tăng hạn mức.';
  const st = document.createElement('style');
  st.textContent = `#statsP{position:fixed;top:50px;right:10px;display:none;flex-direction:column;gap:6px;z-index:9}#statsP.on{display:flex}
  #top{gap:6px!important}#top .pill{padding:3px 10px;font-size:12px;border-width:1px;box-shadow:0 2px 0 #0004;gap:6px}#top .pill small{font-size:10px}#top .btn{padding:4px 8px}
  #alerts{position:fixed;top:52px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:8;flex-wrap:wrap;justify-content:center}
  .al{background:#b91c1c;color:#fff;border:2px solid #fff6;border-radius:10px;padding:3px 10px;font-weight:700;cursor:pointer;font-size:12px;animation:blink 1.2s infinite}
  .inv{margin-top:6px;display:flex;flex-direction:column;gap:5px}.inv select,.inv input{border-radius:6px;padding:3px;max-width:100%}.inv input{width:70px}.inv button:not(.btn){border:0;border-radius:6px;padding:2px 6px;cursor:pointer}
  #list .stars{font-size:10px;letter-spacing:-1px;white-space:nowrap}#staff{width:400px!important;left:auto!important;right:10px!important;top:60px!important}#floors{right:auto!important;left:10px!important}#card{left:auto!important;right:10px!important;transform:none!important;bottom:90px!important;min-width:0!important;width:440px;padding:10px 14px!important;font-size:13px}#card h3{margin:0 0 4px}#card .lease{display:grid;grid-template-columns:1fr 1fr;gap:2px 14px}#card .lease .ttl,#card .lease .btn,#card .lease #invite,#card .lease .offer{grid-column:1/-1}#card .tags{display:flex;gap:6px;margin:4px 0 8px}#card .tags span{background:#ffffff18;border-radius:8px;padding:2px 8px;font-size:12px}#card .ttl{display:flex;align-items:center;gap:6px;margin-bottom:6px}#card .ttl .stars{font-size:10px;letter-spacing:-1px}#card .kv{display:flex;justify-content:space-between;font-size:13px;padding:2px 0}#card .lease .btn{margin-top:8px}`;
  document.head.append(st);
}

const offerWrap = document.createElement('div'); offerWrap.style.cssText = 'position:relative;display:flex'; $('dock').append(offerWrap);
const offerBtn = document.createElement('button'); offerBtn.className = 'btn'; offerBtn.innerHTML = '<b>📨</b><span>Đề nghị</span><i id="offN" class="badge"></i>'; const offerIn = document.createElement('div'); offerIn.style.cssText = 'position:relative;display:flex'; offerIn.append(offerBtn); offerWrap.append(offerIn);
const offerAll = document.createElement('div'); offerAll.className = 'offAll'; offerAll.innerHTML = '<button title="Duyệt tất cả" data-all="1">✔</button><button title="Từ chối tất cả" data-all="0">✖</button>'; offerIn.append(offerAll);
offerAll.onclick = e => { const b = e.target.closest('[data-all]'); if (!b) return; const yes = b.dataset.all === '1', n = offers.length; for (const o of [...offers]) answerOffer(o.id, yes); toastS(yes ? `✅ Đã duyệt ${n} đề nghị` : `✖ Đã từ chối ${n} đề nghị`); };
const toastL = document.createElement('div'); toastL.id = 'toastsL'; document.body.append(toastL);
let toastS = function (msg) { const d = document.createElement('div'); d.className = 'toastS'; d.innerHTML = msg; toastL.append(d); while (toastL.children.length > 5) toastL.firstChild.remove(); setTimeout(() => d.remove(), 5000); }
const offerM = document.createElement('div'); offerM.className = 'modal'; offerM.id = 'offerM';
offerM.innerHTML = '<div class="box" style="max-width:560px"><h2 style="display:flex;justify-content:space-between;margin:0 0 8px">📨 Công ty hỏi thuê phòng <button class="btn" id="offX">✖</button></h2><div id="offerList"></div></div>';
document.body.append(offerM);
offerBtn.onclick = () => { offerM.style.display = 'grid'; renderOffers(); };
offerM.addEventListener('click', e => { const b = e.target.closest('[data-offer]'); if (b) answerOffer(+b.dataset.offer, b.dataset.yes === '1'); if (e.target === offerM || e.target.id === 'offX') offerM.style.display = 'none'; });
function renderOffers() {
  $('offN').textContent = offers.length || ''; $('offN').style.display = offers.length ? '' : 'none'; offerAll.style.display = offers.length ? 'flex' : 'none';
  if (offerM.style.display === 'grid') $('offerList').innerHTML = offers.map(offerHTML).join('') || '<i style="opacity:.7">Chưa có đề nghị nào. Xây thêm văn phòng để thu hút công ty!</i>';
}
{ const st = document.createElement('style'); st.textContent = '.offer,.lease{background:#ffffff14;border-radius:10px;padding:8px;margin:6px 0;font-size:13px}.lease .btn{margin-top:6px}#offN.badge{position:absolute;top:-6px;right:-6px;background:#ef4444;color:#fff;border-radius:10px;min-width:18px;height:18px;font:700 11px/18px Segoe UI;text-align:center;padding:0 4px;box-shadow:0 0 0 2px #1d2433;font-style:normal}.offAll{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);margin-bottom:4px;gap:4px}.offAll button{border:0;border-radius:50%;width:24px;height:24px;cursor:pointer;font-weight:700;color:#fff;background:#16a34a}.offAll button+button{background:#dc2626}#toastsL{position:fixed;left:10px;bottom:150px;display:flex;flex-direction:column;gap:4px;z-index:20;pointer-events:none;max-width:340px}.toastS{background:#111c;padding:4px 10px;border-radius:8px;font-size:12px;animation:fade 5s forwards}#offerM .box{background:#1d2433;border-radius:16px;padding:14px;max-height:80vh;overflow:auto;width:min(560px,92vw)}'; document.head.append(st); }

function freeDesk(e) { return spots.find(s => s.kind === 'desk' && !s.dead && !s.owner && G.leases[s.room.id]?.co === e.p.co && s.room.f < bstate.floorsOpen); }
function assignDesks() {
  for (const e of emps.values()) {
    if (e.desk && G.leases[e.desk.room.id]?.co !== e.p.co) e.releaseDesk();
    if (!e.desk && !e.leaving && e.mode !== 'leave') { const d = freeDesk(e); if (d) { d.owner = e; d.keepOwner = true; e.desk = d; } }
  }
}
const reasons = new Map();
async function fetchProcs() {
  if (document.hidden) return;   // tab in background: don't poll
  try {
    let d = null;
    if (APP) try { d = await tauriSnapshot(); } catch (e) { console.error(e); }
    else if (!DEMO) try { const r = await fetch('/api/procs'); if (r.ok && (r.headers.get('content-type') || '').includes('json')) d = await r.json(); } catch {}
    if (!d && APP) { $('err').style.display = 'block'; return; }
    if (!d) { if (!DEMO) { DEMO = true; const b = document.createElement('div'); b.className = 'pill'; b.id = 'demoTag'; b.title = 'Không có server máy thật: đang dùng dữ liệu mô phỏng. Chạy node server.js trên máy để chơi với app thật.'; b.textContent = '🧪 Demo'; b.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:30;font-size:12px'; document.body.appendChild(b); } d = demoSnapshot(); }
    lastData = d; CORES = d.cores; $('err').style.display = 'none'; applyData(d);
  } catch (e) { console.error(e); $('err').style.display = 'block'; }
}
const fakeLoad = (id, t) => { const h = hash(id); return Math.sin(t / 40000 + h) > -.2 ? 2 + (h % 7) : 0; };
function applyData(d) {
  const now = performance.now();
  // companies: real apps + invented startups (+ dev cheat ones)
  const seen = new Set();
  for (const c of [...(d.companies || []), ...DEV.fakeCos]) { seen.add(c.key); let C = COS.get(c.key); if (!C) COS.set(c.key, C = { budget: G.cos[c.key] ?? Math.round(500 + Math.min(4000, c.memMB) * .4 + Math.sqrt(G.hist[c.key] || 0) * 150), nextOffer: now + rnd(3000, 12000) }); Object.assign(C, c); }
  const fakeProcs = [];
  for (const f of G.fakes) { seen.add(f.key); let C = COS.get(f.key); if (!C) COS.set(f.key, C = { key: f.key, name: f.name, fake: true, budget: G.cos[f.key] ?? 1500, nextOffer: now + rnd(4000, 15000), base: f.base });
    C.n = f.n; C.load = 0; C.gpu = 0; C.memMB = f.n * 250;
    for (let i = 0; i < f.n; i++) { const id = `${f.key}:${i}`; fakeProcs.push({ id, key: f.key, co: f.key, name: FAKE_JOBS[hash(id) % FAKE_JOBS.length] + ' ' + f.name.split(' ')[0], cat: 'app', load: fakeLoad(id, now), gpu: 0, memMB: 250, procs: 1, fake: true }); }
  }
  for (const k of [...COS.keys()]) if (!seen.has(k)) COS.delete(k);
  // company size: how many staff it wants on desks, grows with how much you use the app (history) and its RAM
  for (const c of COS.values()) { c.want = c.fake ? c.n : Math.max(1, Math.min(c.n, Math.round(3 + Math.sqrt(G.hist[c.key] || 0) * 1.6 + Math.min(4000, c.memMB) / 500))); c.busy = !c.fake && (c.busy ? (c.load || 0) >= 1 || (c.gpu || 0) >= 5 : (c.load || 0) >= 2.5 || (c.gpu || 0) >= 8); c.stars = stars(c); }
  if (!signsNamed && (d.companies || []).length) { signsNamed = true; for (const r of ROOMS) if (G.leases[r.id]) drawSign(r); }
  const all = [...d.procs.map(p => DEV.fakeLoad.has(p.id) ? { ...p, load: DEV.fakeLoad.get(p.id) } : p), ...fakeProcs, ...DEV.fake].filter(p => !DEV.kicked?.has(p.id));
  // employees: only those whose company rents desks, and who are on shift (or doing overtime)
  const cap = new Map(); for (const r of ROOMS) { const L = G.leases[r.id]; if (L && r.level && r.f < bstate.floorsOpen) cap.set(L.co, (cap.get(L.co) || 0) + desksOf(r)); }
  const prio = p => p.load * 40 + (p.gpu || 0) * 20 + p.memMB / 10 + (p.title ? 300 : 0);
  const chosen = []; reasons.clear(); let waiting = 0;
  const mine = all.filter(p => p.co).sort((a, b) => prio(b) - prio(a)); for (const c of COS.values()) c._k = 0;
  const boss = new Set();
  for (const p of mine) {
    if (!boss.has(p.co)) { boss.add(p.co); p.boss0 = true; }
    const C0 = COS.get(p.co); if (C0) { C0._k = (C0._k || 0) + 1; if (C0._k > C0.want) { reasons.set(p.id, '· gộp vào nhân viên khác'); continue; } }
    if (!cap.get(p.co)) { reasons.set(p.id, cap.has(p.co) ? '🪑 hết bàn trống' : '🏢 công ty chưa thuê phòng'); if (!cap.has(p.co)) waiting++; continue; }
    const duty = onDuty(p);
    if (!duty) { reasons.set(p.id, CLOCK.day % 7 === 0 ? '🏖️ Chủ nhật nghỉ' : '🏠 hết giờ, ở nhà'); continue; }
    if (chosen.length >= S.maxN) { reasons.set(p.id, '⏳ vượt giới hạn'); continue; }
    cap.set(p.co, cap.get(p.co) - 1); p.duty = duty; chosen.push(p);
  }
  const ids = new Set(chosen.map(p => p.id));
  for (const e of emps.values()) if (!ids.has(e.id)) { if (e.p.hung && !e.firedSaid) { e.firedSaid = true; e.p.hung = false; e.faintAt = 0; e.say('📦', 'Bị cho nghỉ việc… (app bị tắt)', 8); } e.leaving = true; }
  for (const p of chosen) { let e = emps.get(p.id); if (!e) emps.set(p.id, e = new Employee(p, CORES)); else if (!e.gone) { e.update(p); e.CORES = CORES; } e.coBusy = COS.get(p.co)?.busy; }
  assignDesks();
  // small jobs: processes that belong to no app
  const ROLE_OF = { security: 'guard', system: 'janitor', dev: 'tech', background: 'vendor', app: 'janitor' }, LIM = { guard: 3, janitor: 5, tech: 3, vendor: CARTS.length };
  const cnt = { guard: 0, janitor: 0, tech: 0, vendor: 0 }, want = new Map();
  const others = all.filter(p => !p.co && S.cats[p.cat] && p.memMB >= 30).sort((a, b) => b.memMB + b.load * 50 - (a.memMB + a.load * 50));
  for (const p of others) { const r = ROLE_OF[p.cat]; if (cnt[r] < LIM[r]) { cnt[r]++; want.set(p.id, [r, p]); } else reasons.set(p.id, '· không còn việc vặt'); }
  for (const [id, s] of crew) if (!want.has(id)) s.leaving = true;
  const usedCarts = new Set([...crew.values()].filter(s => s.cart && !s.gone).map(s => s.cart));
  for (const [id, [role, p]] of want) { const s = crew.get(id); if (s && !s.gone) { s.update(p); continue; }
    let cart = null; if (role === 'vendor') { cart = CARTS.find(c => !usedCarts.has(c)); if (!cart) continue; usedCarts.add(cart); }
    crew.set(id, new Staff(role, p, cart)); }
  $('hidden').textContent = waiting ? `+${waiting} chờ phòng` : '';
  const T = d.totals;
  if (T.cpu == null) return;
  $('cpu').textContent = T.cpu.toFixed(0) + '%'; $('cpuM').style.width = T.cpu + '%';
  $('ram').textContent = (T.memUsed / 2 ** 30).toFixed(1) + '/' + (T.memTotal / 2 ** 30).toFixed(0) + 'G'; $('ramM').style.width = (T.memUsed / T.memTotal * 100) + '%';
  const gp = T.gpu || {}; $('gpu').textContent = `${(gp.util ?? 0).toFixed?.(0) ?? gp.util}%${gp.temp ? ' · ' + gp.temp + '°C' : ''}`;
  const kb = v => v > 1048576 ? (v / 1048576).toFixed(1) + 'MB/s' : (v / 1024).toFixed(0) + 'KB/s';
  netLog(T); $('net').textContent = kb((T.net?.rx || 0) + (T.net?.tx || 0)); $('disk').textContent = kb((T.disk?.read || 0) + (T.disk?.write || 0));
  if ($('fullM').style.display === 'grid') renderFull();
}

// ---------------- economy + power ----------------
let blackout = false, powerUsed = 0, powerCap = 0, rateAcc = [];
// power = real RAM. Over the limit, the room of the most RAM-hungry tenant loses power (one room at a time).
const dark = new Map();   // roomId -> {r, ov, fixer, autoAt}
let lastCut = 0;
// power quota per company: an app using too much of the real RAM gets its own rooms cut, others keep working
const coShare = c => { const T = lastData?.totals || {}; return T.memTotal ? (c?.memMB || 0) * 1048576 / T.memTotal * 100 : 0; };
function computePower() {
  const T = lastData?.totals || {}, ram = T.memTotal ? T.memUsed / T.memTotal * 100 : 0;
  const pl = ROOMS.filter(r => r.type === 'power' && r.level).reduce((a, r) => a + r.level, 0);
  const cap = Math.min(30, 15 + pl * 2);   // % of real RAM one company may use
  powerUsed = ram; powerCap = cap;
  const now = performance.now(); if (now - lastCut < 6000) return;
  for (const c of COS.values()) {
    const sh = DEV.blackout && c === [...COS.values()].sort((a, b) => b.memMB - a.memMB)[0] ? cap + 5 : coShare(c);
    if (sh <= cap || c.powerImmune > now) continue;
    const want = 1 + Math.floor((sh - cap) / 4), mine = leasesOf(c.key), off = mine.filter(r => dark.has(r.id)).length;
    const r = mine.find(r => !dark.has(r.id) && r.f < bstate.floorsOpen);
    if (off < want && r) { cutPower(r, sh, cap); return; }
  }
}
function cutPower(r, ram, cap) {
  lastCut = performance.now();
  const ov = new THREE.Mesh(new THREE.BoxGeometry(r.x1 - r.x0 - .3, 2.4, r.z1 - r.z0 - .3), new THREE.MeshBasicMaterial({ color: '#000814', transparent: true, opacity: .55, depthWrite: false }));
  ov.position.set(r.cx, 1.2, r.cz); floors[r.f].g.add(ov);
  dark.set(r.id, { r, ov, fixer: null, autoAt: 0, t0: performance.now() });
  const c = COS.get(G.leases[r.id].co);
  toast(`⚡ <b>Cúp điện ${r.name}</b>: ${c?.name || ''} ngốn ${ram.toFixed(0)}% RAM máy (${fmt(c?.memMB || 0)} MB), vượt hạn mức ${cap}%/công ty. Giảm RAM app này để có điện lại.`);
}
function restorePower(id) {
  const D = dark.get(id); if (!D) return; dark.delete(id); floors[D.r.f].g.remove(D.ov); D.ov.geometry.dispose();
  if (D.fixer) D.fixer.job = null;
  const co = G.leases[id]?.co, c = COS.get(co);
  if (D.forced && c && !(c.powerImmune > performance.now())) { const now = performance.now(); c.powerImmune = now + 150000; for (const e of emps.values()) if (e.p.co === co) e.rushUntil = now + 150000; for (const [k, X] of dark) if (G.leases[k]?.co === co) { X.forced = true; if (!X.fixer) X.autoAt = 1; } toast(`🔧 Thợ đã kéo điện dự phòng cho <b>${c.name}</b>: cả công ty tăng tốc hết công suất, không bị cúp điện trong 2,5 phút!`); }
  toastS(`💡 Đã sửa xong điện <b>${D.r.name}</b>`);
}
const auraTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(120,240,255,.9)'); gr.addColorStop(1, 'rgba(120,240,255,0)'); x.fillStyle = gr;
  for (let i = 0; i < 4; i++) x.fillRect(i * 32, 0, 14, 64);   // 4 light streaks that spin around
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t; })();
const auraGeo = new THREE.CylinderGeometry(.38, .46, .95, 24, 1, true), auraMat = new THREE.MeshBasicMaterial({ map: auraTex, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
const auraDisc = new THREE.MeshBasicMaterial({ color: '#5ce1ff', transparent: true, opacity: .25, depthWrite: false, blending: THREE.AdditiveBlending });
const ringC = document.createElement('canvas'); ringC.width = ringC.height = 64;
function ringSprite() { const c = document.createElement('canvas'); c.width = c.height = 64; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.set(.8, .8, 1); s.renderOrder = 45; s.userData.c = c; return s; }
function drawRing(s, v) { const x = s.userData.c.getContext('2d'); x.clearRect(0, 0, 64, 64); x.lineWidth = 10; x.beginPath(); x.arc(32, 32, 24, 0, 7); x.strokeStyle = '#000a'; x.stroke(); x.beginPath(); x.arc(32, 32, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, v))); x.strokeStyle = '#ffd000'; x.stroke(); s.material.map.needsUpdate = true; }
function fxTick(dt, now) {
  for (const e of emps.values()) {
    const on = !!(e.desk?.room.buff && e.act === 'desk' && e.seated && e.g.visible);
    if (on && !e.aura) { e.aura = new THREE.Group(); const m = new THREE.Mesh(auraGeo, auraMat); m.position.y = .48; e.aura.add(m); const d = new THREE.Mesh(new THREE.CircleGeometry(.5, 24), auraDisc); d.rotation.x = -Math.PI / 2; d.position.y = .03; e.aura.add(d); e.g.add(e.aura); }
    if (e.aura) { e.aura.visible = on; if (on) { e.aura.rotation.y += dt * 2.2; e.aura.children[0].scale.y = 1 + Math.sin(now / 400) * .08; } }
    // firefighters: progress towards putting the fire out
    const F = e.fireDuty && !e.fireDuty.flee && fires.get(e.fireDuty.room.id);
    setRing(e, F && e.mode === 'fire' && !e.path?.length ? (now - F.t0) / (F.minUntil + 15000 - F.t0) : null);
  }
  for (const s of crew.values()) setRing(s, s.job?.until ? 1 - (s.job.until - now) / 6000 : null);
}
function setRing(e, v) {
  if (v == null) { if (e.ring) e.ring.visible = false; return; }
  if (!e.ring) { e.ring = ringSprite(); e.ring.position.y = 2.6; e.g.add(e.ring); }
  e.ring.visible = true; if (Math.abs((e.ring.userData.v || 0) - v) > .02) { e.ring.userData.v = v; drawRing(e.ring, v); }
}
const pops = [], popPool = [];
function cashPop(e, amt, at) {
  if (pops.length > 30 || (e && (!e.g.visible || e.floorNow() !== view))) return;
  // pooled: reuse the same few sprites/canvases (creating a texture per pop churned ~15 GPU textures a second)
  let s = popPool.pop();
  if (!s) { const c = document.createElement('canvas'); c.width = 160; c.height = 48; s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.userData.c = c; }
  const ctx = s.userData.c.getContext('2d'); ctx.clearRect(0, 0, 160, 48);
  ctx.font = 'bold 34px Segoe UI'; ctx.fillStyle = '#16a34a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.textAlign = 'center';
  ctx.strokeText('+$' + fmt(amt), 80, 36); ctx.fillText('+$' + fmt(amt), 80, 36); s.material.map.needsUpdate = true; s.material.opacity = 1;
  s.scale.set(1.6, .48, 1); s.position.copy(at || e.g.position.clone().add(new THREE.Vector3(0, 2.2, 0))); s.renderOrder = 40; scene.add(s); pops.push({ s, life: 1.6 });
}
// rooms with people at their desks earn; a happy, full room gets the energy buff (+30%)
function roomTick() {
  for (const r of ROOMS) { if (r.type !== 'office') continue;
    const L = G.leases[r.id]; if (!L) { r.working = 0; r.buff = false; continue; }
    const at = [...emps.values()].filter(e => e.desk?.room === r && !e.gone && !e.outside), w = at.filter(e => e.act === 'desk' && e.seated);
    r.working = dark.has(r.id) || fires.has(r.id) ? 0 : w.length;
    const was = r.buff; r.buff = r.working >= 3 && w.length >= at.length * .6 && (G.sat[L.co] ?? 60) >= 55;
    if (r.buff && !was && r.f === view) toastS(`⚡ <b>${COS.get(L.co)?.name || ''}</b> ${r.name}: cả phòng hăng say, +30% tiền thuê!`);
  }
}
function economyTick() {
  roomTick();
  computePower();
  const mood = 1 + .03 * ROOMS.filter(r => r.level && !['office', 'power', 'server', 'lobby', 'restroom', 'hall'].includes(r.type)).reduce((a, r) => a + r.level, 0);
  const work = new Map();
  for (const e of emps.values()) {
    if (e.outside || e.gone || dark.has(e.desk?.room.id)) continue;
    if (fires.has(e.desk?.room.id)) continue;
    if (e.offline) continue;
    if (e.act === 'desk' && e.desk) { const v = (1 + ((e.p.age || 0) >= 21600 ? .25 : (e.p.age || 0) >= 3600 ? .1 : 0)) * (e.mode === 'crunch' ? 2.5 : 1) * OFFICE_MULT[e.desk.room.level - 1] * mood * (1 + Math.min(1, e.gpu / 50)) * (1 - Math.max(0, (e.stress ?? 20) - 60) / 100) * (env0.hot ? .85 : 1) * (e.wxMood || 1); work.set(e.p.co, (work.get(e.p.co) || 0) + v); e.earn = (e.earn || 0) + v; if (e.earn > 8) { cashPop(e, e.earn); e.earn = 0; } }
    else if (e.act === 'meeting') work.set(e.p.co, (work.get(e.p.co) || 0) + .4);
  }
  let rent = 0, rev = 0;
  for (const c of COS.values()) {
    const base = c.fake ? c.base : 1 + Math.min(30, c.load || 0) * .4 + (c.gpu || 0) * .08 + Math.min(6000, c.memMB || 0) / 1000 * 1.5;
    c.inc = (base + (work.get(c.key) || 0)) * DEV.speed; rev += c.inc;
    const pay = leasesOf(c.key).filter(r => r.working).reduce((a, r) => a + G.leases[r.id].price * (r.buff ? 1.3 : 1), 0) / 60 * DEV.speed;
    c.budget += c.inc - pay; rent += pay; G.cos[c.key] = Math.round(c.budget);
    for (const r of leasesOf(c.key)) { const L = G.leases[r.id]; if (r.working) L.acc = (L.acc || 0) + L.price / 60 * DEV.speed * (r.buff ? 1.3 : 1); }
    if (!c.fake) G.hist[c.key] = (G.hist[c.key] || 0) + (1 + Math.min(20, c.load || 0) / 4) / 60;   // usage-minutes
  }
  G.revenue += rev;
  // closed apps: the company is idle, its savings and size slowly shrink
  for (const k of Object.keys(G.cos)) if (!COS.has(k)) { G.cos[k] = Math.max(0, Math.round(G.cos[k] * .9995 - 1)); if (G.hist[k]) G.hist[k] = Math.max(0, G.hist[k] * .9997 - .002); }
  fireTick();
  statTick(rent);
  rateAcc.push(rent); if (rateAcc.length > 60) rateAcc.shift();
  G.rate = rateAcc.reduce((a, b) => a + b, 0) / rateAcc.length * 60;
}
setInterval(economyTick, 1000);
setInterval(saveGame, 5000);
addEventListener('beforeunload', saveGame);

// ---------------- HUD ----------------
function renderHUD() {
  $('money').textContent = '$' + fmt(G.money); $('rate').textContent = `+${fmt(G.rate)}/phút`; $('rev').textContent = '$' + fmt(G.revenue);
  { const top = [...COS.values()].sort((a, b) => b.memMB - a.memMB)[0], sh = coShare(top); $('pw').textContent = `${top?.name || '-'} ${sh.toFixed(0)}%/${powerCap}%`; $('pwM').style.width = Math.min(100, sh / powerCap * 100) + '%'; $('pwPill').classList.toggle('bad', sh > powerCap); } renderAlerts(); $('blackout').style.display = blackout ? 'block' : 'none';
  const arr = [...emps.values()].filter(e => !e.gone);
  let c = 0, w = 0, i = 0; for (const e of arr) { if (e.act === 'desk') e.mode === 'crunch' ? c++ : w++; else i++; }
  $('hc').textContent = arr.length; $('nC').textContent = c; $('nW').textContent = w; $('nI').textContent = i;
  { const h = hourNow(); $('clock').textContent = `${WEEKDAYS[CLOCK.day % 7]} ` + String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor(h % 1 * 60)).padStart(2, '0') + ' ' + phase(); }
  renderList(arr); renderFloors();
  if (cardRoom) { const b = $('cardBuy'); if (b) b.disabled = !(G.money >= upgradeCost(cardRoom) && (cardRoom.f < bstate.floorsOpen || cardRoom.type === 'power')); }
}
// staff panel: main / full / off
const MODES = ['main', 'full', 'off'], MODE_NAMES = { main: 'Công ty', full: 'Công ty', off: 'Công ty' };
function applyPanel() {
  $('staff').style.display = S.panel === 'main' ? '' : 'none'; $('staff').classList.toggle('min', !!S.panelMin); $('stMin').textContent = S.panelMin ? '▸' : '▾';
  $('fullM').style.display = S.panel === 'full' ? 'grid' : 'none';
  $('staffMode').textContent = MODE_NAMES[S.panel]; if (S.panel === 'full') { renderFull(); $('perfP')?.classList.remove('on'); $('statsP')?.classList.remove('on'); document.querySelectorAll('.modal').forEach(m => { if (m.id !== 'fullM') m.style.display = 'none'; }); }
}
$('stMin').onclick = () => { S.panelMin = !S.panelMin; saveSettings(); applyPanel(); };
$('stX').onclick = () => { S.panel = 'off'; saveSettings(); applyPanel(); };
$('stFull').onclick = () => { S.panel = 'full'; saveSettings(); applyPanel(); };
$('staffBtn').onclick = () => { S.panel = S.panel === 'main' && $('staff').style.display !== 'none' ? 'off' : 'main'; saveSettings(); applyPanel(); };
function phase() { const h = hourNow(); if (CLOCK.day % 7 === 0) return '🏖️'; if (h < 7.3 || h >= 18.3) return '🌙'; if (h < 8.5) return '🚌'; if (h >= 11.5 && h < 12.5) return '🍜'; if ((h >= 10 && h < 10.25) || (h >= 15 && h < 15.25)) return '☕'; if (h >= 17.2) return '🚌'; return '💼'; }
function renderList(arr) {
  if (S.panel !== 'main' || S.panelMin) return;
  const cs = [...COS.values()].sort((a, b) => leasesOf(b.key).length - leasesOf(a.key).length || b.memMB - a.memMB).slice(0, 30);
  $('list').innerHTML = cs.map(c => {
    const ls = leasesOf(c.key), here = arr.filter(e => e.p.co === c.key), work = here.filter(e => e.act === 'desk').length, rent = ls.reduce((a, r) => a + G.leases[r.id].price, 0);
    return `<div class="row" data-co="${c.key}">${logoHTML(c.key)}<span class="nm">${c.name}${c.fake ? ' <small style="opacity:.6">startup</small>' : ''} <small style="opacity:.6" title="${here.length} đang có mặt / quy mô ${c.want} người (${c.n} tiến trình)">👤${here.length}/${c.want}</small></span>
      <span class="stars" title="Hạng ${c.stars || 1}/10 (ngân sách + quy mô)">${starsHTML(c.stars)}</span><span class="st" title="${satIcon(c.key)} hài lòng ${Math.round(G.sat[c.key] ?? 60)}">${satIcon(c.key)} ${ls.length ? `🏢${ls.length} · $${fmt(rent)}/ph` : '<span style="opacity:.6">chưa thuê</span>'}</span></div>`;
  }).join('') || '<i style="opacity:.7">Chưa có công ty nào…</i>';
}
$('list').addEventListener('click', ev => { const row = ev.target.closest('.row'); if (!row) return; const r = leasesOf(row.dataset.co)[0]; if (r) { flyTo(r.f, r.cx, r.cz, 40); showCard(r); } else { offerM.style.display = 'grid'; renderOffers(); } });
let sortKey = 'load';
function renderFull() {
  if (!lastData) return;
  const q = $('q').value.toLowerCase();
  const all = lastData.procs.filter(p => !q || p.name.toLowerCase().includes(q) || p.id.includes(q) || (p.co || '').includes(q));
  const row = (p, cls) => { const e = emps.get(p.id) || crew.get(p.id); const st = e && !e.gone ? e.status() : reasons.get(p.id) || '';
    return `<tr class="${cls} ${e ? '' : 'out'}" data-id="${p.id}"><td>${p.name}</td><td><span class="dot" style="display:inline-block;background:${DEPTS[p.cat].color}"></span> ${CAT_NAMES[p.cat]}</td><td>${p.load.toFixed(1)}%</td><td>${(p.gpu || 0).toFixed(0)}%</td><td>${p.memMB} MB</td><td>${p.procs}</td><td>${st}</td></tr>`; };
  let h = `<tr><th data-k="name">Tên</th><th>Nhóm</th><th data-k="load">CPU</th><th data-k="gpu">GPU</th><th data-k="memMB">RAM</th><th data-k="procs">Tiến trình</th><th>Trạng thái</th></tr>`;
  const key = p => sortKey === 'name' ? 0 : -(p[sortKey] || 0), srt = a => a.sort((a, b) => sortKey === 'name' ? a.name.localeCompare(b.name) : key(a) - key(b));
  for (const c of [...COS.values()].filter(c => !c.fake)) { const ps = all.filter(p => p.co === c.key); if (!ps.length) continue;
    h += `<tr class="mgr"><td colspan="7">${logoHTML(c.key)} <b>${c.name}</b> · ${ps.length} nhân viên · ${leasesOf(c.key).map(r => r.name).join(', ') || 'chưa thuê phòng'} · ngân sách $${fmt(c.budget)}</td></tr>`;
    for (const p of srt(ps)) h += row(p, 'sub'); }
  const rest = all.filter(p => !p.co); if (rest.length) { h += `<tr class="mgr"><td colspan="7">🧰 <b>Việc vặt</b> (tiến trình không thuộc app nào)</td></tr>`; for (const p of srt(rest)) h += row(p, 'sub'); }
  $('fullT').innerHTML = h;
}
$('fullT').addEventListener('click', e => { const th = e.target.closest('th'); if (th?.dataset.k) { sortKey = th.dataset.k; renderFull(); } const tr = e.target.closest('tr[data-id]'); const em = tr && emps.get(tr.dataset.id); if (em) { S.panel = 'main'; applyPanel(); focus(em); } });
$('q').oninput = renderFull;
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { const m = b.closest('.modal'); m.style.display = 'none'; if (m.id === 'fullM') { S.panel = 'main'; saveSettings(); applyPanel(); } });
applyPanel();

// settings
const CATS_DESC = { app: 'Chrome, Edge, Photoshop, Discord… (có cửa sổ)', dev: 'Python, Node, Docker, PowerShell…', security: 'Defender, Secure System, LSASS…', system: 'svchost, dwm, kernel… (nhiều!)', background: 'Dịch vụ, updater, helper… (rất nhiều, dễ lag)' };
$('cats').innerHTML = Object.entries(DEPTS).map(([k, c]) => `<label class="opt"><input type="checkbox" data-c="${k}" ${S.cats[k] ? 'checked' : ''}><span class="dot" style="background:${c.color}"></span><span>${CAT_NAMES[k]}<br><span class="d">${CATS_DESC[k]}</span></span></label>`).join('');
$('cats').addEventListener('change', e => { S.cats[e.target.dataset.c] = e.target.checked; saveSettings(); lastData && applyData(lastData); });
const bindRange = (id, key, f) => { const el = $(id), v = $(id + 'v'); el.value = S[key]; v.textContent = f(S[key]); el.oninput = () => { S[key] = +el.value; v.textContent = f(S[key]); saveSettings(); lastData && applyData(lastData); }; };
bindRange('maxN', 'maxN', v => v);
$('names').checked = S.names; $('names').onchange = e => { S.names = e.target.checked; saveSettings(); };
$('shadows').checked = S.shadows; $('shadows').onchange = e => { S.shadows = e.target.checked; saveSettings(); renderer.shadowMap.enabled = S.shadows && S.perf !== 'eco'; scene.traverse(o => o.material && (o.material.needsUpdate = true)); };
$('setBtn').onclick = () => $('setM').style.display = 'grid';
let resetting = false;
// styled confirm dialog (instead of the browser's plain confirm box)
function askConfirm({ icon = '⚠️', title, text, ok = 'Đồng ý', cancel = 'Huỷ', danger = false }) {
  return new Promise(done => {
    const m = document.createElement('div'); m.className = 'modal askM'; m.style.cssText = 'display:grid;z-index:9000';
    m.innerHTML = `<div class="box" style="width:min(420px,92vw);text-align:center">
      <div style="font-size:46px;line-height:1;margin:6px 0 10px">${icon}</div>
      <h2 style="justify-content:center;margin:0 0 8px">${title}</h2>
      <p style="opacity:.8;margin:0 0 20px;line-height:1.5">${text}</p>
      <div style="display:flex;gap:10px;justify-content:center">
        <button class="btn" data-a="0" style="min-width:120px;justify-content:center">${cancel}</button>
        <button class="btn askOk${danger ? ' danger' : ''}" data-a="1" style="min-width:120px;justify-content:center"><b>${ok}</b></button>
      </div></div>`;
    const end = v => { m.remove(); removeEventListener('keydown', key); done(v); };
    const key = e => { if (e.key === 'Escape') end(false); if (e.key === 'Enter') end(true); };
    m.onclick = e => { if (e.target === m) end(false); const b = e.target.closest('[data-a]'); if (b) end(b.dataset.a === '1'); };
    addEventListener('keydown', key); document.body.appendChild(m); m.querySelector('[data-a="0"]').focus();
  });
}
$('reset').onclick = async () => { if (!await askConfirm({ icon: '🏚️', title: 'Chơi lại từ đầu?', text: 'Toàn bộ tòa nhà, tiền, công ty đang thuê và tiến độ nhiệm vụ sẽ bị <b>xoá vĩnh viễn</b>. Không thể hoàn tác.', ok: 'Xoá & chơi lại', cancel: 'Giữ lại', danger: true })) return; resetting = true; localStorage.removeItem('appcorpGame'); localStorage.removeItem('appcorpClock'); await fetch('/api/save', { method: 'POST', body: 'null' }).catch(() => {}); location.reload(); };

// ---------------- camera / picking ----------------
let fly = null;
function flyTo(f, x, z, dist) { setView(f); fly = { tgt: new THREE.Vector3(x, f * FH, z), dist, t: 0 }; }
function focus(e) { flyTo(e.outside ? 0 : e.floorNow(), e.g.position.x, e.g.position.z, 30); }
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let lastPick = 0, downAt = null;
const isVisible = o => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
renderer.domElement.addEventListener('pointermove', ev => {
  const now = performance.now(); if (now - lastPick < 70) return; lastPick = now;
  mouse.set(ev.clientX / innerWidth * 2 - 1, -ev.clientY / innerHeight * 2 + 1); ray.setFromCamera(mouse, cam);
  const hit = ray.intersectObjects(pickables.filter(isVisible), false)[0], tip = $('tip');
  if (!hit) { tip.style.display = 'none'; return; }
  const p = hit.object.userData.person; tip.style.display = 'block'; tip.style.left = ev.clientX + 14 + 'px'; tip.style.top = ev.clientY + 10 + 'px';
  if (p.role) { tip.innerHTML = `${ROLES[p.role].icon} <b>${ROLES[p.role].name}</b>${p.p ? `<br>${p.p.name} <span style="opacity:.7">(${p.p.key})</span> · CPU ${p.p.load.toFixed(1)}% · RAM ${p.p.memMB} MB` : ''}`; return; }
  const c = COS.get(p.p.co);
  tip.innerHTML = `<b>${p.p.boss0 ? '👔 ' : ''}${p.p.name}</b> <span style="opacity:.7">(${p.p.key}${p.p.fake ? '' : ' · pid ' + p.id.split(':').pop()})</span><br>🏢 ${c?.name || p.p.co}${p.p.duty === 'ot' ? ' · 🌙 <b>tăng ca</b>' : ''}<br>CPU ${p.load.toFixed(1)}% · GPU ${(p.gpu || 0).toFixed(0)}% · RAM ${p.p.memMB} MB<br>${p.status()}`;
});
renderer.domElement.addEventListener('pointerdown', e => downAt = [e.clientX, e.clientY]);
renderer.domElement.addEventListener('pointerup', ev => {
  if (!downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 5) return;
  mouse.set(ev.clientX / innerWidth * 2 - 1, -ev.clientY / innerHeight * 2 + 1); ray.setFromCamera(mouse, cam);
  const pp = ray.intersectObjects(pickables.filter(isVisible), false)[0];
  if (pp) { followPerson(pp.object.userData.person); return; }
  if (isVisible(dish) && ray.intersectObject(dish, true).length) { stopFollow(); netOpen = true; netCard(); return; }
  // pick by where the ray meets the floor being viewed (exact for every floor and camera angle)
  let hitRoom = null;
  if (view !== NF) { const y = view * FH + .05, d = ray.ray.direction, o = ray.ray.origin;
    if (Math.abs(d.y) > 1e-4) { const t = (y - o.y) / d.y; if (t > 0) { const x = o.x + d.x * t, z = o.z + d.z * t;
      hitRoom = ROOMS.find(r => r.f === view && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) || null; } } }
  showCard(hitRoom);
});

// ---------------- loop ----------------
const CAMS = [
  // fit: how much of the floor (half-size ≈ 40 × 24 m) must be on screen; the distance is worked out from the window's shape
  { k: 'iso', icon: '🎯', name: 'Mặc định', az: -.72, pol: .86, fit: 1, tx: 0, tz: 0 },
  { k: 'se', icon: '↗️', name: 'Góc Đông Nam', az: .72, pol: .86, fit: 1, tx: 0, tz: 0 },
  { k: 'close', icon: '🔍', name: 'Cận cảnh', az: -.72, pol: .95, fit: .42, tx: -4, tz: 6 },
  { k: 'top', icon: '⬇️', name: 'Từ trên xuống', az: 0, pol: .26, fit: 1, tx: 0, tz: 0, top: true },
  { k: 'wide', icon: '🏙️', name: 'Toàn cảnh', az: -.5, pol: 1.02, fit: 1.9, tx: 0, tz: 0 },
];
let camFly = null;
function camDist(c) {
  const v = THREE.MathUtils.degToRad(cam.fov) / 2, h = Math.atan(Math.tan(v) * cam.aspect);
  // seen from this angle the floor looks HX wide and HZ deep (top view: plain footprint)
  const HX = 40 * c.fit, HZ = (c.top ? 24 : 24 * Math.cos(c.pol) + 10 * Math.sin(c.pol)) * c.fit;
  return Math.max(HX / Math.tan(h), HZ / Math.tan(v)) * 1.08;
}
function camOffset(c) { const d = camDist(c); return new THREE.Vector3(Math.sin(c.pol) * Math.sin(c.az), Math.cos(c.pol), Math.sin(c.pol) * Math.cos(c.az)).multiplyScalar(d); }
let camNow = null;
function setCam(c, instant) {
  camNow = c; const to = camOffset(c), tgt = new THREE.Vector3(c.tx, (view >= NF ? NF - 1 : view) * FH + 1, c.tz);
  if (instant) { controls.target.copy(tgt); cam.position.copy(tgt).add(to); controls.update(); return; }
  camFly = { from: cam.position.clone().sub(controls.target), to, t: 0, tFrom: controls.target.clone(), tTo: tgt };
}
addEventListener('resize', () => { if (camNow && !camFly) setTimeout(() => setCam(camNow, true), 50); });
{
  const bar = document.createElement('div'); bar.id = 'camBar';
  bar.style.cssText = 'position:fixed;right:10px;bottom:12px;display:flex;gap:6px;z-index:6';
  bar.innerHTML = CAMS.map((c, i) => `<button class="btn" data-cam="${i}" title="${c.name}" style="min-width:44px;padding:6px 8px"><b>${c.icon}</b></button>`).join('');
  document.body.append(bar);
  bar.addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (b) setCam(CAMS[+b.dataset.cam]); });
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const n = +e.key; if (n >= 1 && n <= CAMS.length && !e.ctrlKey) setCam(CAMS[n - 1]); });
}
setCam(CAMS[0], true);
setView(0);
fetchProcs(); setInterval(fetchProcs, 2000);
setInterval(() => { // team meetings: each company has its own slot (changes daily); the whole team attends
  const h = hourNow(), now = performance.now();
  for (const c of COS.values()) {
    const m = meetSlot(c.key); if (m == null || h < m || h > m + .15 || c.meetDay === CLOCK.day) continue;
    c.meetDay = CLOCK.day;
    const team = [...emps.values()].filter(e => e.p.co === c.key && !e.leaving && !e.outside); if (team.length < 2) continue;
    const free = r => r.spots.filter(s => s.kind === 'meet' && !s.owner).length;
    const room = ROOMS.filter(r => r.type === 'meeting' && r.level && r.f < bstate.floorsOpen).sort((a, b) => free(b) - free(a))[0];
    team.forEach(e => { e.meetRoom = room; e.meetUntil = now + .75 / CLOCK.speed * 1000; });
    toast(`🗣️ <b>${c.name}</b> họp team (${team.length} người)${room ? ' ở ' + room.name : ''}`);
  }
}, 1000);
const roomLights = new Map();
function otLights() {
  const off = lightsOff();
  for (const r of ROOMS) { if (r.type !== 'office') continue; const n = off ? [...emps.values()].filter(e => e.desk?.room === r && e.act === 'desk').length : 0; let L = roomLights.get(r.id);
    if (n && !L) { L = new THREE.PointLight('#fff1c9', 0, Math.max(r.W, r.D) * 1.1, 1.2); L.position.set(r.cx, 2.7, r.cz); floors[r.f].g.add(L); roomLights.set(r.id, L); }
    if (L) L.intensity = n ? 3 + n * .4 : 0; }
}
const lightsOff = () => { const h = hourNow(); return h < 7 || h >= 18.6 || CLOCK.day % 7 === 0; };
let dn = dayNight(1, lightsOff()), dnT = 0, hudT = 0, signT = 0;
const clock = new THREE.Clock();
// ---- performance: frame cap (lower when you're away / in screensaver), adaptive resolution
const PERF = { eco: { fps: 30, pr: 1, sh: 1024 }, balanced: { fps: 50, pr: 1.25, sh: 1536 }, high: { fps: 0, pr: 1.5, sh: 2048 } };
// screensaver: draw the building only, without names, company signs, speech bubbles, cash pops, auras, spotlight…
// (hidden just for the render, then restored, so the game's own show/hide logic is untouched)
const zenTmp = [];
function zenHide() {
  zenTmp.length = 0;
  scene.traverse(o => { if (o.visible && (o.isSprite || o.userData.fx)) zenTmp.push(o); });
  for (const e of emps.values()) if (e.aura?.visible) zenTmp.push(e.aura);
  for (const o of zenTmp) o.visible = false;
  return zenTmp;
}
// ---- tilt-shift (miniature look): sharp band across the middle, blur above and below
renderer.info.autoReset = false;
// Tilt-shift, cheap version: scene once at full res (MSAA, so it stays sharp and smooth), blur only at HALF res,
// then one composite pass that mixes sharp/blurred by screen height and applies tone mapping + sRGB.
let TS = null;
function tiltRender() {
  const pr = renderer.getPixelRatio(), W = Math.max(2, Math.round(innerWidth * pr)), H = Math.max(2, Math.round(innerHeight * pr));
  if (!TS) {
    const opt = { type: THREE.HalfFloatType };
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, o: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform vec2 o; varying vec2 vUv; void main(){
        vec4 s = texture2D(t, vUv) * .2270270270;
        s += (texture2D(t, vUv + o * 1.3846153846) + texture2D(t, vUv - o * 1.3846153846)) * .3162162162;
        s += (texture2D(t, vUv + o * 3.2307692308) + texture2D(t, vUv - o * 3.2307692308)) * .0702702703;
        gl_FragColor = s; }` });
    const comp = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, band: { value: .28 }, toneMappingExposure: { value: 1 } }, vertexShader: vs, depthTest: false, depthWrite: false,

      fragmentShader: `
        uniform sampler2D a, b; uniform float band; varying vec2 vUv; void main(){
        float k = smoothstep(0.0, 0.5 - band, abs(.5 - vUv.y) - band);
        gl_FragColor = k > 0.0 ? mix(texture2D(a, vUv), texture2D(b, vUv), k) : texture2D(a, vUv);
        gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
        gl_FragColor = linearToOutputTexel(gl_FragColor); }` });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
    const qs = new THREE.Scene(); qs.add(quad);
    TS = { full: new THREE.WebGLRenderTarget(2, 2, { ...opt, samples: 4 }), h1: new THREE.WebGLRenderTarget(2, 2, opt), h2: new THREE.WebGLRenderTarget(2, 2, opt), blur, comp, quad, qs, oc: new THREE.OrthographicCamera(), W: 0, H: 0 };
  }
  if (TS.W !== W || TS.H !== H) { TS.W = W; TS.H = H; TS.full.setSize(W, H); const w2 = W >> 1 || 1, h2 = H >> 1 || 1; TS.h1.setSize(w2, h2); TS.h2.setSize(w2, h2); }
  const pass = (m, to) => { TS.quad.material = m; renderer.setRenderTarget(to); renderer.render(TS.qs, TS.oc); };
  renderer.setRenderTarget(TS.full); renderer.render(scene, cam);

  const iw = 1 / TS.h1.width, ih = 1 / TS.h1.height;
  TS.blur.uniforms.t.value = TS.full.texture; TS.blur.uniforms.o.value.set(iw, 0); pass(TS.blur, TS.h1);
  TS.blur.uniforms.t.value = TS.h1.texture; TS.blur.uniforms.o.value.set(0, ih); pass(TS.blur, TS.h2);
  TS.comp.uniforms.a.value = TS.full.texture; TS.comp.uniforms.b.value = TS.h2.texture; TS.comp.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
  pass(TS.comp, null);

}
// GPU time of the game's own frames (WebGL timer query), turned into "% of GPU" = GPU-ms per second / 10
const GQ = (() => {
  const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), q = { pct: null, k: 0, ms: 0, n: 0, t0: performance.now(), pend: [] };
  q.begin = () => { if (!ext || q.k++ % 10 || q.pend.length > 4) return null; const o = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, o); return o; };
  q.end = o => { if (!o) return; gl.endQuery(ext.TIME_ELAPSED_EXT); q.pend.push(o);
    while (q.pend.length && gl.getQueryParameter(q.pend[0], gl.QUERY_RESULT_AVAILABLE)) { const a = q.pend.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { q.ms += gl.getQueryParameter(a, gl.QUERY_RESULT) / 1e6; q.n++; } gl.deleteQuery(a); }
    const now = performance.now(); if (now - q.t0 > 1000 && q.n) { q.pct = Math.min(100, q.ms / q.n * (PF.fpsNow || 60) / 10); q.ms = q.n = 0; q.t0 = now; } };
  return q;
})();
const PF = { n: 0, t: 0, cpu: 0, gpuSub: 0, hist: [] };
let lastFrame = 0, lastInput = performance.now(), fpsAcc = 0, fpsN = 0, prNow = 0;
addEventListener('pointermove', () => lastInput = performance.now(), { passive: true }); addEventListener('pointerdown', () => lastInput = performance.now(), { passive: true }); addEventListener('wheel', () => lastInput = performance.now(), { passive: true }); addEventListener('keydown', () => lastInput = performance.now());
// auto graphics: when the PC can't keep up, step down one notch at a time; step back up when it's comfortable for a while
const AUTO_STEPS = [
  ['Tắt hiệu ứng tilt-shift', () => S.tilt = false, () => S.tilt = true],
  ['Đồ hoạ: Cân bằng', () => { S.perf = 'balanced'; applyPerf(); }, () => { S.perf = 'high'; applyPerf(); }],
  ['Tắt hiệu ứng thời tiết', () => S.wxFx = false, () => S.wxFx = true],
  ['Ẩn tiến trình Hệ thống, Nền', () => { S._catsWas = { system: S.cats.system, background: S.cats.background }; S.cats.system = S.cats.background = false; }, () => { if (S._catsWas) Object.assign(S.cats, S._catsWas); }],
  ['Đồ hoạ: Tiết kiệm, tắt đổ bóng', () => { S.perf = 'eco'; S.shadows = false; applyPerf(); }, () => { S.perf = 'balanced'; S.shadows = true; applyPerf(); }],
  ['Giảm số nhân viên tối đa', () => { S._maxWas = S.maxN; S.maxN = Math.max(20, Math.round(S.maxN * .7)); }, () => { if (S._maxWas) S.maxN = S._maxWas; }],
];
let slowN = 0, fastN = 0;
function autoPerfTick(fps, cap) {
  if (!S.autoPerf || document.hidden || zen) return;
  if (fps < cap * .55) { fastN = 0; if (++slowN >= 3 && (S.autoLvl || 0) < AUTO_STEPS.length) { slowN = 0; const st = AUTO_STEPS[S.autoLvl = S.autoLvl || 0]; S.autoLvl++; st[1](); syncPerfUI(); log(`⚙️ Máy đang hơi nặng nên game tự giảm bớt: ${st[0].toLowerCase()}.`); } }
  else if (fps > cap * .9) { slowN = 0; if (++fastN >= 40 && S.autoLvl > 0) { fastN = 0; const st = AUTO_STEPS[--S.autoLvl]; st[2](); syncPerfUI(); } }
  else slowN = Math.max(0, slowN - 1);
}
function syncPerfUI() {
  saveSettings(); $('perf').value = S.perf; $('tilt').checked = !!S.tilt; $('shadows').checked = !!S.shadows; if ($('maxN')) { $('maxN').value = S.maxN; $('maxN').dispatchEvent(new Event('input')); }
  document.querySelectorAll('#cats [data-c]').forEach(c => c.checked = !!S.cats[c.dataset.c]); lastData && applyData(lastData);
  $('autoPerfV').textContent = S.autoLvl ? `(đã hạ ${S.autoLvl} bậc)` : '';
}
function applyPerf() {
  const P = PERF[S.perf || 'balanced']; prNow = Math.min(devicePixelRatio, P.pr); renderer.setPixelRatio(prNow);
  if (sun.shadow.mapSize.x !== P.sh) { sun.shadow.mapSize.set(P.sh, P.sh); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  renderer.shadowMap.enabled = S.shadows && S.perf !== 'eco'; scene.traverse(o => o.material && (o.material.needsUpdate = true));
  renderer.shadowMap.type = S.perf === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; renderer.shadowMap.needsUpdate = true;
}
if (!S.perf) S.perf = 'high'; if (S.autoPerf == null) S.autoPerf = true; if (S.wxFx == null) S.wxFx = true;
applyPerf();
if (S.tilt == null) S.tilt = true; $('tilt').checked = !!S.tilt; $('tilt').onchange = e => { S.tilt = e.target.checked; saveSettings(); };
{ // FPS limit picker: ‹ 30 · 60 · 90 · 120 · không giới hạn ›
  const OPTS = [30, 60, 90, 120, 0], el = $('fpsCap'), lab = el.querySelector('b');
  if (S.fpsCap == null) S.fpsCap = 60;
  const show = () => lab.textContent = S.fpsCap ? S.fpsCap + ' FPS' : 'Không giới hạn';
  el.onclick = e => { const d = e.target.closest('[data-d]'); if (!d) return; let i = OPTS.indexOf(S.fpsCap); i = (i + +d.dataset.d + OPTS.length) % OPTS.length; S.fpsCap = OPTS[i]; saveSettings(); show(); };
  show();
}
$('autoPerf').checked = !!S.autoPerf; $('autoPerf').onchange = e => { S.autoPerf = e.target.checked; saveSettings(); };
$('perf').value = S.perf || 'balanced'; $('perf').onchange = e => { S.perf = e.target.value; S.autoLvl = 0; S.wxFx = true; saveSettings(); applyPerf(); };
renderer.setAnimationLoop(() => {
  const nowF = performance.now(), P = PERF[S.perf || 'balanced'];
  let cap = S.fpsCap != null ? S.fpsCap : P.fps; if (zen) cap = Math.min(cap || 60, 30); else if (!document.hasFocus()) cap = Math.min(cap || 60, 20); else if (nowF - lastInput > 60000) cap = Math.min(cap || 60, 24); else if (nowF - lastInput > 3000) cap = Math.min(cap || 60, 30);   // idle: smooth enough to watch, half the GPU work; any input = full speed again   // nobody touching → fewer frames, cooler PC
  if (cap && nowF - lastFrame < 1000 / cap - 2) return;
  const fd = nowF - lastFrame; lastFrame = nowF; PF.n++; if (fd < 1000) PF.t += fd;
  if (fd < 200) { fpsAcc += fd; if (++fpsN >= 90) { const fps = 1000 * fpsN / fpsAcc; fpsAcc = fpsN = 0;   // adaptive resolution: drop pixels when struggling
    autoPerfTick(fps, cap || 60);
    if (fps < (cap || 60) * .6 && prNow > .75) { prNow = Math.max(.75, prNow - .25); renderer.setPixelRatio(prNow); } else if (fps > (cap || 60) * .92 && prNow < Math.min(devicePixelRatio, P.pr)) { prNow = Math.min(Math.min(devicePixelRatio, P.pr), prNow + .25); renderer.setPixelRatio(prNow); } } }
  const dt = Math.min(clock.getDelta(), .2), now = performance.now(), t = clock.elapsedTime;
  const T = lastData?.totals || {};
  const env = env0; Object.assign(env, { blackout: false, pets, bossAway, hot: (T.gpu?.temp || 0) > 75 || (T.cpu || 0) > 85 || WX.type === 'heat', wx: WX.type });
  busState.demand = 0;
  for (const [id, e] of emps) {
    if (e.gone) { e.dispose(); emps.delete(id); continue; }
    e.tick(dt, now, env);
  }
  tickClock(dt);
  for (const [id, s] of crew) { if (s.gone) { s.dispose(); crew.delete(id); continue; } s.tick(dt, now, env); }
  for (const [id, sp] of signs) { const r = ROOMS.find(q => q.id === id); sp.visible = view !== NF && r.f === view; }
  for (const r of ROOMS) if (r.lockSprite) r.lockSprite.visible = r.f === view;
  for (const p of pets) p.tick(dt, now);
  for (const p of people) { const f = p.floorNow(); p.g.visible = p.hidden ? false : p.outside || (p.g.position.z > Z1 + .4 && f === 0) ? true : view === NF ? false : f <= view && f < bstate.floorsOpen; }
  for (const p of people) if (p.label && p.g.visible && !(p.outside || (p.g.position.z > Z1 + .4 && p.floorNow() === 0)) && p.floorNow() !== view) p.label.visible = false;
  for (const p of pets) p.g.visible = view !== NF && p.f <= view && p.f < bstate.floorsOpen;
  fxTick(dt, now);
  updateBuilding(t, { ok: !blackout, cpu: T.cpu || 0 });
  updateWorld(dt, t, T);
  for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.life -= dt; p.s.position.y += dt * 1.2; p.s.material.opacity = Math.min(1, p.life); if (p.life <= 0) { scene.remove(p.s); popPool.push(p.s); pops.splice(i, 1); } }
  weatherTick(dt); dnT += dt; if (dnT > .1) { dnT = 0; dn = dayNight(blackout ? .4 : S._saving ? .7 : 1, lightsOff()); otLights(); }
  signT += dt; if (signT > .1) { signT = 0; signTick(now); }
  fireAnim(t);
  hudT += dt; if (hudT > .5) { hudT = 0; renderHUD(); }
  followTick(dt);
  for (const c of CARS) c.visible = view === NF || c.position.y < view * FH + 1;
  if (camFly) { camFly.t = Math.min(1, camFly.t + dt / .8); const e = camFly.t * camFly.t * (3 - 2 * camFly.t); if (camFly.tTo) controls.target.lerpVectors(camFly.tFrom, camFly.tTo, e); const o = camFly.from.clone().lerp(camFly.to, e); o.setLength(camFly.from.length() + (camFly.to.length() - camFly.from.length()) * e); cam.position.copy(controls.target).add(o); if (camFly.t >= 1) camFly = null; }
  if (fly) {
    fly.t += dt; const off = cam.position.clone().sub(controls.target);
    controls.target.lerp(fly.tgt, Math.min(1, dt * 5)); cam.position.copy(controls.target).add(off);
    const L = off.length(); if (fly.dir) off.normalize().lerp(fly.dir, Math.min(1, dt * 1.2)).normalize().multiplyScalar(L);
    off.setLength(L + (fly.dist - L) * Math.min(1, dt * (fly.dir ? 1.2 : 4))); cam.position.copy(controls.target).add(off); if (fly.t > (fly.dir ? 4 : 1.5)) fly = null;
  }
  // perf: the sun's shadow map only needs refreshing a few times a second (most geometry is static)
  renderer.shadowMap.autoUpdate = false; shT += dt; if (shT > .5 || camFly || fly) { shT = 0; renderer.shadowMap.needsUpdate = true; }  // only moving cars need it often; 2×/s is plenty
  spotTick();
  controls.update(); const zh = zen ? zenHide() : null; const r0 = performance.now(); renderer.info.reset(); const gq = GQ.begin(); if (S.tilt) tiltRender(); else renderer.render(scene, cam); GQ.end(gq); if (!booted && ++bootN > 20) { booted = true; window.__bootDone?.(); } PF.cpu += performance.now() - nowF; PF.gpuSub += performance.now() - r0; if (zh) for (const o of zh) o.visible = true;
});
// ===================== real-machine events (A) =====================
const NETAPPS = /edge|chrome|firefox|brave|opera|discord|zalo|telegram|slack|teams|zoom|messenger|steam|spotify|chatgpt|claude|onedrive|dropbox/i;
let ambFor = new Map(), lastBat = null, lastDiskWarn = 0, lastCrisis = 0, offlineSince = 0;
const fired = new Set();
setInterval(() => {
  const now = performance.now(), T = lastData?.totals || {};
  // A1 hung apps → collapse → ambulance; recovered or carried away
  const hungCos = new Set([...emps.values()].filter(e => e.p.hung && !e.hidden && !e.gone).map(e => e.p.co));
  for (const co of hungCos) if (!ambFor.has(co)) { ambFor.set(co, now); toast(`🚑 <b>${COS.get(co)?.name || co}</b> bị treo (Not responding)! Nhân viên ngất xỉu, gọi xe cứu thương.`); }
  for (const [co, t0] of ambFor) if (!hungCos.has(co)) ambFor.delete(co);
  ambulance(ambFor.size > 0);
  if (ambState.parked) for (const e of emps.values()) if (e.p.hung && e.faintAt && e.t - e.faintAt > 10 && !e.gone) { e.say('🚑', '', 2); e.gone = true; }
  // A4 RAM crisis
  const ram = T.memTotal ? T.memUsed / T.memTotal : 0;
  if (ram > .9 && now - lastCrisis > 120000) { lastCrisis = now; toast(`🪑 <b>Khủng hoảng chỗ ngồi!</b> RAM máy ${(ram * 100).toFixed(0)}%: bàn nào cũng chất đầy hồ sơ.`); }
  // A5 battery: on battery the building saves power (dimmer lights)
  const bat = T.bat; const onBat = !!(bat && !bat.ac);
  if (lastBat !== null && onBat !== lastBat) toastS(onBat ? `🔋 Máy đang chạy pin (${bat.pct}%): tòa nhà chuyển chế độ tiết kiệm điện` : '🔌 Đã cắm sạc: điện bình thường');
  lastBat = onBat; S._saving = onBat;
  // A6 disk nearly full → storage boxes pile up
  const drives = T.drives || [], worst = drives.reduce((a, d) => Math.max(a, 1 - d.free / d.size), 0); storagePile(worst);
  const full = drives.filter(d => d.free / d.size < .1);
  // A7 offline: network apps can't work
  const online = T.online !== false;
  if (!online && !offlineSince) { offlineSince = now; toast('📵 <b>Mất mạng!</b> Chảo vệ tinh ngừng quay, nhân viên các app mạng ngồi chờ.'); }
  if (online && offlineSince) { offlineSince = 0; toastS('📶 Có mạng trở lại'); }
  for (const e of emps.values()) { e.offline = !online && NETAPPS.test(e.p.co || ''); if (e.offline && Math.random() < .08) e.say('📶', '❌ Mất mạng rồi…', 3); }
  renderMachineAlerts(hungCos, full, online, onBat, bat);
}, 1000);
function renderMachineAlerts(hungCos, full, online, onBat, bat) {
  const el = $('alerts'); if (!el) return;
  const extra = [...[...hungCos].map(co => `<button class="al" style="background:#7c3aed">🚑 ${COS.get(co)?.name || co} <small>treo</small></button>`),
    online ? '' : '<button class="al" style="background:#334155">📵 <small>mất mạng</small></button>', onBat ? `<button class="al" style="background:#166534">🔋 ${bat.pct}%</button>` : ''].join('');
  let box = $('alerts2'); if (!box) { box = document.createElement('div'); box.id = 'alerts2'; box.style.cssText = 'position:fixed;top:84px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:8'; document.body.append(box); }
  if (box.dataset.h !== extra) { box.innerHTML = extra; box.dataset.h = extra; }
  box.onclick = ev => { if (ev.target.closest('.al')?.textContent.includes('🚑')) { const e = [...emps.values()].find(e => e.p.hung); if (e) focus(e); } };
}
// A4 desk clutter: paper stacks / file boxes grow with the app's RAM
const clutterM = [new THREE.MeshStandardMaterial({ color: '#f4f1ea' }), new THREE.MeshStandardMaterial({ color: '#c9a66b' })], clutterG = new THREE.BoxGeometry(1, 1, 1);
function clutterTick() {
  const ram = lastData?.totals?.memTotal ? lastData.totals.memUsed / lastData.totals.memTotal : 0;
  for (const e of emps.values()) {
    const n = e.act === 'desk' && e.seated ? Math.min(5, Math.floor((e.p.memMB || 0) / 250) + (ram > .9 ? 2 : 0)) : 0;
    if (!e.clutter && n) { e.clutter = new THREE.Group(); e.g.add(e.clutter); for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(clutterG, clutterM[i % 2]); const box = i % 2; m.scale.set(box ? .32 : .3, box ? .22 : .05 + i * .02, box ? .24 : .22); m.position.set((i < 3 ? .55 : -.55) + (i % 3) * .02, .78 + (i % 3) * (box ? .22 : .06), .55); e.clutter.add(m); } }
    if (e.clutter) e.clutter.children.forEach((m, i) => m.visible = i < n);
  }
}
setInterval(clutterTick, 1500);

// ===================== B7 statistics =====================
G.stats ||= { min: [], byCo: {}, byHour: Array(24).fill(0) };
let statAcc = 0, statT = 0;
function statTick(rentPerSec) {
  const S7 = G.stats; statAcc += rentPerSec; statT++;
  S7.byHour[Math.floor(hourNow())] += rentPerSec;
  if (G.day) G.day.rent += rentPerSec;
  for (const r of ROOMS) { const L = G.leases[r.id]; if (L && r.working) { const v = L.price / 60 * (r.buff ? 1.3 : 1) * DEV.speed; S7.byCo[L.co] = (S7.byCo[L.co] || 0) + v; if (G.day) G.day.coRent[L.co] = (G.day.coRent[L.co] || 0) + v; } }
  if (statT >= 60) { S7.min.push(Math.round(statAcc)); if (S7.min.length > 120) S7.min.shift(); statAcc = 0; statT = 0; }
}
function statsUI() {
  let m = $('statsM'); if (!m) { m = document.createElement('div'); m.id = 'statsM'; m.className = 'modal'; document.body.append(m); m.onclick = e => { if (e.target === m || e.target.dataset.x) m.style.display = 'none'; }; }
  const S7 = G.stats, cos = Object.entries(S7.byCo).sort((a, b) => b[1] - a[1]).slice(0, 8), maxC = Math.max(1, ...cos.map(c => c[1]));
  const bars = (arr, w, h, col, lab) => { const mx = Math.max(1, ...arr); return `<svg viewBox="0 0 ${w} ${h + 4}" style="display:block;width:100%;height:${h + 4}px" preserveAspectRatio="none">${arr.map((v, i) => { const bw = w / arr.length, bh = v / mx * h; return `<rect x="${i * bw + 1}" y="${h - bh}" width="${Math.max(1, bw - 2)}" height="${bh}" rx="2" fill="${col}"><title>${lab(i)}: $${fmt(v)}</title></rect>`; }).join('')}</svg>`; };
  const nowH = Math.floor(hourNow()), peak = S7.byHour.indexOf(Math.max(...S7.byHour));
  m.innerHTML = `<div class="box" style="width:640px"><h3 style="margin:0 0 10px">📈 Thống kê</h3>
    <b>Tiền thuê mỗi phút</b> <small style="opacity:.7">(${S7.min.length} phút gần nhất)</small>${S7.min.length ? bars(S7.min, 600, 90, '#4ade80', i => `phút ${i + 1}`) : '<p style="opacity:.6">Chưa đủ 1 phút dữ liệu…</p>'}
    <b>Công ty mang lại nhiều tiền nhất</b><div style="margin:6px 0 12px">${cos.map(([k, v]) => `<div style="display:flex;align-items:center;gap:8px;margin:3px 0">${logoHTML(k)}<span style="width:120px;overflow:hidden;white-space:nowrap">${COS.get(k)?.name || k}</span><span style="flex:1;background:#ffffff14;border-radius:6px;height:12px"><i style="display:block;height:100%;border-radius:6px;width:${v / maxC * 100}%;background:${coColor(k)}"></i></span><b>$${fmt(v)}</b></div>`).join('') || '<small style="opacity:.6">Chưa có</small>'}</div>
    <b>Giờ cao điểm trong ngày (giờ game)</b> <small style="opacity:.7">cao nhất ${peak}h · bây giờ ${nowH}h</small>${bars(S7.byHour, 600, 70, '#60a5fa', i => i + 'h')}
    <div style="display:flex;justify-content:space-between;font-size:11px;opacity:.6"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
    <div style="text-align:right;margin-top:10px"><button class="btn" data-x="1">Đóng</button></div></div>`;
  m.style.display = 'grid';
}
{ const b = document.createElement('button'); b.className = 'btn'; b.textContent = '📈'; b.title = 'Thống kê'; $('setBtn').before(b); b.onclick = statsUI; }

// ===================== C3 screensaver / live wallpaper =====================
let zen = false;
function closeAllPanels() {
  $('statsP')?.classList.remove('on'); $('perfP')?.classList.remove('on'); showCard(null);
  document.querySelectorAll('.modal').forEach(m => m.style.display = 'none');
}
// screensaver camera: each floor change picks a different camera move instead of resetting the view
const ZEN_SHOTS = [
  { az: 45, el: 38, dist: 95, rot: .35, name: 'Toàn cảnh chéo' },
  { az: -135, el: 34, dist: 90, rot: -.3, name: 'Góc sau' },
  { az: 0, el: 72, dist: 80, rot: .2, name: 'Từ trên cao' },
  { az: 90, el: 22, dist: 70, rot: .45, name: 'Lia ngang thấp' },
  { az: -60, el: 28, dist: 55, rot: -.5, name: 'Lại gần' },
  { az: 150, el: 45, dist: 60, rot: .4, name: 'Chéo phía tây' },
  { az: 20, el: 18, dist: 38, rot: .6, room: true, name: 'Cận cảnh phòng' },
  { az: -110, el: 30, dist: 32, rot: -.7, room: true, name: 'Ghé thăm văn phòng' },
  { az: 200, el: 55, dist: 42, rot: .5, room: true, name: 'Nhìn xuống bàn làm việc' },
  { az: 70, el: 12, dist: 48, rot: .25, room: true, name: 'Ngang tầm mắt' },
];
let zenLast = -1, zenK0 = 0, zenNext = 0;
function zenShot(f) {
  setView(f);
  let i; do i = Math.floor(Math.random() * ZEN_SHOTS.length); while (i === zenLast && ZEN_SHOTS.length > 1); zenLast = i;
  const Z = ZEN_SHOTS[i], rooms = ROOMS.filter(r => r.f === f && (G.leases[r.id] || r.type !== 'office'));
  const r = Z.room && rooms.length ? rooms[Math.floor(Math.random() * rooms.length)] : null;
  const tgt = r ? new THREE.Vector3(r.cx, f * FH, r.cz) : new THREE.Vector3(-6, f * FH, 2);
  const a = THREE.MathUtils.degToRad(Z.az), e = THREE.MathUtils.degToRad(Z.el);
  fly = null; controls.target.copy(tgt); cam.position.copy(tgt).add(new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).multiplyScalar(Z.dist)); controls.update();
  controls.autoRotateSpeed = Z.rot;
  const lab = document.getElementById('zenFloor'); if (lab) lab.textContent = `Tầng ${f + 1} · ${Z.name}`;
  return Z.name;
}
function setZen(on) {
  zen = on; document.body.classList.toggle('zen', on); controls.autoRotate = on;
  if (on) { closeAllPanels(); zenK0 = 0; zenNext = performance.now() + 12000; zenShot(0); toastS('🌙 Chế độ màn hình chờ · nhấn Esc hoặc Z để thoát'); }
}
{ const st = document.createElement('style'); st.textContent = 'body.zen #top,body.zen #floors,body.zen #staff,body.zen #dock,body.zen #card,body.zen #alerts,body.zen #alerts2,body.zen #toasts,body.zen #toastsL,body.zen #offerWrap,body.zen .camBar,body.zen #cams,body.zen #camBar,body.zen #fps,body.zen #tip{display:none!important}'; document.head.append(st);
  const b = document.createElement('button'); b.className = 'btn'; b.textContent = '🌙'; b.title = 'Màn hình chờ (Z)'; b.onclick = () => setZen(true);
  addEventListener('keydown', e => { if (e.target.closest?.('input,textarea')) return; if (e.key === 'z' || e.key === 'Z') setZen(!zen); else if (e.key === 'Escape' && zen) setZen(false); });
  addEventListener('pointerdown', () => { if (zen) controls.autoRotate = false; });
  if (new URLSearchParams(location.search).has('zen')) setTimeout(() => setZen(true), 1500); }

// ===================== more real-machine signals =====================
let bossAway = false, firstData = true, fgCo = null;
const lastUnread = new Map();
const spot = new THREE.SpotLight('#fff3c4', 0, 9, .45, .5, 1); spot.castShadow = false; scene.add(spot, spot.target);
const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 4.2, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#ffe680', transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide })); cone.userData.fx = true;
cone.visible = false; scene.add(cone);
const machP = document.createElement('div'); machP.id = 'machP';
$('statsP').append(machP);
G.day ||= { d: CLOCK.day, hung: 0, fire: 0, cut: 0, rent: 0, coRent: {}, interview: 0, msgs: 0 };
G.missions ||= {};
const seenFire = new Set(), seenDark = new Set(), seenHung = new Set(), seenIv = new Set();
setInterval(() => {
  const T = lastData?.totals || {}, now = performance.now(), D = G.day;
  // restart of the PC → "Monday morning"
  if (firstData && lastData) { firstData = false; if ((lastData.uptime || 1e9) < 900) toast('🔄 <b>Máy vừa khởi động lại!</b> Cả tòa nhà như sáng thứ Hai: mọi người đổ về cùng lúc.'); }
  // boss away (no mouse/keyboard for 10 min)
  const away = (T.idle || 0) > 600;
  if (away !== bossAway) { bossAway = away; toastS(away ? '🕶️ <b>Sếp vắng nhà</b> (bạn không đụng máy 10 phút): nhân viên bắt đầu lười…' : '👀 Sếp về rồi! Ai nấy vào chỗ'); if (!away) for (const e of emps.values()) if (e.mode === 'idle' && Math.random() < .5) e.say('😳', 'Sếp về!', 2); }
  // app in the foreground = employee of the month spotlight
  const fg = [...COS.values()].find(c => c.fg)?.key || null;
  if (fg !== fgCo) { fgCo = fg; if (fg) toastS(`🎤 Bạn vừa chuyển sang <b>${COS.get(fg)?.name || fg}</b>, nhân viên bên đó được đứng dưới ánh đèn sân khấu.`); }
  // unread counters in window titles "(3)" → message courier
  for (const c of COS.values()) {
    const m = /\((\d+)\)/.exec(c.title || ''), n = m ? +m[1] : 0, was = lastUnread.get(c.key) ?? n;
    if (n > was) { const e = [...emps.values()].find(e => e.p.co === c.key && !e.hidden); if (e) { e.say('📩', `Có ${n - was} tin nhắn mới!`, 4); D.msgs += n - was; } }
    lastUnread.set(c.key, n);
  }
  // stress / happiness: desk work builds it, leisure relieves it
  for (const e of emps.values()) {
    const s = e.stress ?? 20, desk = e.act === 'desk' && e.seated, leis = !desk && e.act && !['wait', 'run'].includes(e.act) && e.mode !== 'work' && e.mode !== 'crunch';
    e.stress = Math.max(0, Math.min(100, s + (desk ? (e.mode === 'crunch' ? .9 : .3) * (T.gpu?.temp > 80 ? 1.3 : 1) : leis ? -1.6 : 0)));
    if (e.stress > 85 && !e.burnSaid) { e.burnSaid = true; e.say('😫', 'Căng thẳng quá, cần nghỉ!', 4); } else if (e.stress < 50) e.burnSaid = false;
  }
  // day log counters
  for (const k of fires.keys()) if (!seenFire.has(k)) { seenFire.add(k); D.fire++; } for (const k of [...seenFire]) if (!fires.has(k)) seenFire.delete(k);
  for (const k of dark.keys()) if (!seenDark.has(k)) { seenDark.add(k); D.cut++; } for (const k of [...seenDark]) if (!dark.has(k)) seenDark.delete(k);
  for (const e of emps.values()) { if (e.faintAt && !seenHung.has(e.id)) { seenHung.add(e.id); D.hung++; } if (e.interview && !seenIv.has(e.id)) { seenIv.add(e.id); D.interview++; } }
  if (CLOCK.day !== D.d) dayEnd();
  missionTick();
  // machine panel
  const row = (i, l, v, x = '') => `<div class="mr"><i>${i}</i><span>${l}</span><b>${v}</b>${x}</div>`;
  const dr = (T.drives || []).map(d => { const u = 1 - d.free / d.size, c = u > .9 ? '#f87171' : u > .8 ? '#fbbf24' : '#4ade80';
    return row('💽', 'Ổ ' + d.id, `${(d.free / 2 ** 30).toFixed(0)} GB trống`, `<div class="mbar"><div style="width:${(u * 100).toFixed(0)}%;background:${c}"></div></div>`); }).join('');
  const mh = dr + row('🌡️', 'Nhiệt độ GPU', `${T.gpu?.temp || '–'}°C`) + (T.cpuTemp ? row('🔥', 'Nhiệt độ CPU', T.cpuTemp + '°C') : '') + row(T.online === false ? '📵' : '📶', 'Mạng', T.online === false ? 'Mất mạng' : 'Đang kết nối')
    + (T.bat ? row(T.bat.ac ? '🔌' : '🔋', 'Pin', T.bat.pct + '%') : '') + row('🖱️', away ? 'Vắng mặt' : 'Không thao tác', Math.floor((T.idle || 0) / 60) + ' phút') + (fg ? row('🎯', 'Đang dùng', COS.get(fg)?.name || fg) : '');
  if (machP.dataset.h !== mh) { machP.innerHTML = mh; machP.dataset.h = mh; }
}, 1000);
function spotTick() {
  const e = fgCo && [...emps.values()].filter(e => e.p.co === fgCo && !e.hidden && !e.outside).sort((a, b) => (b.act === 'desk') - (a.act === 'desk'))[0];
  const on = !!e && (view === NF || e.floorNow?.() === view);
  spot.intensity = on ? 40 : 0; cone.visible = on;
  if (on) { const p = e.g.getWorldPosition(new THREE.Vector3()); spot.position.set(p.x, p.y + 4.5, p.z); spot.target.position.copy(p); cone.position.set(p.x, p.y + 2.1, p.z); }
}
// hide what can't be seen: rooms & people on floors other than the one being viewed
function visTick() {
  for (const r of ROOMS) if (r.group) r.group.visible = view !== NF && r.f === view;
  for (const p of people) if (!p.outside && p.floorNow && !p.hidden) p.g.visible = view !== NF && p.floorNow() === view;
}
setInterval(visTick, 200);
// warm-up: compile every shader and upload every texture of all floors once, so showing a floor later doesn't stall
function prewarm() {
  const saved = [];
  scene.traverse(o => { if (!o.visible && (o.isGroup || o.isMesh)) { saved.push(o); o.visible = true; } });
  try {
    renderer.compile(scene, cam);
    scene.traverse(o => { const ms = o.material ? [].concat(o.material) : []; for (const m of ms) for (const k of ['map', 'normalMap', 'emissiveMap', 'alphaMap']) if (m[k] && !m[k].userData.warm) { renderer.initTexture(m[k]); m[k].userData.warm = true; } });
  } catch (e) { console.warn('prewarm', e); }
  for (const o of saved) o.visible = false;
  visTick();
}
setTimeout(prewarm, 4000); setTimeout(prewarm, 20000);   // again once the late models / employees are in

// ===================== missions =====================
const MISSIONS = [
  ['busy5', '🔥 5 công ty cùng bù đầu', 'Có 5 công ty đang làm việc hết công suất cùng lúc', 3000, () => new Set([...emps.values()].filter(e => e.mode === 'crunch').map(e => e.p.co)).size >= 5],
  ['floors4', '🏢 Mở đủ 4 tầng', 'Mở khóa toàn bộ 4 tầng', 8000, () => bstate.floorsOpen >= 4],
  ['hour1', '⏱️ Trực 1 giờ liên tục', 'Để game chạy 1 giờ không tắt', 5000, () => performance.now() > 3600e3],
  ['rooms10', '🔑 10 phòng có người thuê', 'Cho thuê 10 phòng', 4000, () => Object.keys(G.leases).length >= 10],
  ['vet', '🏅 Có nhân viên kỳ cựu', 'Một app chạy liên tục 6 giờ', 3000, () => [...emps.values()].some(e => (e.p.age || 0) >= 21600)],
  ['happy', '😊 Văn phòng hạnh phúc', '20+ nhân viên, stress trung bình dưới 30', 4000, () => { const a = [...emps.values()].filter(e => !e.hidden); return a.length >= 20 && a.reduce((s, e) => s + (e.stress ?? 20), 0) / a.length < 30; }],
  ['calm', '🧘 30 phút yên bình', 'Không cháy, không cúp điện, không app treo trong 30 phút', 4000, () => { const q = !fires.size && !dark.size && ![...emps.values()].some(e => e.faintAt); calmT = q ? calmT + 1 : 0; return calmT >= 1800; }],
  ['rich', '💰 Thu 1 triệu', 'Có $1.000.000 trong két', 5000, () => G.money >= 1e6],
  ['focus', '🎤 Chuyên tâm', 'Dùng một app liên tục 20 phút', 2000, () => { focT = fgCo && fgCo === focCo ? focT + 1 : 0; focCo = fgCo; return focT >= 1200; }],
  ['offline', '📵 Sống sót khi mất mạng', 'Mạng rớt mà tòa nhà vẫn có thu nhập', 1500, () => lastData?.totals?.online === false && (G.rate || 0) > 0],
];
let calmT = 0, focT = 0, focCo = null;
function missionTick() {
  for (const [id, name, , reward, test] of MISSIONS) if (!G.missions[id] && test()) { G.missions[id] = Date.now(); G.money += reward; toast(`🎯 <b>Hoàn thành nhiệm vụ:</b> ${name} · +$${fmt(reward)}`); saveGame(); }
}
function missionsUI() {
  let m = $('missM'); if (!m) { m = document.createElement('div'); m.id = 'missM'; m.className = 'modal'; document.body.append(m); m.onclick = e => { if (e.target === m || e.target.dataset.x) m.style.display = 'none'; }; }
  const done = MISSIONS.filter(q => G.missions[q[0]]).length;
  m.innerHTML = `<div class="box" style="width:460px"><h3 style="margin:0 0 8px">🎯 Nhiệm vụ <small style="opacity:.7">${done}/${MISSIONS.length}</small></h3>${MISSIONS.map(([id, n, d, r]) => `<div style="display:flex;gap:8px;align-items:center;padding:6px 8px;margin:4px 0;border-radius:8px;background:${G.missions[id] ? '#16653455' : '#ffffff0d'}"><span style="font-size:18px">${G.missions[id] ? '✅' : '⬜'}</span><span style="flex:1"><b>${n}</b><br><small style="opacity:.75">${d}</small></span><b style="color:#86efac">+$${fmt(r)}</b></div>`).join('')}<div style="text-align:right;margin-top:8px"><button class="btn" data-x="1">Đóng</button></div></div>`;
  m.style.display = 'grid';
}
{ const b = document.createElement('button'); b.className = 'btn'; b.textContent = '🎯'; b.title = 'Nhiệm vụ'; $('setBtn').before(b); b.onclick = missionsUI; }

// ===================== competition + end-of-day report =====================
function dayEnd() {
  const D = G.day, rank = Object.entries(D.coRent).sort((a, b) => b[1] - a[1]);
  const top = rank[0], low = rank.length > 2 ? rank[rank.length - 1] : null;
  if (top) { G.crown = top[0]; G.sat[top[0]] = Math.min(100, (G.sat[top[0]] ?? 60) + 5); for (const r of ROOMS) if (G.leases[r.id]) drawSign(r); }
  if (low) G.sat[low[0]] = Math.max(0, (G.sat[low[0]] ?? 60) - 3);
  const emp = [...emps.values()].sort((a, b) => (b.earn || 0) - (a.earn || 0))[0];
  const happy = [...emps.values()].filter(e => !e.hidden), st = happy.length ? happy.reduce((s, e) => s + (e.stress ?? 20), 0) / happy.length : 0;
  let m = $('dayM'); if (!m) { m = document.createElement('div'); m.id = 'dayM'; m.className = 'modal'; document.body.append(m); m.onclick = e => { if (e.target === m || e.target.dataset.x) m.style.display = 'none'; }; }
  let shot = ''; try { renderer.render(scene, cam); shot = renderer.domElement.toDataURL('image/jpeg', .7); } catch {}
  const row = (i, t, v) => `<div style="display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px solid #ffffff14"><span>${i} ${t}</span><b>${v}</b></div>`;
  m.innerHTML = `<div class="box" style="width:520px"><h3 style="margin:0 0 8px">📰 Nhật ký ngày ${D.d}</h3>${shot ? `<img src="${shot}" style="width:100%;border-radius:10px;margin-bottom:8px">` : ''}
    ${row('💵', 'Tiền thuê thu được', '$' + fmt(D.rent))}${row('👑', 'Công ty dẫn đầu', top ? `${COS.get(top[0])?.name || top[0]} ($${fmt(top[1])})` : '–')}${low ? row('📉', 'Công ty đội sổ', `${COS.get(low[0])?.name || low[0]} ($${fmt(low[1])})`) : ''}
    ${row('🌟', 'Nhân viên chăm nhất', emp ? `${emp.p.name}` : '–')}${row('😊', 'Stress trung bình', st.toFixed(0) + '/100')}${row('🔥', 'Số vụ cháy', D.fire)}${row('⚡', 'Số lần cúp điện', D.cut)}${row('🚑', 'Nhân viên ngất (app treo)', D.hung)}${row('📝', 'Phỏng vấn', D.interview)}${row('📩', 'Tin nhắn mới', D.msgs)}
    <div style="text-align:right;margin-top:10px"><button class="btn" data-x="1">Sang ngày mới</button></div></div>`;
  log(`📰 Một ngày làm việc đã kết thúc${top ? `. <b>${COS.get(top[0])?.name || top[0]}</b> là công ty nổi bật nhất hôm nay` : ''}.`);
  G.day = { d: CLOCK.day, hung: 0, fire: 0, cut: 0, rent: 0, coRent: {}, interview: 0, msgs: 0 }; saveGame();
}

// ===================== weather =====================
// s: stress per second (+ worse, - better) · m: productivity multiplier · e/t: mood bubbles
const WMOOD = {
  clear: { s: -.08, m: 1.05, e: '😎', t: ['Trời đẹp quá!', 'Nắng ấm ghê', 'Hôm nay vui ghê'] },
  partly: { s: -.05, m: 1.03, e: '🙂', t: ['Mát mẻ dễ chịu', 'Thời tiết làm việc lý tưởng'] },
  cloudy: { s: 0, m: 1, e: '😐', t: ['Trời âm u nhỉ', 'Hơi buồn ngủ'] },
  overcast: { s: .03, m: .98, e: '😶', t: ['Trời xám xịt…', 'Chán ghê'] },
  fog: { s: .03, m: .97, e: '🌫️', t: ['Sáng nay đi làm suýt lạc', 'Không thấy gì luôn'] },
  drizzle: { s: .02, m: .99, e: '☔', t: ['Mưa lất phất…', 'Muốn uống cà phê nóng'] },
  rain: { s: .05, m: .96, e: '😔', t: ['Mưa buồn quá', 'Ướt hết giày rồi', 'Mưa thế này chỉ muốn ngủ'] },
  heavy: { s: .08, m: .93, e: '😩', t: ['Ngập đường rồi!', 'Về kiểu gì đây…'] },
  storm: { s: .12, m: .9, e: '😨', t: ['Sấm to quá!', 'Mất điện bây giờ…', 'Sợ ghê'] },
  sleet: { s: .07, m: .94, e: '🥶', t: ['Lạnh buốt', 'Vừa mưa vừa tuyết…'] },
  snow: { s: -.03, m: .97, e: '⛄', t: ['Tuyết đẹp quá!', 'Ra nặn người tuyết không?', 'Lạnh mà vui'] },
  blizzard: { s: .12, m: .88, e: '🥶', t: ['Bão tuyết rồi!', 'Không về được nhà luôn'] },
  hail: { s: .1, m: .92, e: '😱', t: ['Mưa đá kìa!', 'Xe tôi ngoài bãi…'] },
  windy: { s: .03, m: .98, e: '💨', t: ['Gió bay cả tóc', 'Gió lồng lộng'] },
  heat: { s: .1, m: .88, e: '🥵', t: ['Nóng chảy mỡ!', 'Bật điều hoà lên đi!', 'Khát nước quá'] },
  dust: { s: .1, m: .9, e: '😷', t: ['Bụi mù mịt', 'Đóng cửa sổ lại!'] },
};
const wxPill = document.createElement('button'); wxPill.className = 'pill'; wxPill.id = 'wxPill'; wxPill.style.cssText = 'cursor:pointer;color:inherit;font:inherit'; wxPill.title = 'Thời tiết';
$('clock').closest('.pill').after(wxPill);
function renderWx() { const T = WTYPES[WX.type]; wxPill.innerHTML = `${T.i} <span>${WX.temp != null ? WX.temp + '°C' : T.n}</span>`; }
wxOn.push(w => { renderWx(); const T = WTYPES[w.type]; toastS(`${T.i} Thời tiết chuyển sang <b>${T.n.toLowerCase()}</b>${w.place ? ` ở ${w.place.split(',')[0]}` : ''}.`); if (T.p === 'rain' || T.p === 'hail' || T.p === 'sleet') for (const e of emps.values()) if (!e.hidden && Math.random() < .08) e.say(T.i, pick(['Mưa rồi!', 'Quên mang ô 😩', 'Trời mưa ngủ ngon ghê', 'Ướt hết rồi!']), 3); if (T.p === 'snow') for (const e of emps.values()) if (!e.hidden && Math.random() < .08) e.say('⛄', pick(['Tuyết rơi kìa!', 'Lạnh quá', 'Ra nặn người tuyết không?']), 3); });
renderWx();
function weatherUI() {
  let m = $('wxM'); if (!m) { m = document.createElement('div'); m.id = 'wxM'; m.className = 'modal'; document.body.append(m); }
  const mode = S.wxMode, L = S.wxLoc;
  m.innerHTML = `<div class="box" style="width:520px"><h3 style="margin:0 0 10px">🌦️ Thời tiết</h3>
    <div style="display:flex;gap:6px;margin-bottom:10px">${[['real', '📍 Thời tiết thật'], ['auto', '🔄 Tự thay đổi'], ['manual', '🎛️ Tự chọn']].map(([k, n]) => `<button class="btn ${mode === k ? 'on' : ''}" data-mode="${k}" style="flex:1">${n}</button>`).join('')}</div>
    ${mode === 'real' ? `<div style="font-size:13px;margin-bottom:8px">${L ? `Đang theo: <b>${L.name}</b>${WX.temp != null ? ` · ${WX.temp}°C · ${WTYPES[WX.type].i} ${WTYPES[WX.type].n}` : ''}` : 'Chưa chọn nơi ở.'}</div>
      <div style="display:flex;gap:6px"><button class="btn" data-geo="1">📍 Dùng vị trí của tôi</button><input id="wxQ" placeholder="hoặc gõ tên thành phố…" style="flex:1;border-radius:8px;padding:4px 8px"><button class="btn" data-find="1">Tìm</button></div><div id="wxRes" style="margin-top:6px;display:flex;flex-direction:column;gap:4px"></div>
      <small style="opacity:.6;display:block;margin-top:6px">Dữ liệu từ Open-Meteo, cập nhật 15 phút/lần.</small>` : ''}
    ${mode === 'auto' ? '<div style="font-size:13px;opacity:.8">Thời tiết tự đổi sau mỗi vài giờ trong game, đủ mọi loại.</div>' : ''}
    ${mode === 'manual' ? `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${Object.entries(WTYPES).map(([k, t]) => `<button class="btn ${WX.type === k ? 'on' : ''}" data-wx="${k}" style="display:flex;flex-direction:column;align-items:center;padding:6px"><span style="font-size:22px">${t.i}</span><small>${t.n}</small></button>`).join('')}</div>` : ''}
    <div style="text-align:right;margin-top:10px"><button class="btn" data-x="1">Đóng</button></div></div>`;
  m.style.display = 'grid';
}
document.addEventListener('click', async ev => {
  const m = $('wxM'); if (!m || !m.contains(ev.target)) return;
  const b = ev.target.closest('button'); if (ev.target === m || b?.dataset.x) { m.style.display = 'none'; return; }
  if (!b) return;
  if (b.dataset.mode) { S.wxMode = b.dataset.mode; saveSettings(); if (b.dataset.mode === 'real' && S.wxLoc) await fetchReal(); if (b.dataset.mode === 'manual') wxSet(WX.type); weatherUI(); }
  else if (b.dataset.wx) { wxSet(b.dataset.wx); weatherUI(); }
  else if (b.dataset.geo) { b.textContent = '⏳ Đang lấy vị trí…'; const ok = await locateMe(); if (!ok) toastS('⚠️ Không lấy được vị trí. Hãy gõ tên thành phố.'); weatherUI(); }
  else if (b.dataset.find) { const list = await searchCity($('wxQ').value.trim()); $('wxRes').innerHTML = list.length ? list.map((c, i) => `<button class="btn" data-city="${i}" style="text-align:left">📍 ${c.name}</button>`).join('') : '<small>Không tìm thấy</small>'; $('wxRes').list = list; }
  else if (b.dataset.city) { await useCity($('wxRes').list[+b.dataset.city]); weatherUI(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'wxQ') $('wxM').querySelector('[data-find]').click(); });
wxPill.onclick = weatherUI;
// umbrellas for people walking outside in rain/snow
const umbG = new THREE.ConeGeometry(.75, .35, 10), umbS = new THREE.CylinderGeometry(.025, .025, .9, 5), umbMs = ['#e63946', '#2a9d8f', '#ffb703', '#457b9d', '#8338ec', '#222'].map(c => new THREE.MeshLambertMaterial({ color: c }));
function umbrellaTick() {
  const wet = !!WTYPES[WX.type].p && WTYPES[WX.type].p !== 'dust';
  for (const p of people) {
    const show = wet && p.outside && !p.hidden;
    if (show && !p.umb) { p.umb = new THREE.Group(); const c = new THREE.Mesh(umbG, umbMs[hash(p.id || 'x') % umbMs.length]); c.position.y = 2.25; const s = new THREE.Mesh(umbS, umbMs[5]); s.position.y = 1.8; p.umb.add(c, s); p.umb.position.x = .15; p.g.add(p.umb); }
    if (p.umb) p.umb.visible = show;
  }
}
setInterval(umbrellaTick, 300);
// lightning that lands on the tower can start a fire in a top-floor room; weather moods
setInterval(() => {
  while (wxStrikes.length) {
    const s = wxStrikes.shift();
    if (s.x > X0 - 4 && s.x < X1 + 4 && s.z > Z0 - 4 && s.z < Z1 + 4 && Math.random() < .25) {
      const top = bstate.floorsOpen - 1, cand = ROOMS.filter(r => r.f === top && G.leases[r.id] && !fires.has(r.id));
      if (cand.length) { const r = pick(cand); ignite(r, COS.get(G.leases[r.id].co), '⚡ Sét đánh trúng tòa nhà'); toast(`⚡ <b>Sét đánh trúng tòa nhà!</b> ${r.name} bốc cháy.`); }
    }
  }
  const T = WTYPES[WX.type], M = WMOOD[WX.type] || WMOOD.clear;
  for (const e of emps.values()) {   // weather → mood: stress drift + a mood line now and then
    if (e.hidden) continue;
    e.stress = Math.max(0, Math.min(100, (e.stress ?? 20) + M.s * (.6 + (hash(e.id) % 10) / 12)));
    e.wxMood = M.m;
    if (Math.random() < .004) e.say(M.e, pick(M.t), 3);
  }
}, 1000);
window.__wx = { WX, wxSet, weatherUI };

// ===================== live log (bottom-right) =====================
const feed = document.createElement('div'); feed.id = 'feed'; document.body.append(feed);
const clockStr = () => { const h = hourNow(); return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; };
function log(msg) {
  const d = document.createElement('div'); d.innerHTML = `<time>${clockStr()}</time>${msg}`; feed.append(d);
  while (feed.children.length > 9) feed.firstChild.remove();
  [...feed.children].forEach((c, i, a) => c.classList.toggle('old', i < a.length - 4));
}
// small toasts now go to the live log instead of popping up
toastS = msg => log(msg);
// ambient news, written like a little office diary (no raw numbers)
setInterval(() => {
  if (document.hidden) return;
  const live = ROOMS.filter(r => G.leases[r.id] && r.working), r = live.length && pick(live), roll = Math.random();
  if (r && roll < .4) {
    const co = COS.get(G.leases[r.id].co), nm = `<b>${co?.name || 'Một công ty'}</b>`, sat = G.sat[co?.key] ?? 60, busy = (co?.load || 0) > 5;
    log(pick(r.buff ? [`Phòng của ${nm} đang làm việc cực kỳ hăng say.`, `${nm} vào guồng rồi, cả phòng tăng tốc.`]
      : busy ? [`${nm} đang bận tối mặt, ai cũng cắm mặt vào máy.`, `Bên ${nm} có vẻ đang chạy deadline gấp.`]
      : sat < 40 ? [`${nm} có vẻ không vui với chỗ thuê hiện tại.`, `Nghe đồn ${nm} đang phàn nàn về văn phòng.`]
      : [`${nm} làm việc đều đều, không khí khá dễ chịu.`, `Mọi thứ bên ${nm} vẫn suôn sẻ.`, `${nm} vừa xong một buổi họp ngắn.`]));
  } else if (roll < .7) {
    const e = pick([...emps.values()].filter(e => !e.hidden && e.act && e.act !== 'desk')); if (!e) return;
    const A = { coffee: 'đang pha một ly cà phê', eat: 'đang ăn trưa', movie: 'lẻn vào phòng chiếu xem phim', console: 'đang chơi game cho đỡ căng thẳng', sing: 'đang hát karaoke say sưa', read: 'ngồi đọc sách trong thư viện', sleep: 'tranh thủ chợp mắt một lát', run: 'đang chạy bộ', meeting: 'đang họp', toilet: 'vừa đi vệ sinh', chat: 'đang tán gẫu với đồng nghiệp', arcade: 'mải chơi máy arcade', dance: 'đang nhảy nhót', lift: 'đang tập tạ', yoga: 'đang tập yoga cho thư giãn' };
    if (A[e.act]) log(`<b>${e.p.name}</b> ${A[e.act]}${(e.stress ?? 0) > 70 ? ', trông có vẻ mệt mỏi' : ''}.`);
  } else if (roll < .8) {
    const T = WTYPES[WX.type], good = (WMOOD[WX.type]?.m || 1) >= 1;
    log(`${T.i} Trời ${T.n.toLowerCase()}, ${good ? 'mọi người làm việc vui vẻ' : 'ai cũng hơi uể oải'}.`);
  }
}, 9000);

// ===================== auto-approve offers =====================
{
  const sw = document.createElement('label'); sw.className = 'sw'; sw.title = 'Tự động duyệt mọi đề nghị thuê phòng'; sw.innerHTML = '<input type="checkbox" id="autoOk"> Tự duyệt';
  sw.style.cssText = 'margin-left:6px;pointer-events:auto;background:rgba(16,19,27,.72);padding:4px 10px;border-radius:99px;border:1px solid rgba(255,255,255,.09);color:#eef1f7';
  offerWrap.append(sw); const cb = sw.querySelector('input'); cb.checked = !!S.autoOk;
  cb.onchange = () => { S.autoOk = cb.checked; saveSettings(); log(cb.checked ? '🤖 Bật tự động duyệt đề nghị' : '✋ Tắt tự động duyệt'); };
  setInterval(() => { if (!S.autoOk || !offers.length) return; for (const o of [...offers]) { const c = COS.get(o.co); answerOffer(o.id, true); log(`🤝 Đã đồng ý cho <b>${c?.name || o.co}</b> thuê thêm phòng.`); } }, 1500);
}

// ===================== screensaver: floating button + rotating floors =====================
{
  const b = document.createElement('button'); b.id = 'zenBtn'; b.className = 'btn'; b.textContent = '🌙'; b.title = 'Màn hình chờ (Z)'; ($('camBar') || document.body).append(b);
  b.onclick = () => { setZen(!zen); b.textContent = zen ? '✕' : '🌙'; };
  addEventListener('keydown', e => { if (e.key === 'z' || e.key === 'Z' || e.key === 'Escape') setTimeout(() => b.textContent = zen ? '✕' : '🌙'); });
  const lab = document.createElement('div'); lab.id = 'zenFloor'; document.body.append(lab);
  let k = 0;
  setInterval(() => {
    if (!zen || performance.now() < zenNext) return; zenNext = performance.now() + 12000;
    const n = bstate.floorsOpen, v = ++zenK0 % n;
    const name = zenShot(v); lab.textContent = `Tầng ${v + 1} · ${name}`;
  }, 500);
}
// modern theme last, so it wins
{ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/css/theme.css'; document.head.append(l); }

// ===================== performance panel (⏱️ next to settings) =====================
{
  const b = document.createElement('button'); b.className = 'btn'; b.textContent = '⏱️'; b.title = 'Hiệu suất'; $('setBtn').before(b);
  const P = document.createElement('div'); P.id = 'perfP'; document.body.append(P);
  b.onclick = () => {   // like 📊: opening hides the companies panel, closing brings it back
    const on = P.classList.toggle('on'), sf = $('staff');
    if (on) { if ($('statsP').classList.contains('on')) document.querySelector('[title="Số liệu máy thật"]').click(); P._hid = sf.style.display !== 'none'; sf.style.display = 'none'; }
    else if (P._hid) sf.style.display = '';
    draw();
  };
  const st = document.createElement('style'); st.textContent = `#perfP{position:fixed;top:52px;right:10px;z-index:12;display:none;width:250px;background:rgba(17,24,39,.85);backdrop-filter:none;border:1px solid #ffffff1f;border-radius:14px;padding:12px;color:#e5e7eb;font-size:12px;box-shadow:0 8px 24px #0006}
  #perfP.on{display:block}#perfP .big{display:flex;align-items:baseline;gap:6px;margin-bottom:6px}#perfP .big b{font-size:28px;font-weight:700}#perfP .big span{color:#9ca3af}
  #perfP .pbars{display:flex;gap:10px;justify-content:space-around;margin:4px 0 10px}#perfP .pb{display:flex;flex-direction:column;align-items:center;gap:4px;flex:1}#perfP .pb .t{width:26px;height:80px;border-radius:7px;background:#ffffff14;position:relative;overflow:hidden}#perfP .pb .t i{position:absolute;left:0;right:0;bottom:0;border-radius:7px;transition:height .6s}#perfP .pb b{font-size:12px}#perfP .pb span{font-size:10px;color:#9ca3af}#perfP .who{font-size:11px;color:#9ca3af;margin-bottom:2px}
  #perfP canvas{width:100%;height:40px;display:block;margin-bottom:8px;border-radius:6px;background:#ffffff0d}
  #perfP .r{display:flex;justify-content:space-between;padding:3px 0;border-top:1px solid #ffffff0f}#perfP .r span{color:#9ca3af}`;
  document.head.append(st);
  let last = performance.now();
  function draw() {
    const now = performance.now(), sec = (now - last) / 1000; last = now;
    const I = renderer.info;
    const busy = PF.cpu / (sec * 1000) * 100, fps = PF.n / Math.max(.001, sec), ms = PF.n ? PF.cpu / PF.n : 0, rms = PF.n ? PF.gpuSub / PF.n : 0;
    PF.fpsNow = fps; PF.hist.push(fps); if (PF.hist.length > 60) PF.hist.shift(); PF.n = PF.t = PF.cpu = PF.gpuSub = 0;
    if (!P.classList.contains('on')) return;
    const cap = (S.fpsCap != null ? S.fpsCap : PERF[S.perf || 'balanced'].fps) || 60, col = fps >= cap * .85 ? '#4ade80' : fps >= cap * .55 ? '#fbbf24' : '#f87171';
    const vis = [...people].filter(p => p.g.visible).length, heap = performance.memory ? (performance.memory.usedJSHeapSize / 2 ** 20).toFixed(0) + ' MB' : '–';
    const q = { eco: 'Tiết kiệm', balanced: 'Cân bằng', high: 'Đẹp nhất' }[S.perf] || S.perf;
    const row = (l, v) => `<div class="r"><span>${l}</span><b>${v}</b></div>`;
    // only the game itself: CPU = main-thread time the game spends per second, GPU = measured GPU time of its frames,
    // RAM = the desktop app's own processes (exact) or, in a browser, the game's JS heap + GPU buffers (estimate)
    const T = lastData?.totals || {}, cores = lastData?.cores || navigator.hardwareConcurrency || 4;
    const me = APP && lastData?.companies?.find(c => isOwner(c.key));
    const cpu = APP && me ? me.load : busy / cores, gpu = GQ.pct;
    const texMB = (I.memory.textures * 2 + I.memory.geometries * .15) , jsMB = performance.memory ? performance.memory.usedJSHeapSize / 2 ** 20 : 0;
    const ramMB = APP && me ? me.memMB : jsMB + texMB;
    const bar = (l, pct, txt, c) => `<div class="pb"><div class="t"><i style="height:${Math.max(2, Math.min(100, pct)).toFixed(0)}%;background:${c}"></i></div><b>${txt}</b><span>${l}</span></div>`;
    const bars = `<div class="who">Riêng game đang dùng${APP ? '' : ' (ước tính)'}</div><div class="pbars">`
      + bar('CPU', cpu, cpu.toFixed(1) + '%', '#60a5fa')
      + bar('RAM', T.memTotal ? ramMB * 2 ** 20 / T.memTotal * 100 : ramMB / 80, ramMB >= 1024 ? (ramMB / 1024).toFixed(1) + ' GB' : ramMB.toFixed(0) + ' MB', '#a78bfa')
      + bar('GPU', gpu, gpu == null ? '–' : gpu.toFixed(0) + '%', '#34d399') + '</div>';
    P.innerHTML = bars + `<div class="big"><b style="color:${col}">${fps.toFixed(0)}</b><span>FPS · ${(S.fpsCap != null ? S.fpsCap : PERF[S.perf || "balanced"].fps) ? "tối đa " + cap : "không giới hạn"}</span></div><canvas width="226" height="40"></canvas>`
      + row('Thời gian xử lý mỗi khung', ms.toFixed(1) + ' ms') + row('Trong đó vẽ hình', rms.toFixed(1) + ' ms')
      + row('Lệnh vẽ (draw calls)', fmt(I.render.calls)) + row('Số tam giác', fmt(I.render.triangles))
      + row('Nhân vật đang hiện / tổng', `${vis} / ${people.size}`) + row('Độ phân giải', `${(renderer.getPixelRatio() * 100).toFixed(0)}%`)
      + row('Bộ nhớ JS', heap) + row('Texture / mô hình', `${I.memory.textures} / ${I.memory.geometries}`)
      + row('Chất lượng', q + (S.autoPerf ? ` · tự động${S.autoLvl ? ` (hạ ${S.autoLvl} bậc)` : ''}` : ''));
    const c = P.querySelector('canvas').getContext('2d'), H = PF.hist, mx = Math.max(cap, ...H);
    c.strokeStyle = '#ffffff22'; c.beginPath(); c.moveTo(0, 40 - cap / mx * 38); c.lineTo(226, 40 - cap / mx * 38); c.stroke();
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); H.forEach((v, i) => { const x = i / 59 * 226, y = 40 - v / mx * 38; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
  }
  setInterval(draw, 1000);
}

// ===================== only one panel / modal open at a time =====================
// Whatever becomes visible (companies panel, full table, 📊, ⏱️, room card, any modal) closes all the others.
{
  const FIXED = ['staff', 'statsP', 'perfP', 'card'];
  const panels = () => [...FIXED.map(id => $(id)).filter(Boolean), ...document.querySelectorAll('.modal')];
  const isOn = el => el.id === 'statsP' || el.id === 'perfP' ? el.classList.contains('on') : el.id === 'card' ? !!el.innerHTML.trim() && getComputedStyle(el).display !== 'none' : getComputedStyle(el).display !== 'none';
  const hide = el => {
    if (el.id === 'statsP' || el.id === 'perfP') el.classList.remove('on');
    else if (el.id === 'card') showCard(null);
    else el.style.display = 'none';
  };
  const was = new Map();
  let busy = false;
  const check = () => {
    if (busy) return; busy = true;
    const now = panels(), opened = now.filter(el => isOn(el) && !was.get(el));
    if (opened.length) { const keep = opened[opened.length - 1]; for (const el of now) if (el !== keep && isOn(el)) hide(el); }
    for (const el of now) was.set(el, isOn(el));
    busy = false;
  };
  const mo = new MutationObserver(check);
  mo.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'], subtree: true, childList: true });
  for (const el of panels()) was.set(el, isOn(el));
}

window.__game = { renderer, zenShot, autoPerfTick, log, missionsUI, dayEnd, setZen: v => setZen(v), statsUI, dark, inviteSend, flyTo, G, emps, ROOMS, people, COS, crew, offers: () => offers, answerOffer };
for (const r of ROOMS) if (G.leases[r.id]) drawSign(r);

/* =========================================================
   DEV CHEATS — F2 or ` to toggle (auto-open with ?dev)
   ========================================================= */
const FAKE_NAMES = ['FakeRender', 'TestBot', 'DummyApp', 'Stress.exe', 'MockServer', 'Ghost', 'Sim-AI', 'LoadGen', 'Bench', 'Puppet'];
const cheat = document.createElement('div');
cheat.id = 'cheat';
cheat.style.cssText = 'position:fixed;right:96px;top:80px;width:300px;max-height:calc(100vh - 100px);overflow:auto;background:#2a1240ee;border:2px solid #c77dff;border-radius:14px;padding:10px 12px;font-size:12px;z-index:25;display:none';
cheat.innerHTML = `
<h3 style="margin:0 0 6px;display:flex;justify-content:space-between">🛠 Dev cheats <small style="opacity:.6">F2</small></h3>
<div class="cg"><b>💵 Tiền</b><br><button data-c="m1">+1K</button><button data-c="m2">+100K</button><button data-c="m3">+10M</button><button data-c="m0">=0</button></div>
<div class="cg"><b>⏩ Tốc độ thu nhập</b> <span id="cSpd">x1</span><br><button data-c="s1">x1</button><button data-c="s10">x10</button><button data-c="s100">x100</button></div>
<div class="cg"><b>🏢 Xây dựng</b><br><button data-c="floors">Mở hết tầng</button><button data-c="build1">Xây hết (cấp 1)</button><button data-c="max">Max hết</button><button data-c="wipe">Phá hết phòng</button></div>
<div class="cg"><b>⚡ Điện / 🔥 Cháy</b><br><button data-c="black">Bật/tắt cúp điện</button><button data-c="fire">Gây cháy (công ty đầu)</button><button data-c="fireOff">Hết cháy</button></div>
<div class="cg"><b>🕒 Giờ</b> <span id="cHour">thật</span><br><input type="range" id="cHourR" min="0" max="23.9" step=".1" style="width:180px"><button data-c="realtime">Giờ thật</button><br>
  <button data-c="h8">8h sáng</button><button data-c="h12">12h trưa</button><button data-c="h19">19h tối</button><button data-c="h2">2h đêm</button></div>
<div class="cg"><b>🔥 Tải giả (30 giây)</b><br><button data-c="stress">Tất cả bù đầu</button><button data-c="half">Một nửa làm việc</button><button data-c="idle">Tất cả rảnh</button><button data-c="clearLoad">Bỏ tải giả</button></div>
<div class="cg"><b>👤 Một nhân viên</b><br><select id="cEmp" style="width:100%"></select><br>
  CPU giả: <input type="range" id="cEmpLoad" min="-1" max="60" step="1" style="width:150px"> <span id="cEmpLoadV">thật</span><br>
  <button data-c="focus">Bay tới</button><button data-c="meetOne">Gọi đi họp</button><button data-c="kick">Đuổi về</button></div>
<div class="cg"><b>👥 Công ty giả</b><br><button data-c="fake5">+1 công ty (5 người)</button><button data-c="fakeBig">+1 công ty lớn (30)</button><button data-c="fakeClear">Xoá hết giả</button><button data-c="acceptAll">Đồng ý mọi đề nghị</button></div>
<div class="cg"><b>🎉 Sự kiện</b><br><button data-c="meet">Họp toàn công ty</button><button data-c="pet">+1 thú cưng</button><button data-c="van">Gọi xe giao hàng</button></div>
<div class="cg"><b>📊 Debug</b><br><button data-c="fps">FPS / draw calls</button><button data-c="names">Tên trên đầu</button><button data-c="dump">Log state</button></div>`;
document.body.append(cheat);
const cs = document.createElement('style');
cs.textContent = '#cheat .cg{margin:6px 0;padding:6px;border-radius:8px;background:#ffffff10}#cheat button{background:#7b2cbf;color:#fff;border:0;border-radius:7px;padding:4px 8px;margin:3px 3px 0 0;cursor:pointer;font-weight:600;font-size:12px}#cheat button:hover{background:#9d4edd}#cheat select{margin-top:4px;padding:3px;border-radius:6px}';
document.head.append(cs);
const fpsEl = document.createElement('div'); fpsEl.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);background:#000a;padding:3px 10px;border-radius:8px;font:12px monospace;display:none;z-index:25'; document.body.append(fpsEl);
const toggleCheat = () => { cheat.style.display = cheat.style.display === 'none' ? 'block' : 'none'; fillEmpSelect(); };
addEventListener('keydown', e => { if (e.key === 'F2' || e.key === '`') { e.preventDefault(); toggleCheat(); } });
if (new URLSearchParams(location.search).has('dev')) toggleCheat();
function fillEmpSelect() {
  const sel = $('cEmp'), cur = sel.value;
  sel.innerHTML = [...emps.values()].filter(e => !e.gone).sort((a, b) => a.p.name.localeCompare(b.p.name)).map(e => `<option value="${e.id}">${e.p.team ? '👔 ' : ''}${e.p.name} (${CAT_NAMES[e.cat]})</option>`).join('');
  if (cur) sel.value = cur;
}
setInterval(() => { if (cheat.style.display !== 'none' && document.activeElement !== $('cEmp')) fillEmpSelect(); }, 3000);
let loadTimer = null;
function tempLoad(fn) {
  DEV.fakeLoad.clear(); for (const e of emps.values()) { const v = fn(e); if (v != null) DEV.fakeLoad.set(e.id, v); }
  lastData && applyData(lastData); clearTimeout(loadTimer);
  loadTimer = setTimeout(() => { DEV.fakeLoad.clear(); toast('🛠 Hết tải giả'); }, 30000);
}
function rebuildAll(level) {
  for (const r of ROOMS) if (r.type !== 'lobby' && r.f < bstate.floorsOpen) { const L = level === 'max' ? 3 : level === 0 ? (r.type === 'restroom' || r.type === 'hall' || r.id === '0-0' ? 1 : 0) : Math.max(r.level, level); if (L !== r.level) { r.level = L; buildRoom(r); } }
  afterRebuild(); syncPets(); setView(view); saveGame(); refreshBuild();
}
let fakeN = 0;
function addFakeCo(n) {
  const key = 'dev' + (++fakeN), name = pick(FAKE_NAMES) + ' Inc ' + fakeN;
  DEV.fakeCos.push({ key, name, icon: false, load: 5, gpu: 0, memMB: n * 300, n });
  for (let i = 0; i < n; i++) DEV.fake.push({ id: `${key}:${i}`, key, co: key, name: name.split(' ')[0] + '-' + i, cat: 'app', load: i % 2 ? 6 : 0, gpu: 0, memMB: 300, procs: 1, fake: true });
  const c = COS.get(key); if (c) c.nextOffer = 0;
}
function addFake(cat, boss = null, team = 0) {
  const name = pick(FAKE_NAMES) + '-' + (++fakeN), id = (boss ? boss + '/' : '') + 'fake' + fakeN;
  const p = { id, key: 'fake' + fakeN, name, cat, boss, team, load: rnd(0, 6), gpu: 0, memMB: 300, procs: 1, title: 'dev cheat', fake: true };
  DEV.fake.push(p); return p;
}
let booted = false, bootN = 0; let shT = 0; const env0 = { hot: false };
let showFps = false, frames = 0, fpsT = performance.now();
(function fpsLoop() {
  frames++; const n = performance.now();
  if (n - fpsT > 1000) { if (showFps) fpsEl.textContent = `FPS ${Math.round(frames * 1000 / (n - fpsT))} · draw ${renderer.info.render.calls} · tris ${(renderer.info.render.triangles / 1000).toFixed(0)}K · người ${people.size}`; frames = 0; fpsT = n; }
  requestAnimationFrame(fpsLoop);
})();
cheat.addEventListener('click', e => {
  const c = e.target.dataset?.c; if (!c) return;
  const E = emps.get($('cEmp').value);
  const acts = {
    m1: () => G.money += 1e3, m2: () => G.money += 1e5, m3: () => G.money += 1e7, m0: () => G.money = 0,
    s1: () => DEV.speed = 1, s10: () => DEV.speed = 10, s100: () => DEV.speed = 100,
    floors: () => { G.floors = bstate.floorsOpen = NF; setView(NF - 1); saveGame(); },
    build1: () => rebuildAll(1), max: () => rebuildAll('max'), wipe: () => rebuildAll(0),
    black: () => { DEV.blackout = !DEV.blackout; computePower(); },
    fire: () => { const r = ROOMS.find(r => G.leases[r.id] && COS.get(G.leases[r.id].co) && !COS.get(G.leases[r.id].co).fake); if (r) DEV.fireCo = G.leases[r.id].co; else toast('Chưa có công ty thật nào thuê phòng'); },
    fireOff: () => { DEV.fireCo = null; },
    realtime: () => DEV.hour = null, h8: () => DEV.hour = 8, h12: () => DEV.hour = 12, h19: () => DEV.hour = 19, h2: () => DEV.hour = 2,
    stress: () => tempLoad(() => 45), half: () => tempLoad(e => Math.random() < .5 ? 5 : null), idle: () => tempLoad(() => 0), clearLoad: () => { DEV.fakeLoad.clear(); clearTimeout(loadTimer); },
    focus: () => E && focus(E), meetOne: () => E && (E.meetUntil = performance.now() + 25000), kick: () => { if (E) { (DEV.kicked ||= new Set()).add(E.id); E.leaving = true; setTimeout(() => DEV.kicked.delete(E.id), 60000); } },
    fake5: () => addFakeCo(5), fakeBig: () => addFakeCo(30),
    fakeClear: () => { DEV.fake.length = 0; DEV.fakeCos.length = 0; },
    acceptAll: () => { for (const o of [...offers]) answerOffer(o.id, true); },
    meet: () => { const n = performance.now(); [...emps.values()].slice(0, 12).forEach(e => e.meetUntil = n + 25000); },
    pet: () => pets.push(new Pet(pick(['dog', 'cat']), Math.floor(Math.random() * bstate.floorsOpen))),
    van: () => { lastData && (lastData.totals.disk = { read: 50 * 1048576, write: 0, busy: 90 }); },
    fps: () => { showFps = !showFps; fpsEl.style.display = showFps ? 'block' : 'none'; },
    names: () => { S.names = !S.names; saveSettings(); },
    dump: () => console.log({ G, emps: [...emps.values()].map(e => ({ id: e.id, mode: e.mode, act: e.act, load: e.load, desk: !!e.desk })), power: { powerUsed, powerCap, blackout }, DEV }),
  };
  acts[c]?.(); lastData && applyData(lastData); $('cSpd').textContent = 'x' + DEV.speed; $('cHour').textContent = DEV.hour == null ? 'thật' : DEV.hour.toFixed(1) + 'h';
  dayNight(blackout ? .4 : 1); renderHUD(); toast('🛠 ' + e.target.textContent);
});
$('cHourR').oninput = e => { DEV.hour = +e.target.value; $('cHour').textContent = DEV.hour.toFixed(1) + 'h'; dayNight(blackout ? .4 : 1); };
$('cEmpLoad').oninput = e => {
  const id = $('cEmp').value, v = +e.target.value;
  if (v < 0) DEV.fakeLoad.delete(id); else DEV.fakeLoad.set(id, v);
  $('cEmpLoadV').textContent = v < 0 ? 'thật' : v + '%'; lastData && applyData(lastData);
};
window.__dev = { DEV, G, emps, ROOMS, addFake, rebuildAll };

// header buttons light up while the panel they opened is showing; clicking the dark area around a modal closes it
{
  const shown = el => el && el.isConnected && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && (el.classList.contains('on') || !['statsP', 'perfP'].includes(el.id));
  const panels = () => [$('staff'), $('statsP'), $('perfP'), ...document.querySelectorAll('.modal')].filter(Boolean);
  const hdr = $('setBtn').parentElement;
  hdr.addEventListener('click', e => { const b = e.target.closest('.btn, #wxPill'); if (!b) return;
    const before = new Set(panels().filter(shown)); if (b._panel && before.has(b._panel)) { b._panel = null; return; }
    setTimeout(() => { const now = panels().filter(shown), opened = now.find(p => !before.has(p)); if (opened) b._panel = opened; else if (b._panel && !shown(b._panel)) b._panel = null; }, 60); }, true);
  $('staffBtn')._panel = $('staff'); $('setBtn')._panel = $('setM');
  setInterval(() => { for (const b of hdr.querySelectorAll('.btn, #wxPill')) b.classList.toggle('lit', !!b._panel && shown(b._panel)); }, 200);
  document.addEventListener('pointerdown', e => { const m = e.target.classList?.contains('modal') ? e.target : null; if (m && !m.classList.contains('askM') && m.id !== 'intro') m._downOut = true; }, true);
  document.addEventListener('click', e => { const m = e.target.classList?.contains('modal') ? e.target : null; if (m && m._downOut) { m._downOut = false; m.style.display = 'none'; } });
}

// street carts pay Chill Corp a small fee for every sale
addEventListener('cart-buy', ev => { const c = ev.detail.c, fee = Math.round(2 + Math.random() * 4);
  G.money += fee; G.cartIncome = (G.cartIncome || 0) + fee;
  if (view === 0) cashPop(null, fee, new THREE.Vector3(c.x, 2.6, c.z + 1.1)); });
// ---------------- follow an employee: camera tracks them, card shows who they are ----------------
let follow = null, followT = 0;
const actOf = e => e.seated ? (e.spot === e.desk ? 'desk' : e.spot?.act) : e.chat ? 'chat' : null;
const empDot = e => logoHTML(e.p?.co || e.p?.key || '');
const ACT_TXT = { desk: 'Đang làm việc', chat: 'Đang tán gẫu', meeting: 'Đang họp', coffee: 'Uống cà phê', eat: 'Đang ăn', sleep: 'Đang ngủ', toilet: 'Đi vệ sinh', wash: 'Rửa tay', sauna: 'Xông hơi', massage: 'Mát-xa', read: 'Đọc sách', console: 'Chơi game', movie: 'Xem phim', sing: 'Hát karaoke', bench: 'Ngồi nghỉ', wait: 'Ngồi chờ', brew: 'Pha cà phê', water: 'Uống nước', vend: 'Mua nước', lift: 'Tập tạ', bike: 'Đạp xe', yoga: 'Tập yoga', dance: 'Nhảy', arcade: 'Chơi arcade', petplay: 'Chơi với thú cưng', print: 'In tài liệu' };
function followPerson(p) {
  if (!p) return; follow = p; follow.approach = true; followT = 0; showCard(null);
  const f = p.floorNow ? p.floorNow() : 0; if (view !== NF && f !== view) setView(f);
  agentCard(); $('card').style.display = 'block';
}
function stopFollow() { if (!follow) return; follow = null; controls.minDistance = 18; if (!cardRoom) $('card').style.display = 'none'; }
function agentCard() {
  const e = follow; if (!e) return;
  const c = $('card'); c.dataset.agent = '1';
  if (e.role) { c.innerHTML = `<h3><span>${ROLES[e.role].icon} ${ROLES[e.role].name}</span><span class="followTag">🎥 Đang theo dõi</span></h3><div class="tags"><span>${(e.floorNow?.() ?? 0) + 1}F</span>${e.p ? `<span>${e.p.name}</span>` : ''}</div><div style="display:flex;justify-content:flex-end"><button class="btn" id="cardX">✖</button></div>`; $('cardX').onclick = () => stopFollow(); return; }
  const P = e.p, co = COS.get(P.co), act = actOf(e), room = (e.seated ? e.spot?.room : null) || e.desk?.room;
  c.innerHTML = `<h3><span>${empDot(e)} ${P.name}</span><span class="followTag">🎥 Đang theo dõi</span></h3>
    <div class="tags"><span>${(e.floorNow?.() ?? 0) + 1}F</span>${room ? `<span>${room.name}</span>` : ''}<span>${CAT_NAMES[e.cat] || e.cat}</span></div>
    <div class="lease">
      <div class="ttl">${logoHTML(P.co || P.key)} <b>${co?.name || P.base || P.key}</b>${P.boss0 ? ' <span>👔 Sếp</span>' : ''}</div>
      <div class="kv"><span>🆔 PID</span><b>${P.pid || P.id.split(':').pop()}</b></div>
      <div class="kv"><span>🧩 Vai trò</span><b>${P.role || '—'}</b></div>
      <div class="kv"><span>⚙️ CPU</span><b>${P.load.toFixed(1)}%</b></div>
      <div class="kv"><span>🧠 RAM</span><b>${P.memMB} MB</b></div>
      <div class="kv"><span>${ACT[act]?.icon || '🚶'} Đang</span><b>${ACT_TXT[act] || (e.path?.length ? 'Đang đi' : 'Đứng nghỉ')}</b></div>
      <div class="kv"><span>😓 Căng thẳng</span><b>${Math.round(e.stress ?? 0)}/100</b></div>
      ${P.title ? `<div class="kv" style="grid-column:1/-1"><span>🪟 Cửa sổ</span><b style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${P.title.replace(/</g, '&lt;')}</b></div>` : ''}
    </div>
    <div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn" id="cardX">✖</button></div>`;
  $('cardX').onclick = () => stopFollow();
}
const _fv = new THREE.Vector3();
function followTick(dt) {
  if (!follow) return;
  if (follow.gone || !follow.g?.parent) { stopFollow(); return; }
  follow.g.getWorldPosition(_fv); _fv.y += .8;
  const k = Math.min(1, dt * 4), dx = (_fv.x - controls.target.x) * k, dy = (_fv.y - controls.target.y) * k, dz = (_fv.z - controls.target.z) * k;
  controls.target.x += dx; controls.target.y += dy; controls.target.z += dz; cam.position.x += dx; cam.position.y += dy; cam.position.z += dz;
  controls.minDistance = 4;
  if (follow.approach && !camFly) { const D = cam.position.distanceTo(controls.target); if (D <= 30) follow.approach = false; else { const o = cam.position.clone().sub(controls.target).setLength(Math.max(26, cam.position.distanceTo(controls.target) - 60 * dt)); cam.position.copy(controls.target).add(o); } }
  const f = follow.floorNow?.() ?? 0; if (view !== NF && f !== view && !follow.path?.[0]?.ride) setView(f);
  followT += dt; if (followT > .5) { followT = 0; agentCard(); }
}
// a real drag (not a click) or Esc hands the camera back
renderer.domElement.addEventListener('pointermove', ev => { if (follow && downAt && ev.buttons && Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 8) stopFollow(); });
addEventListener('keydown', e => { if (e.key === 'Escape') stopFollow(); });
{ const st = document.createElement('style'); st.textContent = `
#card .cardTabs{display:flex;gap:6px;margin:2px 0 8px}#card .cardTabs button{flex:1;background:#ffffff12;border:1px solid #ffffff22;color:inherit;border-radius:9px;padding:5px 8px;cursor:pointer;font-weight:600;font-size:12px}
#card .cardTabs button.on{background:rgba(120,150,255,.3);border-color:rgba(150,175,255,.7)}
#card .empPane{max-height:240px;overflow:auto;display:flex;flex-direction:column;gap:4px}
#card .empRow{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:9px;background:#ffffff0d;cursor:pointer}#card .empRow:hover{background:rgba(120,150,255,.22)}
#card .empRow b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}#card .empRow span{opacity:.8;font-size:12px;white-space:nowrap}
#card .followTag{font-size:11px;font-weight:600;color:#9fb4ff}`; document.head.append(st); }

// ---------------- roof dish: network card ----------------
const nkb = v => v >= 1073741824 ? (v / 1073741824).toFixed(2) + ' GB' : v >= 1048576 ? (v / 1048576).toFixed(1) + ' MB' : (v / 1024).toFixed(0) + ' KB';
let netOpen = false; const NET = { hist: [], rxSum: 0, txSum: 0, peakRx: 0, peakTx: 0, last: 0, since: Date.now() };
function netLog(T) {
  const now = performance.now(), dt = NET.last ? Math.min(10, (now - NET.last) / 1000) : 0; NET.last = now;
  const rx = T.net?.rx || 0, tx = T.net?.tx || 0; NET.rxSum += rx * dt; NET.txSum += tx * dt;
  NET.peakRx = Math.max(NET.peakRx, rx); NET.peakTx = Math.max(NET.peakTx, tx); NET.online = T.online;
  NET.hist.push([rx, tx]); if (NET.hist.length > 60) NET.hist.shift();
  if (netOpen) { if ($('card').dataset.net === '1' && $('card').style.display !== 'none') netCard(); else netOpen = false; }
}
function netCard() {
  const c = $('card'), h = NET.hist, max = Math.max(1, ...h.map(([a, b]) => Math.max(a, b))), W = 260, H = 70;
  const line = k => h.map((v, i) => `${(i / Math.max(1, h.length - 1) * W).toFixed(1)},${(H - v[k] / max * (H - 4)).toFixed(1)}`).join(' ');
  const [rx, tx] = h[h.length - 1] || [0, 0], mins = Math.max(1, (Date.now() - NET.since) / 60000);
  const busy = rx + tx > 5e6 ? '🔥 Rất bận' : rx + tx > 5e5 ? '📶 Đang tải' : rx + tx > 2e4 ? '🙂 Nhẹ nhàng' : '😴 Gần như rảnh';
  c.dataset.net = '1'; delete c.dataset.agent;
  c.innerHTML = `<div class="ttl"><h3 style="margin:0">📡 Chảo ăng-ten · Mạng</h3><button data-netx style="background:none;border:0;color:inherit;cursor:pointer;font-size:15px">✖</button></div>
  <div class="tags"><span>${NET.online === false ? '🔴 Mất kết nối' : '🟢 Đang online'}</span><span>${busy}</span></div>
  <svg width="${W}" height="${H}" style="display:block;margin:8px 0;background:#ffffff0d;border-radius:8px">
    <polyline points="${line(0)}" fill="none" stroke="#4cc9f0" stroke-width="2"/><polyline points="${line(1)}" fill="none" stroke="#f4a261" stroke-width="2"/></svg>
  <div class="lease" style="grid-template-columns:1fr">
    <div class="kv"><span style="color:#4cc9f0">⬇️ Tải xuống</span><b>${nkb(rx)}/s</b></div>
    <div class="kv"><span style="color:#f4a261">⬆️ Tải lên</span><b>${nkb(tx)}/s</b></div>
    <div class="kv"><span>📈 Đỉnh ⬇️ / ⬆️</span><b>${nkb(NET.peakRx)} / ${nkb(NET.peakTx)}</b></div>
    <div class="kv"><span>📦 Tổng phiên này</span><b>⬇️ ${nkb(NET.rxSum)} · ⬆️ ${nkb(NET.txSum)}</b></div>
    <div class="kv"><span>⏱️ Trung bình</span><b>${nkb((NET.rxSum + NET.txSum) / mins / 60)}/s</b></div>
    <div class="kv"><span>🕒 Theo dõi từ</span><b>${new Date(NET.since).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</b></div>
  </div><small style="opacity:.65">Số liệu thật của card mạng máy bạn, cập nhật mỗi giây. Vòng sóng trên chảo nhảy nhanh khi mạng bận.</small>`;
  c.style.display = 'block';
  c.querySelector('[data-netx]').onclick = () => { netOpen = false; delete c.dataset.net; c.style.display = 'none'; };
}
