// Demo data for static hosting (no local server): a made-up PC whose apps open, work and close over time.
const APPS = [
  ['chrome', 'Chrome', 18, 2400], ['vscode', 'VS Code', 10, 1500], ['spotify', 'Spotify', 3, 400], ['discord', 'Discord', 6, 700],
  ['steam', 'Steam', 4, 600], ['word', 'Word', 5, 500], ['excel', 'Excel', 6, 650], ['explorer', 'File Explorer', 4, 300],
  ['zalo', 'Zalo', 5, 450], ['teams', 'Teams', 9, 900], ['photoshop', 'Photoshop', 7, 2200], ['obs', 'OBS Studio', 3, 800],
];
const BG = [['svchost', 'system', 70, 1500], ['defender', 'security', 2, 300], ['node', 'dev', 3, 250], ['python', 'dev', 2, 180], ['updater', 'background', 4, 120], ['audiodg', 'system', 1, 40]];
const t0 = Date.now(), rnd = (a, b) => a + Math.random() * (b - a);
const open = new Map(); let fg = null;
const life = () => rnd(240, 1500);   // seconds an app stays open
for (const a of APPS.slice(0, 7)) open.set(a[0], { since: Date.now() / 1000 - rnd(600, 30000), until: Date.now() / 1000 + life(), busy: Math.random() });

export function demoSnapshot() {
  const now = Date.now() / 1000;
  for (const [k, o] of open) if (now > o.until && open.size > 4) open.delete(k);
  if (open.size < 9 && Math.random() < .03) { const a = APPS.filter(a => !open.has(a[0])); if (a.length) { const p = a[Math.floor(Math.random() * a.length)]; open.set(p[0], { since: now, until: now + life(), busy: Math.random() }); } }
  if (!fg || !open.has(fg) || Math.random() < .05) fg = [...open.keys()][Math.floor(Math.random() * open.size)];
  const procs = [], companies = [];
  for (const [k, o] of open) {
    const [, name, n, mem] = APPS.find(a => a[0] === k);
    o.busy = Math.max(0, Math.min(1, o.busy + rnd(-.15, .15)));
    const load = +(o.busy * rnd(.5, 3)).toFixed(2), gpu = k === 'obs' || k === 'steam' || k === 'photoshop' ? Math.round(o.busy * 40) : 0;
    const age = Math.round(now - o.since), memMB = Math.round(mem * rnd(.85, 1.15));
    companies.push({ key: k, name, icon: false, load, gpu, memMB, n, title: name, age, hung: false, fg: k === fg });
    for (let i = 0; i < n; i++) procs.push({ id: k + i, key: k, co: k, name, cat: 'app', load: +(load / n).toFixed(2), gpu: i ? 0 : gpu, memMB: Math.round(memMB / n), procs: 1, title: i ? '' : name, icon: false, age, hung: false, fg: k === fg && !i });
  }
  for (const [k, cat, n, mem] of BG) procs.push({ id: k, key: k, co: null, name: k, cat, load: +rnd(0, .4).toFixed(2), gpu: 0, memMB: mem, procs: n, title: '', icon: false, age: Math.round(now - t0 / 1000 + 30000), hung: false, fg: false });
  const cpu = Math.min(95, companies.reduce((a, c) => a + c.load, 0) * 1.6 + rnd(3, 8)), memTotal = 16 * 2 ** 30;
  const memUsed = Math.min(memTotal * .95, (companies.reduce((a, c) => a + c.memMB, 0) + 3500) * 2 ** 20);
  return { cores: 8, procs, companies, t: Date.now(), uptime: now - t0 / 1000 + 30000, demo: true,
    totals: { cpu: +cpu.toFixed(1), memUsed, memTotal, gpu: { name: 'Demo GPU', util: Math.round(rnd(3, 30)), temp: Math.round(rnd(42, 60)), memUsed: 2000, memTotal: 8192, watts: 40 },
      net: { rx: rnd(1e4, 2e6), tx: rnd(1e4, 5e5) }, disk: { read: rnd(0, 3e6), write: rnd(0, 1e6), busy: rnd(0, 10) }, bat: null,
      drives: [{ id: 'C:', size: 512e9, free: 180e9 }], online: true, idle: 0, cpuTemp: 0 } };
}
