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
const save = () => localStorage.setItem(KEY, JSON.stringify({ master: state.master, vol: state.vol, on: state.on, wx: state.wx }));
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
setInterval(() => { if (unlocked) { sync(); if (P.classList.contains('on')) render(); } }, 3000);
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
#ambP{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(1100px,94vw);height:min(86vh,900px);box-sizing:border-box;padding:18px 20px!important;overflow:auto;display:none;z-index:12;background:rgba(22,26,40,.94);color:#eef;border:1px solid #ffffff22;border-radius:14px;padding:12px;box-shadow:0 10px 40px #000a,0 0 0 100vmax #0006;font:13px Segoe UI,sans-serif;backdrop-filter:blur(8px)}
#ambP.on{display:block}#ambP h3{margin:0 0 8px;display:flex;justify-content:space-between;align-items:center;font-size:15px}
#ambP .pre{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px}#ambP .pre button,#ambP .tools button{background:#ffffff14;border:1px solid #ffffff26;color:inherit;border-radius:8px;padding:4px 8px;cursor:pointer;font-size:12px}
#ambP .pre button:hover,#ambP .tools button:hover{background:#7896ff44}
#ambP .list{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px 10px}#ambP .gh{grid-column:1/-1}#ambP h3{font-size:19px!important}#ambP .ch{border:1px solid #ffffff12;display:grid;grid-template-columns:40px 1fr 96px;padding:6px 8px!important;align-items:center;gap:6px;padding:4px 6px;border-radius:9px;margin:2px 0}
#ambP .ch.on{background:#7896ff26}#ambP .gh{margin:10px 0 3px;font-weight:700;opacity:.75;font-size:12px}#ambP .ch.wxon{background:#4cc9f01c}#ambP .wxr{display:flex;gap:6px;align-items:center;margin:0 0 10px;cursor:pointer}#ambP .ch .ic{width:38px;height:38px;font-size:20px!important;border-radius:9px;border:1px solid #ffffff26;background:#ffffff10;cursor:pointer;font-size:17px}
#ambP .ch.on .ic{background:#7896ff66;border-color:#a8baff}#ambP input[type=range]{width:96px;accent-color:#8ea6ff}
#ambP .tools{display:flex;gap:6px;margin-top:10px;align-items:center}#ambP .mv{display:flex;align-items:center;gap:8px;margin:0 0 10px;max-width:420px}#ambP .pre button{padding:6px 12px!important;font-size:13px!important}#ambP .mv input{flex:1;width:auto}
#ambP .eq{display:inline-flex;gap:2px;height:12px;align-items:flex-end;margin-left:6px}#ambP .eq i{width:3px;background:#8ea6ff;animation:ambEq .9s infinite ease-in-out alternate}#ambP .eq i:nth-child(2){animation-delay:.3s}#ambP .eq i:nth-child(3){animation-delay:.6s}
@keyframes ambEq{from{height:3px}to{height:12px}}`;
document.head.append(css);
const P = document.createElement('div'); P.id = 'ambP'; document.body.append(P);
const fileIn = Object.assign(document.createElement('input'), { type: 'file', accept: 'audio/*', multiple: true, hidden: true }); fileIn.onchange = () => { addFiles(fileIn.files); fileIn.value = ''; }; document.body.append(fileIn);

function render() {
  const playing = Object.keys(live).length + files.filter(f => f.on).length;
  P.innerHTML = `<h3><span>🎵 Âm thanh nền${playing ? '<span class="eq"><i></i><i></i><i></i></span>' : ''}</span><button data-x style="background:none;border:0;color:inherit;cursor:pointer;font-size:15px">✖</button></h3>
  <div class="mv">🔊<input type="range" min="0" max="1" step=".01" value="${state.master}" data-master></div>
  <label class="wxr"><input type="checkbox" data-wx ${state.wx ? 'checked' : ''}> 🌦️ Nghe âm thanh thời tiết hiện tại</label>
  <div class="pre">${PRESETS.map((p, i) => `<button data-pre="${i}">${p.name}</button>`).join('')}</div>
  <div class="list">${CH.map((c, i) => `${CH[i - 1]?.g !== c.g ? `<div class="gh">${GROUPS[c.g]}</div>` : ''}<div class="ch ${state.on[c.id] ? 'on' : live[c.id] ? 'wxon' : ''}"><button class="ic" data-t="${c.id}" title="Bật/tắt">${c.icon}</button><span>${c.name}${W[c.id] && state.wx ? ' <small title="Đang phát theo thời tiết">🌦️</small>' : ''}</span><input type="range" min="0" max="1" step=".01" value="${state.vol[c.id] ?? .5}" data-v="${c.id}"></div>`).join('')}
  ${files.map((f, i) => `<div class="ch ${f.on ? 'on' : ''}"><button class="ic" data-ft="${i}">🎧</button><span title="${f.name}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${f.name}</span><input type="range" min="0" max="1" step=".01" value="${f.g.gain.value}" data-fv="${i}"></div>`).join('')}
  </div>
  <div class="tools"><button data-add>➕ Thêm file của bạn</button><button data-stop>⏹ Tắt hết</button></div>`;
}
P.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.x != null) P.classList.remove('on');
  else if (b.dataset.t) { unlocked = true; const id = b.dataset.t; if (state.on[id]) delete state.on[id]; else state.on[id] = 1; save(); sync(); render(); }
  else if (b.dataset.ft) { const f = files[+b.dataset.ft]; f.on = !f.on; f.on ? f.a.play() : f.a.pause(); render(); }
  else if (b.dataset.pre) { unlocked = true; const mix = PRESETS[+b.dataset.pre].mix; state.on = {}; for (const [id, v] of Object.entries(mix)) { state.vol[id] = v; state.on[id] = 1; } save(); sync(); render(); }
  else if (b.dataset.add != null) fileIn.click();
  else if (b.dataset.stop != null) { files.forEach(f => { f.on = false; f.a.pause(); }); state.on = {}; state.wx = false; save(); sync(); render(); }
});
P.addEventListener('input', e => {
  const t = e.target, v = +t.value;
  if (t.dataset.master != null) { state.master = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, .05); }
  else if (t.dataset.v) { state.vol[t.dataset.v] = v; state.on[t.dataset.v] = 1; unlocked = true; sync(); }
  else if (t.dataset.wx != null) { state.wx = t.checked; unlocked = true; sync(); render(); }
  else if (t.dataset.fv) files[+t.dataset.fv].g.gain.value = v;
  save();
});

export function mountAmbient(before) {
  const b = document.createElement('button'); b.className = 'btn'; b.textContent = '🎵'; b.title = 'Âm thanh nền'; before.before(b);
  b.onclick = () => { P.classList.toggle('on'); render(); };
  render();
  // browsers only allow sound after a user gesture: resume last session's mix on the first click/key
  const resume = () => { removeEventListener('pointerdown', resume, true); removeEventListener('keydown', resume, true); unlocked = true; sync(); render(); };
  addEventListener('pointerdown', resume, true); addEventListener('keydown', resume, true);
}
addEventListener('keydown', e => { if (e.key === 'Escape') P.classList.remove('on'); });
