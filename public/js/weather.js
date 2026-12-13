// Weather: real (Open-Meteo, from the player's location) or picked by hand. Particles follow the camera target.
import { THREE, scene, controls, S, saveSettings, rnd } from './core.js';

// every weather type → visual parameters
// cloud: sky overcast 0..1 · fog: 0..1 · p: precipitation kind · rate: 0..1 · wind: lateral speed · bolt: lightning · dust · heat · cover: snow on the ground
export const TYPES = {
  clear:    { i: '☀️', n: 'Nắng đẹp',        cloud: 0,   fog: 0 },
  partly:   { i: '🌤️', n: 'Ít mây',          cloud: .2,  fog: 0, clouds: .5 },
  cloudy:   { i: '☁️', n: 'Nhiều mây',        cloud: .55, fog: .1, clouds: 1 },
  overcast: { i: '🌥️', n: 'U ám',            cloud: .8,  fog: .2, clouds: 1 },
  fog:      { i: '🌫️', n: 'Sương mù',        cloud: .5,  fog: 1 },
  drizzle:  { i: '🌦️', n: 'Mưa phùn',        cloud: .6,  fog: .3, p: 'rain', rate: .2, wind: 1, clouds: 1 },
  rain:     { i: '🌧️', n: 'Mưa',             cloud: .75, fog: .35, p: 'rain', rate: .6, wind: 2, clouds: 1 },
  heavy:    { i: '🌧️', n: 'Mưa lớn',         cloud: .9,  fog: .5, p: 'rain', rate: 1, wind: 5, clouds: 1 },
  storm:    { i: '⛈️', n: 'Giông bão',       cloud: 1,   fog: .45, p: 'rain', rate: 1, wind: 9, bolt: true, clouds: 1 },
  sleet:    { i: '🌨️', n: 'Mưa tuyết',       cloud: .8,  fog: .4, p: 'sleet', rate: .7, wind: 3, cover: .3, clouds: 1 },
  snow:     { i: '❄️', n: 'Tuyết rơi',       cloud: .6,  fog: .35, p: 'snow', rate: .6, wind: 1, cover: .8, clouds: 1 },
  blizzard: { i: '🌬️', n: 'Bão tuyết',       cloud: .9,  fog: .85, p: 'snow', rate: 1, wind: 12, cover: 1, clouds: 1 },
  hail:     { i: '🧊', n: 'Mưa đá',          cloud: .95, fog: .3, p: 'hail', rate: .8, wind: 3, bolt: true, clouds: 1 },
  windy:    { i: '💨', n: 'Gió mạnh',         cloud: .3,  fog: 0, wind: 10, leaves: true, clouds: .7 },
  heat:     { i: '🥵', n: 'Nắng nóng',        cloud: 0,   fog: .15, heat: 1 },
  dust:     { i: '🏜️', n: 'Bão cát',         cloud: .4,  fog: .9, dust: 1, wind: 11, p: 'dust', rate: 1 },
};
export const WX = { type: 'clear', temp: null, place: '', src: 'manual', t: 0 };

// --- WMO weather code (Open-Meteo) → our type
function fromWMO(code, temp, wind) {
  if (code === 0) return temp >= 36 ? 'heat' : wind > 40 ? 'windy' : 'clear';
  if (code <= 2) return wind > 40 ? 'windy' : 'partly';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return code >= 56 ? 'sleet' : 'drizzle';
  if (code === 61 || code === 80) return 'rain';
  if (code === 63 || code === 81) return 'rain';
  if (code === 65 || code === 82) return 'heavy';
  if (code === 66 || code === 67) return 'sleet';
  if (code >= 71 && code <= 77) return code === 75 || wind > 40 ? 'blizzard' : 'snow';
  if (code === 85 || code === 86) return 'snow';
  if (code === 95) return 'storm';
  if (code === 96 || code === 99) return 'hail';
  return 'cloudy';
}
export async function fetchReal() {
  const L = S.wxLoc; if (!L) return false;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${L.lat.toFixed(2)}&longitude=${L.lon.toFixed(2)}&current=temperature_2m,weather_code,wind_speed_10m`;
    const d = (await (await fetch(u)).json()).current;
    WX.temp = Math.round(d.temperature_2m); WX.place = L.name; WX.src = 'real'; set(fromWMO(d.weather_code, d.temperature_2m, d.wind_speed_10m), true);
    return true;
  } catch { return false; }
}
export function locateMe() {
  return new Promise(res => {
    if (!navigator.geolocation) return res(false);
    navigator.geolocation.getCurrentPosition(async p => {
      let name = 'Vị trí của bạn';
      S.wxLoc = { lat: p.coords.latitude, lon: p.coords.longitude, name }; S.wxMode = 'real'; saveSettings(); res(await fetchReal());
    }, () => res(false), { timeout: 10000, maximumAge: 3600e3 });
  });
}
export async function searchCity(q) {
  try { const r = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=vi&name=${encodeURIComponent(q)}`)).json(); return (r.results || []).map(x => ({ lat: x.latitude, lon: x.longitude, name: [x.name, x.admin1, x.country].filter(Boolean).join(', ') })); } catch { return []; }
}
export async function useCity(c) { S.wxLoc = c; S.wxMode = 'real'; saveSettings(); return fetchReal(); }
export function set(type, keepSrc) { if (!TYPES[type]) return; WX.type = type; if (!keepSrc) { WX.src = 'manual'; WX.temp = null; S.wxMode = 'manual'; S.wxType = type; saveSettings(); } onChange.forEach(f => f(WX)); }
export const onChange = [];
// auto mode: weather changes by itself every few game hours
const AUTO = ['clear', 'clear', 'partly', 'partly', 'cloudy', 'overcast', 'fog', 'drizzle', 'rain', 'rain', 'heavy', 'storm', 'windy', 'heat', 'snow', 'sleet', 'hail', 'blizzard', 'dust'];
let autoT = 0;

