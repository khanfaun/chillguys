// Desktop app (Tauri): turn the raw machine sample from Rust into the same snapshot server.js serves.
const KNOWN = {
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
  avp: 'Kaspersky', mbamservice: 'Malwarebytes', avastsvc: 'Avast', ekrn: 'ESET', appcorp: 'Chill Corp', chillcorp: 'Chill Corp',
  svchost: 'Svchost', dwm: 'Window Manager', system: 'Kernel', 'memory compression': 'Mem Compress', csrss: 'CSRSS',
  services: 'Services', wininit: 'WinInit', winlogon: 'WinLogon', spoolsv: 'Print Spooler', searchindexer: 'Search Indexer',
  audiodg: 'Audio Engine', wmiprvse: 'WMI', registry: 'Registry', fontdrvhost: 'Font Driver', runtimebroker: 'Runtime Broker',
  ctfmon: 'CTF Input', sihost: 'Shell Host', taskhostw: 'Task Host', dllhost: 'COM Host', smss: 'Session Mgr',
};
const set = s => new Set(s.split(' '));
const DEV = set('python pythonw node java javaw dotnet git docker com.docker.backend vmmem vmmemwsl wsl wslhost ollama postgres mysqld redis-server powershell pwsh cmd bun deno go cargo rustc conda npm php ruby gradle msbuild clang gcc uv bash conhost openconsole');
const SECURITY = set('msmpeng nissrv mpdefendercoreservice securityhealthservice securityhealthsystray smartscreen lsass avp mbamservice mbam avastsvc avastui ekrn egui bdservicehost mpcmdrun sgrmbroker lsaiso securityhealthhost wscsvc');
const SYSTEM = set('svchost dwm system csrss services wininit winlogon spoolsv searchindexer audiodg wmiprvse registry fontdrvhost runtimebroker ctfmon sihost taskhostw dllhost smss searchhost startmenuexperiencehost shellexperiencehost textinputhost applicationframehost lockapp widgets searchprotocolhost searchfilterhost dashost unsecapp wudfhost msdtc trustedinstaller tiworker usocoreworker backgroundtaskhost userinit');
SYSTEM.add('memory compression'); SECURITY.add('secure system');
const SHELLS = set('explorer svchost services wininit winlogon system smss csrss sihost userinit runtimebroker taskhostw dllhost applicationframehost startmenuexperiencehost searchhost idle');
const keyOf = n => String(n || '').toLowerCase().replace(/\.exe$/, '');
const categorize = (k, win) => DEV.has(k) ? 'dev' : SECURITY.has(k) ? 'security' : SYSTEM.has(k) ? 'system' : win || KNOWN[k] ? 'app' : 'background';

