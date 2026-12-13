// Chill Corp server: reads the real Windows process tree + performance counters and serves the game.
// Run: node server.js  ->  http://localhost:5173
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile, spawn } = require('child_process');

const PORT = 5173, POLL_MS = 2000, CORES = os.cpus().length;

const KNOWN = { appcorp: 'Chill Corp', chillcorp: 'Chill Corp',
  photoshop: 'Photoshop', illustrator: 'Illustrator', afterfx: 'After Effects', 'adobe premiere pro': 'Premiere',
  chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', opera: 'Opera', brave: 'Brave',
  code: 'VS Code', devenv: 'Visual Studio', discord: 'Discord', spotify: 'Spotify', slack: 'Slack',
  teams: 'Teams', 'ms-teams': 'Teams', zoom: 'Zoom', steam: 'Steam', steamwebhelper: 'Steam Web',
  obs64: 'OBS', blender: 'Blender', unity: 'Unity', winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint',
  outlook: 'Outlook', notepad: 'Notepad', explorer: 'Explorer', figma: 'Figma', telegram: 'Telegram',
  zalo: 'Zalo', claude: 'Claude', vlc: 'VLC', windowsterminal: 'Terminal', 'comfy desktop': 'ComfyUI',
  chatgpt: 'ChatGPT', notion: 'Notion', obsidian: 'Obsidian', taskmgr: 'Task Manager', msedgewebview2: 'WebView2',
  python: 'Python', pythonw: 'Python (bg)', node: 'Node.js', java: 'Java', javaw: 'Java', dotnet: '.NET',
  git: 'Git', docker: 'Docker', 'com.docker.backend': 'Docker Engine', vmmem: 'WSL VM', wsl: 'WSL',
  ollama: 'Ollama', postgres: 'PostgreSQL', mysqld: 'MySQL', 'redis-server': 'Redis', powershell: 'PowerShell',
  pwsh: 'PowerShell 7', cmd: 'CMD', bun: 'Bun', deno: 'Deno', go: 'Go', cargo: 'Cargo', rustc: 'Rust', conhost: 'Console Host',
  msmpeng: 'Defender', nissrv: 'Defender Net', mpdefendercoreservice: 'Defender Core', securityhealthservice: 'Security Health',
  securityhealthsystray: 'Security Tray', smartscreen: 'SmartScreen', lsass: 'LSASS (Auth)', 'secure system': 'Secure System',
  avp: 'Kaspersky', mbamservice: 'Malwarebytes', avastsvc: 'Avast', ekrn: 'ESET',
  svchost: 'Svchost', dwm: 'Window Manager', system: 'Kernel', 'memory compression': 'Mem Compress', csrss: 'CSRSS',
  services: 'Services', wininit: 'WinInit', winlogon: 'WinLogon', spoolsv: 'Print Spooler', searchindexer: 'Search Indexer',
  audiodg: 'Audio Engine', wmiprvse: 'WMI', registry: 'Registry', fontdrvhost: 'Font Driver', runtimebroker: 'Runtime Broker',
  ctfmon: 'CTF Input', sihost: 'Shell Host', taskhostw: 'Task Host', dllhost: 'COM Host', smss: 'Session Mgr',
};
const DEV = new Set(['python', 'pythonw', 'node', 'java', 'javaw', 'dotnet', 'git', 'docker', 'com.docker.backend', 'vmmem', 'vmmemwsl',
  'wsl', 'wslhost', 'ollama', 'postgres', 'mysqld', 'redis-server', 'powershell', 'pwsh', 'cmd', 'bun', 'deno', 'go', 'cargo', 'rustc',
  'conda', 'npm', 'php', 'ruby', 'gradle', 'msbuild', 'clang', 'gcc', 'uv', 'bash', 'conhost', 'openconsole']);
