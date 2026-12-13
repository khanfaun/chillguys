// Chill Corp desktop shell. The only native thing it does is READ a snapshot of the machine:
// running processes (name, parent, CPU, RAM), visible window titles, foreground app, idle time,
// battery, disks, network totals. Nothing is written, nothing is sent anywhere.
use serde_json::{json, Value};
use std::sync::Mutex;
use sysinfo::{Disks, Networks, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

struct Sampler {
    sys: System,
    nets: Networks,
    n: u64,
    gpu: Value,
}

#[cfg(windows)]
mod win {
    use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows_sys::Win32::UI::WindowsAndMessaging::*;

    unsafe extern "system" fn cb(h: HWND, l: LPARAM) -> BOOL {
        let out = &mut *(l as *mut Vec<(u32, String, bool)>);
        if IsWindowVisible(h) == 0 { return 1; }
        let len = GetWindowTextLengthW(h);
        if len <= 0 { return 1; }
        let mut buf = vec![0u16; len as usize + 1];
        let n = GetWindowTextW(h, buf.as_mut_ptr(), buf.len() as i32);
        let mut pid = 0u32;
        GetWindowThreadProcessId(h, &mut pid);
        if pid != 0 && !out.iter().any(|w| w.0 == pid) {
            out.push((pid, String::from_utf16_lossy(&buf[..n as usize]), IsHungAppWindow(h) != 0));
        }
        1
    }
    /// (pid, title, not responding) of visible top-level windows
    pub fn windows() -> Vec<(u32, String, bool)> {
        let mut v: Vec<(u32, String, bool)> = Vec::new();
        unsafe { EnumWindows(Some(cb), &mut v as *mut _ as LPARAM) };
        v
    }
    pub fn foreground() -> u32 {
        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(GetForegroundWindow(), &mut pid) };
        pid
    }
    pub fn idle_secs() -> u32 {
        let mut li = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        unsafe { if GetLastInputInfo(&mut li) == 0 { return 0; } GetTickCount().wrapping_sub(li.dwTime) / 1000 }
    }
    /// (percent, on AC) when the machine has a battery
    pub fn battery() -> Option<(u8, bool)> {
        let mut s: SYSTEM_POWER_STATUS = unsafe { std::mem::zeroed() };
        if unsafe { GetSystemPowerStatus(&mut s) } == 0 || s.BatteryFlag & 128 != 0 || s.BatteryLifePercent > 100 { return None; }
        Some((s.BatteryLifePercent, s.ACLineStatus == 1))
    }
}

/// NVIDIA cards only: one short, windowless call to the driver's own tool.
fn nvidia() -> Value {
    let mut c = std::process::Command::new("nvidia-smi");
    c.args(["--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw", "--format=csv,noheader,nounits"]);
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    match c.output() {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout);
            let f: Vec<&str> = s.lines().next().unwrap_or("").split(',').map(|x| x.trim()).collect();
            if f.len() < 6 { return Value::Null; }
            let n = |i: usize| f[i].parse::<f64>().unwrap_or(0.0);
            json!({ "name": f[0], "util": n(1), "temp": n(2), "memUsed": n(3), "memTotal": n(4), "watts": n(5) })
        }
        _ => Value::Null,
    }
}

/// Real app logo: the icon embedded in the program's .exe, as a base64 PNG (Windows' own System.Drawing, no window shown).
#[tauri::command]
async fn icon(exe: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let ps = "Add-Type -AssemblyName System.Drawing; $i=[System.Drawing.Icon]::ExtractAssociatedIcon($env:ICON_EXE); if($i){$m=New-Object System.IO.MemoryStream; $i.ToBitmap().Save($m,[System.Drawing.Imaging.ImageFormat]::Png); [Convert]::ToBase64String($m.ToArray())}";
        let mut c = std::process::Command::new("powershell.exe");
        c.args(["-NoProfile", "-NonInteractive", "-Command", ps]).env("ICON_EXE", &exe);
        #[cfg(windows)]
        { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
        let o = c.output().ok()?;
        let b = String::from_utf8_lossy(&o.stdout).trim().to_string();
        if b.len() > 40 { Some(b) } else { None }
    }).await.ok().flatten()
}

#[tauri::command]
fn sample(st: tauri::State<Mutex<Sampler>>) -> Value {
    let mut s = st.lock().unwrap();
    s.n += 1;
    s.sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().with_cpu().with_memory().with_disk_usage()
        .with_exe(UpdateKind::OnlyIfNotSet).with_cmd(UpdateKind::OnlyIfNotSet));
    s.sys.refresh_memory();
    s.nets.refresh(true);
    if s.n % 3 == 1 { s.gpu = nvidia(); }
    let (mut rd, mut wr) = (0u64, 0u64);
    let procs: Vec<Value> = s.sys.processes().values().map(|p| {
        let du = p.disk_usage(); rd += du.read_bytes; wr += du.written_bytes;
        let cmd: String = p.cmd().iter().map(|a| a.to_string_lossy()).collect::<Vec<_>>().join(" ").chars().take(400).collect();
        json!({
            "pid": p.pid().as_u32(), "ppid": p.parent().map(|x| x.as_u32()).unwrap_or(0),
            "name": p.name().to_string_lossy(), "cpu": p.cpu_usage(), "mem": p.memory(),
            "age": p.run_time(), "exe": p.exe().map(|e| e.to_string_lossy().to_string()),
            "cmd": cmd,
        })
    }).collect();
    let (rx, tx) = s.nets.iter().fold((0u64, 0u64), |a, (_, n)| (a.0 + n.received(), a.1 + n.transmitted()));
    let drives: Vec<Value> = Disks::new_with_refreshed_list().iter()
        .map(|d| json!({ "id": d.mount_point().to_string_lossy().trim_end_matches('\\'), "size": d.total_space(), "free": d.available_space() })).collect();
    #[cfg(windows)]
    let (wins, fg, idle, bat) = (win::windows(), win::foreground(), win::idle_secs(), win::battery());
    #[cfg(not(windows))]
    let (wins, fg, idle, bat): (Vec<(u32, String, bool)>, u32, u32, Option<(u8, bool)>) = (vec![], 0, 0, None);
    json!({
        "cores": s.sys.cpus().len().max(1), "uptime": System::uptime(),
        "memUsed": s.sys.used_memory(), "memTotal": s.sys.total_memory(),
        "procs": procs,
        "wins": wins.iter().map(|w| json!({ "pid": w.0, "title": w.1, "hung": w.2 })).collect::<Vec<_>>(),
        "fg": fg, "idle": idle, "gpu": s.gpu,
        "bat": bat.map(|b| json!({ "pct": b.0, "ac": b.1 })),
        "net": { "rx": rx, "tx": tx }, "disk": { "read": rd, "write": wr },
        "drives": drives, "online": s.nets.iter().any(|(_, n)| n.total_received() > 0),
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    tauri::Builder::default()
        .manage(Mutex::new(Sampler { sys, nets: Networks::new_with_refreshed_list(), n: 0, gpu: Value::Null }))
        .invoke_handler(tauri::generate_handler![sample, icon])
        .run(tauri::generate_context!())
        .expect("error while running Chill Corp");
}
