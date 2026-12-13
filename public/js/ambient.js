// Ambient sound mixer: every channel is synthesised live with Web Audio (no files, no licences),
// plus the player's own audio files. Several channels play at once; state is kept in localStorage.
import { WX } from './weather.js';
import { hourNow } from './core.js';
const KEY = 'chill.ambient.v1';
let ctx = null, master = null, noiseBuf = null;
const R = Math.random, rr = (a, b) => a + R() * (b - a);

function ac() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = state.master; master.connect(ctx.destination);
  const n = ctx.sampleRate * 4; noiseBuf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = noiseBuf.getChannelData(c); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) { const w = R() * 2 - 1; b0 = .997 * b0 + w * .029; b1 = .985 * b1 + w * .032; b2 = .95 * b2 + w * .048; d[i] = (b0 + b1 + b2 + w * .02) * 2.2; } }   // soft pink-ish noise
  return ctx;
}
const noise = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.loopStart = R(); s.start(0, R() * 3); return s; };
const filt = (type, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
const lfo = (rate, depth, target, off = 0) => { const o = ctx.createOscillator(), g = gain(depth); o.frequency.value = rate; o.connect(g).connect(target); if (off) target.value = off; o.start(); return o; };
function env(out, t, a, peak, d) { const g = out.gain; g.cancelScheduledValues(t); g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(peak, t + a); g.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(dest, type, f, t, a, peak, d, detune = 0) { const o = ctx.createOscillator(), g = gain(0); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(g).connect(dest); env(g, t, a, peak, d); o.start(t); o.stop(t + a + d + .1); return o; }
// a repeating scheduler: fn(time) returns seconds until the next event
function every(ch, fn) { const tick = () => { if (!ch.on) return; const wait = fn(ctx.currentTime + .05); ch.timer = setTimeout(tick, Math.max(.05, wait) * 1000); }; tick(); }

const PENTA = [0, 2, 4, 7, 9];
const note = (root, deg, oct = 0) => root * Math.pow(2, (PENTA[((deg % 5) + 5) % 5] + 12 * (Math.floor(deg / 5) + oct)) / 12);

// each channel: start(out) builds its graph into `out` and returns a stop() for its nodes
const CH = [
  { id: 'rain', g: 'w', icon: '🌧️', name: 'Mưa', start(out, ch) {
      const n = noise(), lp = filt('lowpass', 2600), hp = filt('highpass', 300), g = gain(.55); n.connect(hp).connect(lp).connect(g).connect(out);
      const n2 = noise(), bp = filt('bandpass', 5200, .7), g2 = gain(.12); n2.connect(bp).connect(g2).connect(out);
      every(ch, t => { const b = filt('bandpass', rr(1800, 6000), 8), g3 = gain(0), s = noise(); s.connect(b).connect(g3).connect(out); env(g3, t, .002, rr(.15, .5), rr(.03, .08)); s.stop(t + .2); return rr(.02, .12); });   // drops
      return [n, n2]; } },
  { id: 'thunder', g: 'w', icon: '⛈️', name: 'Sấm xa', start(out, ch) {
      every(ch, t => { const s = noise(), lp = filt('lowpass', 180, .5), g = gain(0); s.connect(lp).connect(g).connect(out); env(g, t, rr(.3, 1), rr(.6, 1.1), rr(3, 6)); lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(90, t + 5); s.stop(t + 8); return rr(14, 32); });
      return []; } },
  { id: 'wind', g: 'w', icon: '🌬️', name: 'Gió', start(out) {
      const n = noise(), bp = filt('bandpass', 500, 1.4), g = gain(.4); n.connect(bp).connect(g).connect(out);
      const l1 = lfo(.07, 350, bp.frequency, 550), l2 = lfo(.11, .3, g.gain, .45);
      return [n, l1, l2]; } },
  { id: 'leaves', g: 'n', icon: '🍃', name: 'Lá xào xạc', start(out, ch) {
      const n = noise(), hp = filt('highpass', 2500), lp = filt('lowpass', 7000), g = gain(.05); n.connect(hp).connect(lp).connect(g).connect(out);
      every(ch, t => { const d = rr(1.5, 4); g.gain.setTargetAtTime(rr(.15, .45), t, d / 4); g.gain.setTargetAtTime(.04, t + d * .6, d / 3); return d + rr(.5, 3); });
      return [n]; } },
  { id: 'stream', g: 'n', icon: '💧', name: 'Nước róc rách', start(out, ch) {
      const n = noise(), bp = filt('bandpass', 900, .6), g = gain(.25); n.connect(bp).connect(g).connect(out); const l = lfo(.3, 250, bp.frequency, 900);
      every(ch, t => { const o = ctx.createOscillator(), og = gain(0), f = rr(500, 1400); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * rr(1.4, 2.2), t + .06); o.connect(og).connect(out); env(og, t, .005, rr(.03, .09), .07); o.start(t); o.stop(t + .15); return rr(.02, .18); });   // bubbles
      return [n, l]; } },
  { id: 'birds', g: 'n', icon: '🐦', name: 'Chim hót', start(out, ch) {
      every(ch, t => { const base = rr(2200, 4200), k = 2 + (R() * 5 | 0);
        for (let i = 0; i < k; i++) { const s = t + i * rr(.08, .16), o = ctx.createOscillator(), g = gain(0); o.type = 'sine'; o.frequency.setValueAtTime(base, s); o.frequency.exponentialRampToValueAtTime(base * rr(.7, 1.5), s + .07); o.connect(g).connect(out); env(g, s, .01, .07, .08); o.start(s); o.stop(s + .15); }
        return rr(1.2, 6); });
      return []; } },
  { id: 'crickets', g: 'n', icon: '🦗', name: 'Dế kêu', start(out, ch) {
      every(ch, t => { const f = rr(4200, 4800); for (let i = 0; i < 3; i++) tone(out, 'sine', f, t + i * .055, .004, .05, .035); return rr(.35, .9); });
      return []; } },
  { id: 'fire', g: 'n', icon: '🔥', name: 'Lửa tí tách', start(out, ch) {
      const n = noise(), lp = filt('lowpass', 600), g = gain(.18); n.connect(lp).connect(g).connect(out);
      every(ch, t => { const s = noise(), hp = filt('highpass', rr(1500, 4000)), gg = gain(0); s.connect(hp).connect(gg).connect(out); env(gg, t, .001, rr(.1, .6), rr(.01, .04)); s.stop(t + .1); return rr(.04, .5); });
      return [n]; } },
  { id: 'bell', g: 'z', icon: '🔔', name: 'Chuông chùa', start(out, ch) {
      every(ch, t => { const f = rr(98, 125);
        [[1, .5, 12], [2.0, .22, 8], [2.76, .25, 7], [5.4, .1, 4], [8.93, .05, 2.5], [.5, .25, 14]].forEach(([m, a, d]) => { tone(out, 'sine', f * m, t, .005, a * .6, d, rr(-4, 4)); tone(out, 'sine', f * m * 1.003, t, .005, a * .3, d); });
        return rr(14, 26); });
      return []; } },
  { id: 'mo', g: 'z', icon: '🪵', name: 'Gõ mõ', start(out, ch) {
      let beat = 0;
      every(ch, t => { const acc = beat++ % 8 === 0; const s = noise(), bp = filt('bandpass', 1200, 6), g = gain(0); s.connect(bp).connect(g).connect(out); env(g, t, .001, acc ? .9 : .55, .05); s.stop(t + .15);
        tone(out, 'sine', acc ? 560 : 620, t, .001, acc ? .5 : .32, .12); return beat % 32 === 0 ? 4 : .85; });
      return []; } },
  { id: 'flute', g: 'z', icon: '🎋', name: 'Sáo trúc', start(out, ch) {
      const rev = ctx.createConvolver(), len = ctx.sampleRate * 2.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / len, 3); }
      rev.buffer = ir; const wet = gain(.35); rev.connect(wet).connect(out);
      let deg = 5;
      every(ch, t => { const phrase = 3 + (R() * 5 | 0); let s = t;
        for (let i = 0; i < phrase; i++) { deg = Math.max(2, Math.min(11, deg + (R() * 5 | 0) - 2)); const d = rr(.4, 1.4) * (i === phrase - 1 ? 2 : 1), f = note(293.66, deg);
          const o = ctx.createOscillator(), g = gain(0), vib = lfo(5.2, f * .012, o.frequency, f); o.type = 'sine'; o.connect(g); g.connect(out); g.connect(rev);
          const br = noise(), bp = filt('bandpass', f * 2, 3), bg = gain(0); br.connect(bp).connect(bg).connect(out);
          g.gain.setValueAtTime(.0001, s); g.gain.linearRampToValueAtTime(.16, s + .08); g.gain.setTargetAtTime(.0001, s + d * .85, .12);
          bg.gain.setValueAtTime(.0001, s); bg.gain.linearRampToValueAtTime(.05, s + .04); bg.gain.setTargetAtTime(.0001, s + .15, .1);
          o.start(s); o.stop(s + d + .6); vib.stop(s + d + .6); br.stop(s + d + .6); s += d; }
        return s - t + rr(2, 5); });
      return []; } },
  { id: 'lofi', g: 'z', icon: '🎹', name: 'Nhạc lo-fi', start(out, ch) {
      const lp = filt('lowpass', 1800, .5); lp.connect(out); const vinyl = noise(), vh = filt('highpass', 3000), vg = gain(.02); vinyl.connect(vh).connect(vg).connect(out);
      const prog = [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]]; let bar = 0; const root = 220 * Math.pow(2, -3 / 12);
      every(ch, t => { const ch4 = prog[bar++ % 4], beat = 60 / 72;
        ch4.forEach((s, i) => tone(lp, 'triangle', root * Math.pow(2, s / 12), t + i * .02, .3, .07, beat * 4.2, rr(-8, 8)));
        tone(lp, 'sine', root / 2 * Math.pow(2, ch4[0] / 12), t, .02, .22, beat * 1.8);
        for (let i = 0; i < 8; i++) if (R() < .45) tone(lp, 'sine', root * 2 * Math.pow(2, pickN(ch4) / 12), t + i * beat / 2 + rr(0, .03), .005, .09, .6);
        for (let i = 0; i < 4; i++) { const k = noise(), kl = filt('lowpass', i % 2 ? 2500 : 140), kg = gain(0); k.connect(kl).connect(kg).connect(out); env(kg, t + i * beat, .002, i % 2 ? .12 : .5, i % 2 ? .08 : .18); k.stop(t + i * beat + .4); }
        return beat * 4; });
      return [vinyl]; } },
  // ---- thiên nhiên ----
  { id: 'ocean', g: 'n', icon: '🌊', name: 'Sóng biển', start(out, ch) {
      const n = noise(), lp = filt('lowpass', 500, .4), g = gain(0); n.connect(lp).connect(g).connect(out);
      every(ch, t => { const d = rr(6, 10); g.gain.setTargetAtTime(rr(.6, 1), t, d * .18); g.gain.setTargetAtTime(.08, t + d * .45, d * .2); lp.frequency.setTargetAtTime(1400, t, d * .2); lp.frequency.setTargetAtTime(350, t + d * .4, d * .25); return d; });
      return [n]; } },
  { id: 'waterfall', g: 'n', icon: '🏞️', name: 'Thác nước', start(out) {
      const n = noise(), lp = filt('lowpass', 1800, .3), g = gain(.6); n.connect(lp).connect(g).connect(out); const n2 = noise(), bp = filt('bandpass', 3500, .5), g2 = gain(.12); n2.connect(bp).connect(g2).connect(out);
      return [n, n2, lfo(.2, .08, g.gain, .6)]; } },
  { id: 'frogs', g: 'n', icon: '🐸', name: 'Ếch nhái', start(out, ch) {
      every(ch, t => { const f = rr(180, 320), k = 2 + (R() * 4 | 0);
        for (let i = 0; i < k; i++) { const s = t + i * .13, o = ctx.createOscillator(), am = ctx.createOscillator(), amg = gain(.5), g = gain(0); o.type = 'square'; o.frequency.value = f; am.frequency.value = 40; am.connect(amg).connect(g.gain);
          const lp = filt('lowpass', 900); o.connect(lp).connect(g).connect(out); env(g, s, .01, .06, .09); o.start(s); am.start(s); o.stop(s + .15); am.stop(s + .15); }
        return rr(.6, 2.5); });
      return []; } },
  { id: 'cicadas', g: 'n', icon: '🪲', name: 'Ve sầu', start(out) {
      const n = noise(), bp = filt('bandpass', 5500, 12), g = gain(.0), am = ctx.createOscillator(), amg = gain(.25); n.connect(bp).connect(g).connect(out); am.frequency.value = 90; am.connect(amg).connect(g.gain); am.start();
      const sw = lfo(.05, .18, g.gain, .22); return [n, am, sw]; } },
  { id: 'owl', g: 'n', icon: '🦉', name: 'Cú đêm', start(out, ch) {
      every(ch, t => { [[0, .25], [.45, .15], [.7, .6]].forEach(([dt, d]) => { const o = ctx.createOscillator(), g = gain(0), lp = filt('lowpass', 900); o.type = 'sine'; o.frequency.setValueAtTime(420, t + dt); o.frequency.linearRampToValueAtTime(380, t + dt + d); o.connect(lp).connect(g).connect(out); env(g, t + dt, .05, .25, d); o.start(t + dt); o.stop(t + dt + d + .2); });
        return rr(8, 18); });
      return []; } },
  // ---- thiền & nhạc cụ ----
  { id: 'chimes', g: 'z', icon: '🎐', name: 'Chuông gió', start(out, ch) {
      every(ch, t => { const k = 1 + (R() * 4 | 0); for (let i = 0; i < k; i++) { const f = note(880, R() * 8 | 0), s = t + i * rr(.1, .4); tone(out, 'sine', f, s, .003, .12, 3); tone(out, 'sine', f * 2.76, s, .003, .03, 1.2); } return rr(1, 5); });
      return []; } },
  { id: 'bowl', g: 'z', icon: '🥣', name: 'Chuông xoay (bát hát)', start(out, ch) {
      every(ch, t => { const f = rr(210, 240); [[1, .35, 18], [2.71, .12, 12], [5.1, .05, 7]].forEach(([m, a, d]) => { const o = ctx.createOscillator(), g = gain(0); o.frequency.value = f * m; o.connect(g).connect(out); env(g, t, 1.2, a, d); lfo(rr(3, 5), .03, g.gain).stop(t + d + 2); o.start(t); o.stop(t + d + 2); o.detune.value = rr(-3, 3); }); return rr(16, 24); });
      return []; } },
  { id: 'zither', g: 'z', icon: '🪕', name: 'Đàn tranh', start(out, ch) {
      let deg = 4;
      every(ch, t => { const k = 3 + (R() * 5 | 0); let s = t;
        for (let i = 0; i < k; i++) { deg = Math.max(0, Math.min(12, deg + (R() * 5 | 0) - 2)); const f = note(196, deg); tone(out, 'triangle', f, s, .002, .2, 2.2); tone(out, 'sine', f * 2, s, .002, .05, 1);
          if (R() < .3) { const o = ctx.createOscillator(), g = gain(0); o.type = 'triangle'; o.frequency.setValueAtTime(f, s + .3); o.frequency.linearRampToValueAtTime(f * 1.06, s + .6); o.connect(g).connect(out); env(g, s + .3, .01, .06, 1); o.start(s + .3); o.stop(s + 1.5); }   // nhấn nhá
          s += rr(.25, .7); }
        return s - t + rr(1.5, 4); });
      return []; } },
  // ---- văn phòng & phố ----
  { id: 'typing', g: 'o', icon: '⌨️', name: 'Gõ phím', start(out, ch) {
      every(ch, t => { const s = noise(), bp = filt('bandpass', rr(2500, 4500), 4), g = gain(0); s.connect(bp).connect(g).connect(out); env(g, t, .001, rr(.15, .35), .03); s.stop(t + .08); return R() < .08 ? rr(.6, 2) : rr(.07, .2); });
      return []; } },
  { id: 'crowd', g: 'o', icon: '🗣️', name: 'Quán đông người', start(out, ch) {
      const nodes = []; for (let i = 0; i < 4; i++) { const n = noise(), bp = filt('bandpass', rr(350, 900), 3), g = gain(.1); n.connect(bp).connect(g).connect(out); nodes.push(n, lfo(rr(2, 5), 90, bp.frequency, bp.frequency.value), lfo(rr(.3, 1.2), .08, g.gain, .1)); }
      every(ch, t => { tone(out, 'sine', rr(1800, 2600), t, .001, .04, .25); return rr(2, 7); });   // cups clinking
      return nodes; } },
  { id: 'city', g: 'o', icon: '🚗', name: 'Phố xá', start(out, ch) {
      const n = noise(), lp = filt('lowpass', 300), g = gain(.35); n.connect(lp).connect(g).connect(out);
      every(ch, t => { if (R() < .35) { const f = rr(380, 520); tone(out, 'square', f, t, .01, .03, .25); tone(out, 'square', f * 1.26, t, .01, .02, .25); }
        else { const s = noise(), bp = filt('bandpass', 400, 1), gg = gain(0); s.connect(bp).connect(gg).connect(out); gg.gain.setValueAtTime(.0001, t); gg.gain.linearRampToValueAtTime(.35, t + 1.5); gg.gain.linearRampToValueAtTime(.0001, t + 3.5); bp.frequency.setValueAtTime(300, t); bp.frequency.linearRampToValueAtTime(700, t + 1.5); bp.frequency.linearRampToValueAtTime(250, t + 3.5); s.stop(t + 4); }
        return rr(1.5, 5); });
      return [n]; } },
  { id: 'clock', g: 'o', icon: '🕰️', name: 'Đồng hồ tích tắc', start(out, ch) {
      let k = 0; every(ch, t => { tone(out, 'sine', k++ % 2 ? 1900 : 2300, t, .001, .1, .03); return 1; });
      return []; } },
  // ---- tiếng ồn tập trung ----
  { id: 'brown', g: 'f', icon: '🟤', name: 'Brown noise', start(out) { const n = noise(), lp = filt('lowpass', 250, .3), g = gain(.9); n.connect(lp).connect(g).connect(out); return [n]; } },
  { id: 'white', g: 'f', icon: '⚪', name: 'White noise', start(out) { const n = noise(), hp = filt('highpass', 200), g = gain(.25); n.connect(hp).connect(g).connect(out); return [n]; } },
];
const GROUPS = { w: '🌦️ Thời tiết', n: '🌳 Thiên nhiên', z: '🧘 Thiền & nhạc cụ', o: '🏙️ Văn phòng & phố', f: '🎧 Tiếng ồn tập trung' };
CH.sort((a, b) => 'wnzof'.indexOf(a.g) - 'wnzof'.indexOf(b.g));
const pickN = a => a[R() * a.length | 0];