const SECURITY = new Set(['msmpeng', 'nissrv', 'mpdefendercoreservice', 'securityhealthservice', 'securityhealthsystray', 'smartscreen',
  'lsass', 'avp', 'mbamservice', 'mbam', 'avastsvc', 'avastui', 'ekrn', 'egui', 'bdservicehost', 'mpcmdrun', 'sgrmbroker', 'lsaiso',
  'secure system', 'securityhealthhost', 'wscsvc']);
const SYSTEM = new Set(['svchost', 'dwm', 'system', 'memory compression', 'csrss', 'services', 'wininit', 'winlogon', 'spoolsv',
  'searchindexer', 'audiodg', 'wmiprvse', 'registry', 'fontdrvhost', 'runtimebroker', 'ctfmon', 'sihost', 'taskhostw', 'dllhost', 'smss',
  'searchhost', 'startmenuexperiencehost', 'shellexperiencehost', 'textinputhost', 'applicationframehost', 'lockapp', 'widgets',
  'searchprotocolhost', 'searchfilterhost', 'dashost', 'unsecapp', 'wudfhost', 'msdtc', 'trustedinstaller', 'tiworker', 'usocoreworker',
  'backgroundtaskhost', 'userinit']);
// parents that launch everything: never count as a "manager"
const SHELLS = new Set(['explorer', 'svchost', 'services', 'wininit', 'winlogon', 'system', 'smss', 'csrss', 'sihost', 'userinit',
  'runtimebroker', 'taskhostw', 'dllhost', 'applicationframehost', 'startmenuexperiencehost', 'searchhost', 'idle']);
const keyOf = n => String(n || '').toLowerCase().replace(/\.exe$/, '');

let prevCpu = new Map(), prevT = 0, prevNet = null;
const DEVHUNG = new Set();   // test hook: /api/devhung?pid=
let snapshot = { cores: CORES, procs: [], totals: {}, t: Date.now() };
let gpuInfo = null;

function categorize(key, hasWindow) {
  if (DEV.has(key)) return 'dev';
  if (SECURITY.has(key)) return 'security';
  if (SYSTEM.has(key)) return 'system';
  if (hasWindow || KNOWN[key]) return 'app';
  return 'background';
}

// One long-lived PowerShell does the sampling (spawning a new one every poll costs ~0.5 s of CPU each time).
// Node asks for a sample by writing a line; the script answers with JSON + a marker. Slower cadence when nobody is watching.
let ps = null, psBuf = '', polls = 0, lastSeen = Date.now();
function startPS() {
  const loop = `$ErrorActionPreference='SilentlyContinue'; while (($l = [Console]::In.ReadLine()) -ne $null) { & '${path.join(__dirname, 'poll.ps1').replace(/'/g, "''")}'; [Console]::Out.WriteLine('@@END@@'); [Console]::Out.Flush() }`;
  ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', loop], { windowsHide: true });
  ps.stdout.setEncoding('utf8');
  ps.stdout.on('data', ch => {
    psBuf += ch; let k;
    while ((k = psBuf.indexOf('@@END@@')) >= 0) {
      const out = psBuf.slice(0, k).trim(); psBuf = psBuf.slice(k + 7);
      try { if (out) update(JSON.parse(out.slice(out.indexOf('{')))); } catch (e) { console.error('parse', e.message); }
      const active = Date.now() - lastSeen < 15000;
      setTimeout(poll, active ? POLL_MS : 10000);
    }
  });
  ps.on('exit', () => { ps = null; setTimeout(poll, 2000); });
}
function poll() {
  if (!ps) startPS();
  polls++; ps.stdin.write('go\n');
  if (polls % 3 === 1) execFile('nvidia-smi', ['--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw', '--format=csv,noheader,nounits'],
    { windowsHide: true }, (err, out) => {
      if (err) return;
      const [name, util, temp, mu, mt, pw] = out.split('\n')[0].split(',').map(s => s.trim());
      gpuInfo = { name, util: +util, temp: +temp, memUsed: +mu, memTotal: +mt, watts: +pw };
    });
}