let prev = null;
// real app logos, pulled from each program's .exe once (in the background, one at a time) and kept for the session + in localStorage
const EXE = new Map(), ICONS = new Map(Object.entries(JSON.parse(localStorage.getItem('appcorpIcons') || '{}'))), tried = new Set(); let iconBusy = false;
export const iconURL = k => window.__TAURI__ ? iconSrc(k) : '/api/icon/' + encodeURIComponent(k);
export const iconSrc = k => ICONS.has(k) ? 'data:image/png;base64,' + ICONS.get(k) : null;
async function pumpIcons(keys) {
  if (iconBusy) return; iconBusy = true;
  try { for (const k of keys) { if (ICONS.has(k) || tried.has(k) || !EXE.has(k)) continue; tried.add(k);
      const b = await window.__TAURI__.core.invoke('icon', { exe: EXE.get(k) }).catch(() => null);
      if (b) { ICONS.set(k, b); dispatchEvent(new CustomEvent('appcorp-icon', { detail: k })); try { localStorage.setItem('appcorpIcons', JSON.stringify(Object.fromEntries(ICONS))); } catch {} } } }
  finally { iconBusy = false; }
}
export async function tauriSnapshot() {
  const d = await window.__TAURI__.core.invoke('sample'), now = Date.now();
  const byPid = new Map(d.procs.map(p => [p.pid, p])), wins = new Map(d.wins.map(w => [w.pid, w]));
  const windowedKeys = new Set(); for (const w of d.wins) { const p = byPid.get(w.pid); if (p) windowedKeys.add(keyOf(p.name)); }
  const isApp = k => !SHELLS.has(k) && (windowedKeys.has(k) || (KNOWN[k] && categorize(k, false) === 'app'));
  const memo = new Map();
  function groupOf(p, depth = 0) {
    if (memo.has(p.pid)) return memo.get(p.pid);
    const k = keyOf(p.name); let top = p, guard = 0;
    while (guard++ < 64) { const par = byPid.get(top.ppid); if (!par || par === top || keyOf(par.name) !== k) break; top = par; }
    let res = { id: k, key: k, boss: null };
    const par = byPid.get(top.ppid);
    if (par && par !== top && depth < 12) { const pk = keyOf(par.name);
      if (!SHELLS.has(pk) && pk !== k) { const pg = groupOf(par, depth + 1), bk = pg.boss || pg.key; if (isApp(bk) && bk !== k) res = { id: `${bk}/${k}`, key: k, boss: bk }; } }
    memo.set(p.pid, res); return res;
  }
  const groups = new Map(), cos = new Map(); let total = 0;
  for (const p of d.procs) {
    const k = keyOf(p.name); if (!k || k === 'idle' || k === 'system idle process') continue;
    if (p.exe && !EXE.has(k)) EXE.set(k, p.exe);
    const gi = groupOf(p), co = gi.boss || (isApp(gi.key) ? gi.key : null), id = co ? `${co}:${p.pid}` : gi.id;
    let g = groups.get(id); if (!g) groups.set(id, g = { id, key: k, co, cpu: 0, mem: 0, count: 0, title: '', age: 0, hung: false, fg: false, pid: co ? p.pid : 0, role: co ? procRole(p.cmd) : '' });
    g.age = Math.max(g.age, p.age || 0); g.cpu += p.cpu || 0; g.mem += p.mem || 0; g.count++;
    if (p.pid === d.fg) g.fg = true; const w = wins.get(p.pid); if (w) { if (!g.title) g.title = w.title; if (w.hung) g.hung = true; }
  }
  const procs = [];
  for (const g of groups.values()) {
    const load = Math.max(0, Math.min(100, g.cpu / d.cores)); total += load;
    const e = { id: g.id, key: g.key, co: g.co, name: g.co ? procName(KNOWN[g.key] || g.key, g.role, g.pid, g.title) : KNOWN[g.key] || g.key, base: KNOWN[g.key] || g.key, role: g.role, pid: g.pid, cat: g.co ? categorize(g.co, true) : categorize(g.key, windowedKeys.has(g.key)),
      load: +load.toFixed(2), gpu: 0, memMB: Math.round(g.mem / 1048576), procs: g.count, title: g.title.slice(0, 70), icon: ICONS.has(g.key), age: g.age, hung: g.hung, fg: g.fg };
    procs.push(e);
    if (g.co) { let c = cos.get(g.co); if (!c) cos.set(g.co, c = { key: g.co, name: KNOWN[g.co] || g.co, icon: ICONS.has(g.co), load: 0, gpu: 0, memMB: 0, n: 0, title: '', age: 0, hung: false, fg: false });
      c.age = Math.max(c.age, e.age); c.hung ||= e.hung; c.fg ||= e.fg; c.load += e.load; c.memMB += e.memMB; c.n++; if (e.title && !c.title) c.title = e.title; }
  }
  procs.sort((a, b) => (b.memMB + b.load * 50) - (a.memMB + a.load * 50));
  pumpIcons([...cos.keys(), ...procs.slice(0, 40).map(p => p.key)]);
  const companies = [...cos.values()].map(c => ({ ...c, load: +c.load.toFixed(2) })).sort((a, b) => b.memMB - a.memMB);
  const dt = prev ? (now - prev.t) / 1000 : 0;
  const net = prev && dt ? { rx: Math.max(0, (d.net.rx - prev.rx) / dt), tx: Math.max(0, (d.net.tx - prev.tx) / dt) } : { rx: 0, tx: 0 };
  prev = { t: now, rx: d.net.rx, tx: d.net.tx };
  return { cores: d.cores, procs: procs.slice(0, 400), companies, t: now, uptime: d.uptime, app: true,
    totals: { cpu: +Math.min(100, total).toFixed(1), memUsed: d.memUsed, memTotal: d.memTotal, gpu: d.gpu || { util: 0, temp: 0 }, net,
      disk: { read: d.disk.read / 2, write: d.disk.write / 2, busy: 0 }, bat: d.bat, drives: d.drives, online: d.online, idle: d.idle, cpuTemp: 0 } };
}

// what one process of a multi-process app does, read from its command line (Chromium/Electron put --type=… there)
export function procRole(cmd) {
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
export function procName(base, role, pid, title) {
  let tag = role && role !== 'Main' ? role : (title ? title.slice(0, 22) : role); if (tag === base) tag = role === 'Main' ? 'Main' : '';
  return `${base}${tag ? ' · ' + tag : ''}${pid ? ' #' + pid : ''}`;
}