const PRESETS = [
  { name: '🧘 Thiền', mix: { bell: .7, mo: .6, stream: .4, flute: .5 } },
  { name: '🌧️ Mưa đêm', mix: { rain: .8, thunder: .5, crickets: .25 } },
  { name: '☕ Quán cà phê', mix: { lofi: .6, rain: .3 } },
  { name: '🌳 Rừng sớm', mix: { birds: .7, leaves: .5, stream: .5, wind: .2 } },
  { name: '🏕️ Lửa trại', mix: { fire: .7, crickets: .5, wind: .25 } },
  { name: '🎋 Chùa trên núi', mix: { wind: .5, bell: .6, flute: .6, leaves: .3 } },
  { name: '🏖️ Bờ biển', mix: { ocean: .8, wind: .3, birds: .2 } },
  { name: '🌾 Đêm đồng quê', mix: { frogs: .6, crickets: .5, owl: .4, stream: .3 } },
  { name: '☀️ Trưa hè', mix: { cicadas: .6, leaves: .4, chimes: .4 } },
  { name: '💻 Tập trung code', mix: { brown: .5, typing: .3, rain: .3 } },
  { name: '🎶 Nhạc dân tộc', mix: { zither: .7, flute: .5, stream: .3 } },
];

const state = Object.assign({ master: .6, vol: {}, on: {}, wx: true }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const FIRST = !localStorage.getItem(KEY);
state.wx = true;   // weather sounds are on every time the app opens
if (FIRST) Object.assign(state.on, { lofi: 1, rain: 1 }), Object.assign(state.vol, { lofi: .6, rain: .3 });   // first launch: the café mix
const save = () => localStorage.setItem(KEY, JSON.stringify({ master: state.master, vol: state.vol, on: state.on, wx: state.wx, shuffle: state.shuffle }));
const live = {};   // id -> {on, out, nodes, timer}

function startCh(id) {
  ac(); if (ctx.state === 'suspended') ctx.resume();
  stopCh(id, true);
  const c = CH.find(c => c.id === id), out = gain(0); out.connect(master);
  const L = live[id] = { on: true, out, nodes: [] }; L.nodes = c.start(out, L) || [];
  out.gain.setTargetAtTime(level(id), ctx.currentTime, .4);
}
// what the current weather sounds like (channel -> volume)
function wxMix() {
  const t = WX.type, h = hourNow(), night = h < 5.5 || h > 19, m = {};
  const add = (id, v) => m[id] = Math.max(m[id] || 0, v);
  if (t === 'drizzle') add('rain', .3); if (t === 'rain' || t === 'sleet') add('rain', .6); if (t === 'heavy' || t === 'hail') add('rain', .9);
  if (t === 'storm') { add('rain', .9); add('thunder', .8); add('wind', .4); }
  if (t === 'windy') { add('wind', .7); add('leaves', .5); } if (t === 'dust' || t === 'blizzard') add('wind', .85); if (t === 'snow') add('wind', .3);
  if (t === 'cloudy' || t === 'overcast') add('wind', .2);
  if (['clear', 'partly', 'cloudy', 'heat', 'windy'].includes(t)) add(night ? 'crickets' : 'birds', .35);
  return m;
}
let W = {};
const level = id => Math.max(state.on[id] ? state.vol[id] ?? .5 : 0, state.wx ? W[id] || 0 : 0);
// one voice per channel: wanted by the player and/or by the weather, never both at once
function sync() {
  W = state.wx ? wxMix() : {};
  if (!ctx && !Object.keys(state.on).length && !Object.keys(W).length) return;
  if (!ctx && !unlocked) return;
  for (const c of CH) { const want = level(c.id) > 0;
    if (want && !live[c.id]) startCh(c.id); else if (!want && live[c.id]) stopCh(c.id);
    else if (want) live[c.id].out.gain.setTargetAtTime(level(c.id), ctx.currentTime, .5); }
}
let unlocked = false;
setInterval(() => { if (unlocked) { sync(); if (P.classList.contains('on') && !P.matches(':active')) render(); } }, 3000);
function stopCh(id, now) {
  const L = live[id]; if (!L) return; L.on = false; clearTimeout(L.timer); delete live[id];
  const t = ctx.currentTime; L.out.gain.setTargetAtTime(0, t, now ? .02 : .3);
  setTimeout(() => { L.nodes.forEach(n => { try { n.stop(); } catch { } }); L.out.disconnect(); }, now ? 100 : 1500);
}
// the player's own files: looped <audio> elements routed through the master
const files = [];
function addFiles(list) {
  ac();
  for (const f of list) { const a = new Audio(URL.createObjectURL(f)); a.loop = true; const src = ctx.createMediaElementSource(a), g = gain(.6); src.connect(g).connect(master);
    files.push({ name: f.name.replace(/\.[^.]+$/, ''), a, g, on: true }); a.play(); }
  render();
}

// ---------------- UI ----------------
const css = document.createElement('style'); css.textContent = `
#ambP{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(980px,94vw);max-height:88vh;display:none;flex-direction:column;z-index:12;background:#151a2b;color:#e9ecff;border:1px solid #ffffff1c;border-radius:18px;box-shadow:0 20px 60px #000b,0 0 0 100vmax #0007;font:13px Segoe UI,sans-serif;overflow:hidden}
#ambP.on{display:flex}
#ambP .hd{display:flex;align-items:center;gap:14px;padding:16px 20px;background:linear-gradient(120deg,#2a3360,#1b2140);border-bottom:1px solid #ffffff14}
#ambP .hd h2{margin:0;font-size:18px;flex:1;display:flex;align-items:center;gap:8px}
#ambP .vol{display:flex;align-items:center;gap:8px;background:#0003;padding:6px 12px;border-radius:99px}
#ambP .vol input{width:140px}
#ambP .x{background:#ffffff14;border:0;color:inherit;width:32px;height:32px;border-radius:10px;cursor:pointer;font-size:15px}
#ambP .x:hover{background:#ff5d5d55}
#ambP .bd{padding:14px 20px;overflow:auto;display:flex;flex-direction:column;gap:14px}
#ambP .sec{font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.55;font-weight:700;margin-bottom:6px}
#ambP .now{display:flex;flex-wrap:wrap;gap:6px;min-height:34px;align-items:center;padding:8px 10px;background:#ffffff08;border-radius:12px}
#ambP .now .chip{display:inline-flex;align-items:center;gap:6px;background:#7896ff33;border:1px solid #8ea6ff66;border-radius:99px;padding:4px 6px 4px 10px;cursor:pointer;font:inherit;color:inherit}
#ambP .now .chip.w{background:#4cc9f022;border-color:#4cc9f066}
#ambP .now .chip i{font-style:normal;opacity:.6}#ambP .now .chip:hover i{opacity:1;color:#ff8080}
#ambP .now .empty{opacity:.5}
#ambP .sw{display:flex;align-items:center;gap:10px;cursor:pointer;user-select:none}
#ambP .sw input{display:none}#ambP .sw b{width:38px;height:22px;border-radius:99px;background:#ffffff26;position:relative;transition:.2s}
#ambP .sw b:after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:.2s}
#ambP .sw input:checked+b{background:#4cc9f0}#ambP .sw input:checked+b:after{left:19px}
#ambP .pres{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
#ambP .pres button{background:#ffffff0d;border:1px solid #ffffff1a;color:inherit;border-radius:12px;padding:10px 8px;cursor:pointer;font:600 12px Segoe UI;display:flex;flex-direction:column;align-items:center;gap:4px}
#ambP .pres button.cur{background:#7896ff44;border-color:#a8baff}#ambP .pres button span{font-size:22px}#ambP .pres button:hover{background:#7896ff33;border-color:#8ea6ff88}
#ambP .tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid #ffffff14;padding-bottom:8px}
#ambP .tabs button{background:none;border:0;color:inherit;opacity:.6;padding:6px 12px;border-radius:9px;cursor:pointer;font:600 13px Segoe UI}
#ambP .tabs button.on{opacity:1;background:#7896ff33}#ambP .tabs button em{font-style:normal;background:#8ea6ff;color:#151a2b;border-radius:99px;padding:0 6px;margin-left:5px;font-size:11px}
#ambP .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}
#ambP .tile{background:#ffffff08;border:1px solid #ffffff14;border-radius:14px;padding:12px 10px 10px;display:flex;flex-direction:column;align-items:center;gap:6px;position:relative;transition:.15s}
#ambP .tile button.t{all:unset;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px;width:100%}
#ambP .tile .ico{font-size:30px;width:56px;height:56px;display:grid;place-items:center;border-radius:16px;background:#ffffff0d;transition:.15s}
#ambP .tile .nm{font-weight:600;text-align:center;font-size:12px;line-height:1.25}
#ambP .tile:hover{border-color:#8ea6ff66}
#ambP .tile.on{background:#7896ff22;border-color:#8ea6ffaa}#ambP .tile.on .ico{background:#8ea6ff55;box-shadow:0 0 18px #8ea6ff77}
#ambP .tile.w{border-color:#4cc9f077}#ambP .tile.w .ico{background:#4cc9f033}
#ambP .tile .badge{position:absolute;top:6px;right:8px;font-size:12px}
#ambP .tile input{width:100%;accent-color:#8ea6ff}
#ambP .tile .off{height:16px;font-size:11px;opacity:.4}
#ambP .ft{display:flex;gap:8px;justify-content:space-between;padding:12px 20px;border-top:1px solid #ffffff14;background:#0002}
#ambP .ft button{background:#ffffff12;border:1px solid #ffffff22;color:inherit;border-radius:10px;padding:7px 14px;cursor:pointer;font:600 12px Segoe UI}
#ambP .ft button:hover{background:#7896ff44}
#ambP input[type=range]{accent-color:#8ea6ff}
#ambP .eq{display:inline-flex;gap:2px;height:14px;align-items:flex-end}#ambP .eq i{width:3px;background:#8ea6ff;animation:ambEq .9s infinite ease-in-out alternate}#ambP .eq i:nth-child(2){animation-delay:.3s}#ambP .eq i:nth-child(3){animation-delay:.6s}
@keyframes ambEq{from{height:3px}to{height:14px}}`;
document.head.append(css);
const P = document.createElement('div'); P.id = 'ambP'; document.body.append(P);
const fileIn = Object.assign(document.createElement('input'), { type: 'file', accept: 'audio/*', multiple: true, hidden: true }); fileIn.onchange = () => { addFiles(fileIn.files); fileIn.value = ''; }; document.body.append(fileIn);

let tab = 'w', curPre = FIRST ? PRESETS.findIndex(p => p.name.includes('Quán cà phê')) : -1, nextShuffle = 0;
const SHUF_MS = 5 * 60 * 1000;
function applyPreset(i) {
  unlocked = true; curPre = i; const mix = PRESETS[i].mix; state.on = {};
  for (const [id, v] of Object.entries(mix)) { state.vol[id] = v; state.on[id] = 1; }
  if (state.shuffle) nextShuffle = Date.now() + SHUF_MS;
  save(); sync(); render(); mini?.();
}
function shufflePick() { let i; do i = R() * PRESETS.length | 0; while (i === curPre && PRESETS.length > 1); applyPreset(i); }
function setShuffle(on) { state.shuffle = on; save(); if (on) { nextShuffle = Date.now() + SHUF_MS; if (!Object.keys(live).length) shufflePick(); } render(); mini?.(); }
setInterval(() => { if (state.shuffle && unlocked && nextShuffle && Date.now() >= nextShuffle) shufflePick(); }, 5000);
const leftTxt = () => { const ms = Math.max(0, nextShuffle - Date.now()); return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`; };
function render() {
  const mine = CH.filter(c => state.on[c.id]), wxOnly = CH.filter(c => !state.on[c.id] && live[c.id]), fon = files.filter(f => f.on);
  const playing = mine.length + wxOnly.length + fon.length;
  const count = g => CH.filter(c => c.g === g && live[c.id]).length;
  const tile = c => { const on = !!state.on[c.id], w = !on && !!live[c.id];
    return `<div class="tile ${on ? 'on' : w ? 'w' : ''}">${W[c.id] && state.wx ? '<span class="badge" title="Đang phát theo thời tiết">🌦️</span>' : ''}
      <button class="t" data-t="${c.id}" title="${on ? 'Tắt' : 'Bật'}"><span class="ico">${c.icon}</span><span class="nm">${c.name}</span></button>
      ${on ? `<input type="range" min="0" max="1" step=".01" value="${state.vol[c.id] ?? .5}" data-v="${c.id}" title="Âm lượng">` : `<span class="off">${w ? 'theo thời tiết' : 'bấm để bật'}</span>`}</div>`; };
  P.innerHTML = `<div class="hd"><h2>🎵 Âm thanh nền ${playing ? '<span class="eq"><i></i><i></i><i></i></span>' : ''}</h2>
    <div class="vol" title="Âm lượng tổng">🔊<input type="range" min="0" max="1" step=".01" value="${state.master}" data-master></div>
    <button class="x" data-x title="Đóng (Esc)">✖</button></div>
  <div class="bd">
    <div><div class="sec">Đang phát</div><div class="now">${playing ? [
      ...mine.map(c => `<button class="chip" data-t="${c.id}" title="Tắt">${c.icon} ${c.name} <i>✕</i></button>`),
      ...wxOnly.map(c => `<span class="chip w" title="Theo thời tiết">${c.icon} ${c.name} 🌦️</span>`),
      ...fon.map(f => `<span class="chip">🎧 ${f.name}</span>`)].join('') : '<span class="empty">Chưa có âm thanh nào. Chọn một bộ trộn sẵn hoặc bấm vào ô bên dưới.</span>'}</div></div>
    <label class="sw"><input type="checkbox" data-wx ${state.wx ? 'checked' : ''}><b></b> 🌦️ Tự phát âm thanh theo thời tiết hiện tại <small style="opacity:.55">(không phát trùng với âm bạn đã bật)</small></label>
    <label class="sw"><input type="checkbox" data-shuf ${state.shuffle ? 'checked' : ''}><b></b> 🔀 Tự đổi bộ trộn ngẫu nhiên mỗi 5 phút ${state.shuffle && nextShuffle ? `<small style="opacity:.55">· đổi sau ${leftTxt()}</small>` : ''}</label>
    <div><div class="sec">Bộ trộn sẵn</div><div class="pres">${PRESETS.map((p, i) => { const [ic, ...nm] = p.name.split(' '); return `<button data-pre="${i}" class="${i === curPre ? 'cur' : ''}"><span>${ic}</span>${nm.join(' ')}</button>`; }).join('')}</div></div>
    <div><div class="tabs">${Object.entries(GROUPS).map(([g, n]) => `<button data-tab="${g}" class="${tab === g ? 'on' : ''}">${n}${count(g) ? `<em>${count(g)}</em>` : ''}</button>`).join('')}<button data-tab="u" class="${tab === 'u' ? 'on' : ''}">🎧 File của bạn${fon.length ? `<em>${fon.length}</em>` : ''}</button></div></div>
    <div class="tiles">${tab === 'u'
      ? files.map((f, i) => `<div class="tile ${f.on ? 'on' : ''}"><button class="t" data-ft="${i}"><span class="ico">🎧</span><span class="nm">${f.name}</span></button><input type="range" min="0" max="1" step=".01" value="${f.g.gain.value}" data-fv="${i}"></div>`).join('') + `<div class="tile"><button class="t" data-add><span class="ico">➕</span><span class="nm">Thêm file âm thanh</span></button><span class="off">mp3, ogg, wav…</span></div>`
      : CH.filter(c => c.g === tab).map(tile).join('')}</div>
  </div>
  <div class="ft"><button data-add>➕ Thêm file của bạn</button><button data-stop>⏹ Tắt hết</button></div>`;
}
P.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.x != null) P.classList.remove('on');
  else if (b.dataset.tab) { tab = b.dataset.tab; render(); }
  else if (b.dataset.t) { unlocked = true; const id = b.dataset.t; if (state.on[id]) delete state.on[id]; else state.on[id] = 1; save(); sync(); render(); }
  else if (b.dataset.ft) { const f = files[+b.dataset.ft]; f.on = !f.on; f.on ? f.a.play() : f.a.pause(); render(); }
  else if (b.dataset.pre) applyPreset(+b.dataset.pre);
  else if (b.dataset.add != null) fileIn.click();
  else if (b.dataset.stop != null) { files.forEach(f => { f.on = false; f.a.pause(); }); state.on = {}; state.wx = false; save(); sync(); render(); }
});
P.addEventListener('input', e => {
  const t = e.target, v = +t.value;
  if (t.dataset.master != null) { state.master = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, .05); }
  else if (t.dataset.v) { state.vol[t.dataset.v] = v; state.on[t.dataset.v] = 1; unlocked = true; sync(); }
  else if (t.dataset.shuf != null) { unlocked = true; setShuffle(t.checked); }
  else if (t.dataset.wx != null) { state.wx = t.checked; unlocked = true; sync(); render(); }
  else if (t.dataset.fv) files[+t.dataset.fv].g.gain.value = v;
  save();
});

export function mountAmbient(before) {
  const b = document.createElement('button'); b.className = 'btn'; b.textContent = '🎵'; b.title = 'Âm thanh nền'; before.before(b);
  b.onclick = () => { P.classList.toggle('on'); render(); };
  render();
  // browsers only allow sound after a user gesture: resume last session's mix on the first click/key
  const resume = () => { removeEventListener('pointerdown', resume, true); removeEventListener('keydown', resume, true); unlocked = true; if (state.shuffle) nextShuffle = Date.now() + SHUF_MS; sync(); render(); };
  addEventListener('pointerdown', resume, true); addEventListener('keydown', resume, true);
}
addEventListener('keydown', e => { if (e.key === 'Escape') P.classList.remove('on'); });
// ---- mini "island" player: bottom centre while the mixer is closed and something plays ----
const MI = document.createElement('div'); MI.id = 'ambMini'; document.body.append(MI);
const mcss = document.createElement('style'); mcss.textContent = `
#ambMini{position:fixed;left:50%;bottom:14px;transform:translate(-50%,30px);opacity:0;pointer-events:none;z-index:11;display:flex;align-items:center;gap:10px;background:#0b0e18f2;color:#eef;border:1px solid #ffffff1f;border-radius:99px;padding:7px 8px 7px 14px;box-shadow:0 10px 30px #0009;font:600 12px Segoe UI;transition:.35s cubic-bezier(.2,1.3,.4,1);cursor:pointer;max-width:70vw}
#ambMini.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}
#ambMini:hover{padding-left:18px;box-shadow:0 10px 34px #000b,0 0 0 1px #8ea6ff66}
#ambMini .ics{display:flex;gap:2px;font-size:16px;overflow:hidden;white-space:nowrap}
#ambMini .eq{display:inline-flex;gap:2px;height:14px;align-items:flex-end}#ambMini .eq i{width:3px;background:#8ea6ff;animation:ambEq .9s infinite ease-in-out alternate}#ambMini .eq i:nth-child(2){animation-delay:.3s}#ambMini .eq i:nth-child(3){animation-delay:.6s}
#ambMini.paused .eq i{animation:none;height:3px}
#ambMini .mv{display:flex;align-items:center;gap:4px;cursor:default}#ambMini .mv input{width:80px;accent-color:#8ea6ff}#ambMini button.act{background:#8ea6ff;color:#0b0e18}#ambMini button{border:0;background:#ffffff14;color:inherit;width:30px;height:30px;border-radius:50%;cursor:pointer;font-size:13px}#ambMini button:hover{background:#8ea6ff55}`;
document.head.append(mcss);
let muted = false;
MI.innerHTML = `<span class="eq"><i></i><i></i><i></i></span><span class="ics"></span><span class="lbl" style="opacity:.6"></span>
  <span class="mv" title="Âm lượng tổng">🔊<input type="range" min="0" max="1" step=".01" data-mvol></span>
  <button data-mshuf title="Tự đổi bộ trộn mỗi 5 phút">🔀</button><button data-mp></button><button data-ms title="Tắt hết">✕</button>`;
const mq = k => MI.querySelector(k);
function mini() {
  const ids = Object.keys(live), fon = files.filter(f => f.on), n = ids.length + fon.length;
  MI.classList.toggle('on', n > 0 && !P.classList.contains('on')); MI.classList.toggle('paused', muted);
  if (!n) return;
  const ics = ids.map(id => CH.find(c => c.id === id)?.icon).concat(fon.map(() => '🎧'));
  mq('.ics').textContent = ics.slice(0, 7).join('') + (ics.length > 7 ? ` +${ics.length - 7}` : '');
  mq('.lbl').textContent = muted ? 'Tạm dừng' : state.shuffle ? `${curPre >= 0 ? PRESETS[curPre].name : n + ' âm'} · ${leftTxt()}` : curPre >= 0 && Object.keys(state.on).length ? PRESETS[curPre].name : n + ' âm thanh';
  const v = mq('[data-mvol]'); if (document.activeElement !== v) v.value = state.master;
  const sb = mq('[data-mshuf]'); sb.classList.toggle('act', !!state.shuffle); sb.title = state.shuffle ? 'Đang tự đổi mỗi 5 phút (bấm để tắt)' : 'Bật tự đổi bộ trộn mỗi 5 phút';
  const pb = mq('[data-mp]'); pb.textContent = muted ? '▶' : '⏸'; pb.title = muted ? 'Phát tiếp' : 'Tạm dừng';
}
MI.addEventListener('input', e => { if (e.target.dataset.mvol != null) { state.master = +e.target.value; if (ctx && !muted) master.gain.setTargetAtTime(state.master, ctx.currentTime, .05); save(); } });
MI.addEventListener('click', e => {
  if (e.target.closest('.mv')) return;
  const b = e.target.closest('button');
  if (b?.dataset.mp != null) { muted = !muted; if (ctx) master.gain.setTargetAtTime(muted ? 0 : state.master, ctx.currentTime, .15); files.forEach(f => f.on && (muted ? f.a.pause() : f.a.play())); }
  else if (b?.dataset.mshuf != null) setShuffle(!state.shuffle);
  else if (b?.dataset.ms != null) { muted = false; if (ctx) master.gain.setTargetAtTime(state.master, ctx.currentTime, .1); state.shuffle = false; P.querySelector('[data-stop]')?.click(); }
  else { P.classList.add('on'); render(); }
  mini();
});
new MutationObserver(mini).observe(P, { attributes: true, attributeFilter: ['class'], childList: true });
setInterval(mini, 1000);