function update(d) {
  const now = Date.now(), dt = prevT ? (now - prevT) / 1000 : 0;
  const list = Array.isArray(d.p) ? d.p : [d.p];
  const byPid = new Map(list.map(p => [p.ProcessId, p]));
  const windows = new Map((Array.isArray(d.w) ? d.w : d.w ? [d.w] : []).map(w => [w.Id, w.MainWindowTitle]));
  const hungPid = new Set((Array.isArray(d.w) ? d.w : d.w ? [d.w] : []).filter(w => w.Responding === false).map(w => w.Id));
  for (const pid of DEVHUNG) hungPid.add(pid);
  // per-pid GPU %
  const gpuPid = new Map();
  for (const e of (d.g || [])) { const m = /pid_(\d+)_/.exec(e.Name); if (m) gpuPid.set(+m[1], (gpuPid.get(+m[1]) || 0) + e.UtilizationPercentage); }
  // which names own a window
  const windowedKeys = new Set();
  for (const [pid] of windows) { const p = byPid.get(pid); if (p) windowedKeys.add(keyOf(p.Name)); }
  const isApp = k => !SHELLS.has(k) && (windowedKeys.has(k) || (KNOWN[k] && categorize(k, false) === 'app'));
  // find the topmost same-name ancestor, then the "boss" app above it
  const memo = new Map();
  function groupOf(p, depth = 0) {
    if (memo.has(p.ProcessId)) return memo.get(p.ProcessId);
    const k = keyOf(p.Name);
    let top = p, guard = 0;
    while (guard++ < 64) { const par = byPid.get(top.ParentProcessId); if (!par || par === top || keyOf(par.Name) !== k) break; top = par; }
    let res = { id: k, key: k, boss: null };
    const par = byPid.get(top.ParentProcessId);
    if (par && par !== top && depth < 12) {
      const pk = keyOf(par.Name);
      if (!SHELLS.has(pk) && pk !== k) {
        const pg = groupOf(par, depth + 1);
        const bossKey = pg.boss || pg.key;
        if (isApp(bossKey) && bossKey !== k) res = { id: `${bossKey}/${k}`, key: k, boss: bossKey };
      }
    }
    memo.set(p.ProcessId, res); return res;
  }
  // Every process of a real app ("company") is one employee; everything else is grouped by name (small jobs).
  const companyOf = gi => gi.boss || (isApp(gi.key) ? gi.key : null);
  const groups = new Map(), cos = new Map();
  for (const p of list) {
    const k = keyOf(p.Name); if (!k || k === 'idle' || k === 'system idle process') continue;
    const gi = groupOf(p), co = companyOf(gi);
    const id = co ? `${co}:${p.ProcessId}` : gi.id;
    let g = groups.get(id);
    if (!g) groups.set(id, g = { id, key: k, co, boss: gi.boss, dcpu: 0, gpu: 0, mem: 0, count: 0, title: '', age: 0, hung: false, pid: co ? p.ProcessId : 0, role: co ? procRole(p.Cmd) : '' });
    g.age = Math.max(g.age, +p.Start || 0); if (+d.fg && p.ProcessId === +d.fg) g.fg = true; if (hungPid.has(p.ProcessId)) g.hung = true;
    const cpu = ((+p.KernelModeTime || 0) + (+p.UserModeTime || 0)) / 1e7;
    const last = prevCpu.get(p.ProcessId);
    if (dt && last != null && cpu >= last) g.dcpu += cpu - last;
    g.mem += +p.WorkingSetSize || 0; g.count++; g.gpu += gpuPid.get(p.ProcessId) || 0;
    const t = windows.get(p.ProcessId); if (t && !g.title) g.title = t;
    if (p.ExecutablePath && !exePath.has(k)) exePath.set(k, p.ExecutablePath);
  }
  prevCpu = new Map(list.map(p => [p.ProcessId, ((+p.KernelModeTime || 0) + (+p.UserModeTime || 0)) / 1e7]));
  prevT = now;
  const procs = []; let total = 0;
  for (const g of groups.values()) {
    const load = dt ? Math.max(0, Math.min(100, g.dcpu / dt / CORES * 100)) : 0; total += load;
    let cat = g.co ? categorize(g.co, true) : categorize(g.key, windowedKeys.has(g.key));
    const e = { id: g.id, key: g.key, co: g.co, name: g.co ? procName(KNOWN[g.key] || g.key, g.role, g.pid, g.title) : KNOWN[g.key] || g.key, base: KNOWN[g.key] || g.key, role: g.role, pid: g.pid, cat,
      load: +load.toFixed(2), gpu: +Math.min(100, g.gpu).toFixed(1), memMB: Math.round(g.mem / 1048576), procs: g.count, title: g.title.slice(0, 70), icon: exePath.has(g.key), age: g.age, hung: g.hung, fg: !!g.fg };
    procs.push(e);
    if (g.co) {
      let c = cos.get(g.co); if (!c) cos.set(g.co, c = { key: g.co, name: KNOWN[g.co] || g.co, icon: exePath.has(g.co), load: 0, gpu: 0, memMB: 0, n: 0, title: '' });
      c.age = Math.max(c.age || 0, e.age); c.hung = c.hung || e.hung; c.fg = c.fg || e.fg; c.load += e.load; c.gpu += e.gpu; c.memMB += e.memMB; c.n++; if (e.title && !c.title) c.title = e.title;
    }
  }
  procs.sort((a, b) => (b.memMB + b.load * 50 + b.gpu * 20) - (a.memMB + a.load * 50 + a.gpu * 20));
  const companies = [...cos.values()].map(c => ({ ...c, load: +c.load.toFixed(2), gpu: +Math.min(100, c.gpu).toFixed(1) })).sort((a, b) => b.memMB - a.memMB);
  // network
  const nets = Array.isArray(d.n) ? d.n : d.n ? [d.n] : [];
  const rx = nets.reduce((a, n) => a + (+n.ReceivedBytes || 0), 0), tx = nets.reduce((a, n) => a + (+n.SentBytes || 0), 0);
  let net = { rx: 0, tx: 0 };
  if (prevNet && dt) net = { rx: Math.max(0, (rx - prevNet.rx) / dt), tx: Math.max(0, (tx - prevNet.tx) / dt) };
  prevNet = { rx, tx };
  const disk = d.d ? { read: +d.d.DiskReadBytesPersec || 0, write: +d.d.DiskWriteBytesPersec || 0, busy: Math.min(100, +d.d.PercentDiskTime || 0) } : { read: 0, write: 0, busy: 0 };
  const bat = d.b && d.b.EstimatedChargeRemaining != null ? { pct: +d.b.EstimatedChargeRemaining, ac: +d.b.BatteryStatus === 2 || +d.b.BatteryStatus >= 6 } : null;
  const drives = (Array.isArray(d.ld) ? d.ld : d.ld ? [d.ld] : []).map(x => ({ id: x.DeviceID, size: +x.Size || 0, free: +x.FreeSpace || 0 })).filter(x => x.size);
  const online = d.up == null ? true : +d.up > 0;
  const gpuTotal = gpuInfo || { util: Math.min(100, [...gpuPid.values()].reduce((a, b) => a + b, 0)), temp: 0 };
  snapshot = { cores: CORES, procs: procs.slice(0, 400), companies, t: now, uptime: os.uptime(),
    totals: { cpu: +Math.min(100, total).toFixed(1), memUsed: os.totalmem() - os.freemem(), memTotal: os.totalmem(), gpu: gpuTotal, net, disk, bat, drives, online, idle: +d.idle || 0, cpuTemp: +d.tz || 0 } };
}