// --- current blended values (smooth transitions)
const cur = { cloud: 0, fog: 0, rate: 0, wind: 0, dust: 0, heat: 0, cover: 0, clouds: 0 };
export const look = cur;

// --- particles
const N = 1500, AREA = 75, TOP = 60;
const rainG = new THREE.BufferGeometry(), rainP = new Float32Array(N * 6); rainG.setAttribute('position', new THREE.BufferAttribute(rainP, 3));
const rain = new THREE.LineSegments(rainG, new THREE.LineBasicMaterial({ color: '#dbe9f7', transparent: true, opacity: .38, depthWrite: false })); rain.frustumCulled = false;
const ptG = new THREE.BufferGeometry(), ptP = new Float32Array(N * 3); ptG.setAttribute('position', new THREE.BufferAttribute(ptP, 3));
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(.5, '#ffffffaa'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const pts = new THREE.Points(ptG, new THREE.PointsMaterial({ size: .14, map: dot, transparent: true, depthWrite: false, color: '#ffffff' })); pts.frustumCulled = false;
scene.add(rain, pts);
const vel = new Float32Array(N), sway = new Float32Array(N);
for (let i = 0; i < N; i++) { const x = rnd(-AREA, AREA), y = rnd(0, TOP), z = rnd(-AREA, AREA); rainP.set([x, y, z, x, y - 1, z], i * 6); ptP.set([x, y, z], i * 3); vel[i] = rnd(.8, 1.2); sway[i] = rnd(0, 6.28); }

// --- clouds
const clouds = new THREE.Group(); scene.add(clouds);
const cloudM = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: .9, depthWrite: false });
const sph = new THREE.SphereGeometry(1, 10, 8);
for (let k = 0; k < 26; k++) {
  const c = new THREE.Group(); c.position.set(rnd(-260, 260), rnd(85, 110), rnd(-260, 200));
  for (let j = 0; j < 6; j++) { const m = new THREE.Mesh(sph, cloudM); m.scale.set(rnd(10, 18), rnd(5, 8), rnd(8, 13)); m.position.set(rnd(-14, 14), rnd(-2, 3), rnd(-7, 7)); c.add(m); }
  c.userData.s = rnd(.6, 1.4); clouds.add(c);
}
// --- snow cover & puddles
const cover = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshLambertMaterial({ color: '#f4f8ff', transparent: true, opacity: 0, depthWrite: false }));
cover.rotation.x = -Math.PI / 2; cover.position.y = -.24; cover.renderOrder = 1; scene.add(cover);
// --- lightning
const boltM = new THREE.LineBasicMaterial({ color: '#e8f0ff', transparent: true });
const bolt = new THREE.Line(new THREE.BufferGeometry(), boltM); bolt.visible = false; bolt.frustumCulled = false; scene.add(bolt);
let flash = 0, nextBolt = 5;
export const strikes = [];   // game.js reads this: lightning hit near the building

const grey = new THREE.Color('#7d868f'), dustC = new THREE.Color('#c9a26b'), heatC = new THREE.Color('#ffd9a0'), white = new THREE.Color('#ffffff');
// called from dayNight: tint the sky/fog and dim the sun
export function skyTint(col, sun, hemi, day) {
  col.lerp(grey.clone().multiplyScalar(.5 + .5 * day), cur.cloud * .75).lerp(dustC.clone().multiplyScalar(.4 + .6 * day), cur.dust * .45).lerp(heatC, cur.heat * .15 * day);
  if (flash > 0) col.lerp(white, flash * .7);
  scene.fog.near = 320 - 220 * cur.fog; scene.fog.far = 900 - 560 * Math.pow(cur.fog, .7);
  sun.intensity *= 1 - .7 * cur.cloud - .3 * cur.dust; hemi.intensity *= 1 + flash * 2.5;
  cloudM.color.copy(white).lerp(grey, cur.cloud).multiplyScalar(.35 + .65 * day);
}

export function weatherTick(dt, hourNow) {
  // auto cycle
  if (S.wxMode === 'auto') { autoT -= dt; if (autoT <= 0) { autoT = rnd(60, 150); set(AUTO[Math.floor(Math.random() * AUTO.length)], true); WX.src = 'auto'; } }
  const T = TYPES[WX.type], k = Math.min(1, dt * .5);
  for (const [key, v] of [['cloud', T.cloud], ['fog', T.fog], ['rate', T.rate || 0], ['wind', T.wind || 0], ['dust', T.dust || 0], ['heat', T.heat || 0], ['clouds', T.clouds || 0]]) cur[key] += (v - cur[key]) * k;
  cur.cover += ((T.cover || 0) - cur.cover) * dt * (T.cover ? .02 : .01);   // snow piles up slowly, melts slowly
  cover.material.opacity = cur.cover * .85; cover.visible = cur.cover > .01;
  // particles
  const c = controls.target, kind = S.wxFx === false ? null : T.p, n = Math.floor(N * cur.rate);   // wxFx off (auto graphics): weather stays, no falling particles
  rain.visible = (kind === 'rain' || kind === 'sleet') && n > 10; pts.visible = (kind === 'snow' || kind === 'hail' || kind === 'sleet' || kind === 'dust') && n > 10;
  const wind = cur.wind;
  if (rain.visible) {
    const sp = 38, len = kind === 'sleet' ? .7 : 1.3, cnt = kind === 'sleet' ? n >> 1 : n;
    for (let i = 0; i < cnt; i++) {
      const o = i * 6; let y = rainP[o + 1] - sp * vel[i] * dt, x = rainP[o] + wind * dt;
      if (y < 0) { y = TOP; x = c.x + rnd(-AREA, AREA); rainP[o + 2] = c.z + rnd(-AREA, AREA); }
      if (x > c.x + AREA) x -= 2 * AREA;
      rainP[o] = x; rainP[o + 1] = y; rainP[o + 3] = x - wind * .04; rainP[o + 4] = y + len; rainP[o + 5] = rainP[o + 2];
    }
    rainG.setDrawRange(0, cnt * 2); rainG.attributes.position.needsUpdate = true;
    rain.material.opacity = .5 + .4 * cur.rate;
  }
  if (pts.visible) {
    const hail = kind === 'hail', dust = kind === 'dust', sp = hail ? 30 : dust ? .6 : 3.2, cnt = kind === 'sleet' ? n >> 1 : n;
    pts.material.size = hail ? .7 : dust ? 2.2 : 1.1; pts.material.color.set(dust ? '#d9b77e' : '#ffffff'); pts.material.opacity = dust ? .45 : .9;
    for (let i = 0; i < cnt; i++) {
      const o = i * 3; sway[i] += dt * 1.5;
      let y = ptP[o + 1] - sp * vel[i] * dt * (dust ? Math.sin(sway[i]) : 1), x = ptP[o] + (wind + (hail ? 0 : Math.sin(sway[i]) * .8)) * dt * (dust ? 2.5 : 1);
      if (y < 0 || y > TOP) { y = dust ? rnd(0, 25) : TOP; x = c.x + rnd(-AREA, AREA); ptP[o + 2] = c.z + rnd(-AREA, AREA); }
      if (x > c.x + AREA) x -= 2 * AREA; else if (x < c.x - AREA) x += 2 * AREA;
      ptP[o] = x; ptP[o + 1] = y;
    }
    ptG.setDrawRange(0, cnt); ptG.attributes.position.needsUpdate = true;
  }
  // clouds drift with the wind
  clouds.visible = cur.clouds > .02; cloudM.opacity = Math.min(.7, cur.clouds * .8);
  clouds.visible = controls.getPolarAngle() > .55;   // looking straight down: drifting clouds would only cover the building
  clouds.children.forEach((cl, i) => { cl.position.x += (1.5 + wind * .8) * cl.userData.s * dt; if (cl.position.x > 280) cl.position.x = -280; cl.visible = i < 4 + cur.clouds * 10; });
  // lightning
  flash = Math.max(0, flash - dt * 4); bolt.visible = flash > .3;
  if (T.bolt) { nextBolt -= dt; if (nextBolt <= 0) { nextBolt = rnd(3, 11); strike(c); } }
}
function strike(c) {
  flash = 1; const x0 = c.x + rnd(-90, 90), z0 = c.z + rnd(-90, 40), p = [];
  let x = x0, z = z0; for (let y = 95; y > 0; y -= rnd(5, 10)) { p.push(new THREE.Vector3(x, y, z)); x += rnd(-4, 4); z += rnd(-4, 4); } p.push(new THREE.Vector3(x, 0, z));
  bolt.geometry.dispose(); bolt.geometry = new THREE.BufferGeometry().setFromPoints(p);
  strikes.push({ x, z });
  setTimeout(() => { flash = Math.max(flash, .8); }, 140);
}

// restore saved choice (default: weather changes by itself)
if (!S.wxMode) S.wxMode = 'auto';
if (S.wxMode === 'manual' && S.wxType) WX.type = S.wxType;
if (S.wxMode === 'real') { fetchReal(); }
setInterval(() => { if (S.wxMode === 'real') fetchReal(); }, 15 * 60e3);