// ---------- real app icons: extracted from the .exe once, cached on disk ----------
const exePath = new Map();
const ICON_DIR = path.join(__dirname, '.icons'); fs.mkdirSync(ICON_DIR, { recursive: true });
const iconJobs = new Map();
function getIcon(key) {
  const safe = key.replace(/[^a-z0-9._-]/gi, '_'), out = path.join(ICON_DIR, safe + '.png');
  if (fs.existsSync(out)) return Promise.resolve(out);
  const exe = exePath.get(key); if (!exe) return Promise.resolve(null);
  if (iconJobs.has(key)) return iconJobs.get(key);
  const ps = `Add-Type -AssemblyName System.Drawing; $i=[System.Drawing.Icon]::ExtractAssociatedIcon($env:ICON_EXE); if($i){$i.ToBitmap().Save($env:ICON_OUT,[System.Drawing.Imaging.ImageFormat]::Png)}`;
  const job = new Promise(res => execFile('powershell.exe', ['-NoProfile', '-Command', ps], { env: { ...process.env, ICON_EXE: exe, ICON_OUT: out }, timeout: 15000 },
    () => { iconJobs.delete(key); res(fs.existsSync(out) ? out : null); }));
  iconJobs.set(key, job); return job;
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const PUB = path.join(__dirname, 'public');
http.createServer((req, res) => {
  if (req.url.startsWith('/api/procs')) {
    lastSeen = Date.now();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(snapshot));
  }
  if (req.url.startsWith('/api/save')) {   // game progress kept on disk (survives reboots / browser data wipes)
    const SAVE = path.join(__dirname, 'save.json');
    if (req.method === 'POST') { let b = ''; req.on('data', c => { b += c; if (b.length > 5e6) req.destroy(); }); req.on('end', () => { try { JSON.parse(b); fs.writeFileSync(SAVE, b); res.writeHead(204); } catch { res.writeHead(400); } res.end(); }); return; }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(fs.existsSync(SAVE) ? fs.readFileSync(SAVE) : 'null');
  }
  if (req.url.startsWith('/api/icon/')) {
    const key = decodeURIComponent(req.url.slice(10).split('?')[0]).toLowerCase();
    return getIcon(key).then(f => {
      if (!f) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400' }); fs.createReadStream(f).pipe(res);
    });
  }
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(PUB, u === '/' ? 'index.html' : path.normalize(u));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Chill Corp running: http://localhost:${PORT}`));

poll();

// what one process of a multi-process app does, read from its command line (Chromium/Electron put --type=… there)
function procRole(cmd) {
  if (!cmd) return '';
  const t = /--type=([\w-]+)/.exec(cmd)?.[1];
  if (!t) return /--service|-service\b|svc/i.test(cmd) ? 'Service' : 'Main';
  if (t === 'renderer') return /--extension-process/.test(cmd) ? 'Extension' : 'Renderer';
  if (t === 'gpu-process') return 'GPU';
  if (t === 'crashpad-handler') return 'Crashpad';
  if (t === 'utility') { const u = /--utility-sub-type=([\w.]+)/.exec(cmd)?.[1] || ''; return /Network/i.test(u) ? 'Network' : /Storage/i.test(u) ? 'Storage' : /Audio/i.test(u) ? 'Audio' : /video_capture/i.test(u) ? 'Camera' : 'Utility'; }
  return t.replace(/(^|-)(\w)/g, (_, a, b) => (a ? ' ' : '') + b.toUpperCase());
}
// a unique, readable employee name: "Claude · Renderer #4812"
function procName(base, role, pid, title) {
  let tag = role && role !== 'Main' ? role : (title ? title.slice(0, 22) : role); if (tag === base) tag = role === 'Main' ? 'Main' : '';
  return `${base}${tag ? ' · ' + tag : ''}${pid ? ' #' + pid : ''}`;
}
