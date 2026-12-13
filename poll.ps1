[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
$p = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, ExecutablePath, KernelModeTime, UserModeTime, WorkingSetSize, @{n='Cmd';e={ if ($_.CommandLine) { $_.CommandLine.Substring(0, [Math]::Min(400, $_.CommandLine.Length)).Replace('@@','@') } }}, @{n='Start';e={ if ($_.CreationDate) { [int](((Get-Date) - $_.CreationDate).TotalSeconds) } else { 0 } }}
$w = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object Id, MainWindowTitle, Responding
$g = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.UtilizationPercentage -gt 0 } | Select-Object Name, UtilizationPercentage)
$d = Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk -Filter "Name='_Total'" | Select-Object DiskReadBytesPersec, DiskWriteBytesPersec, PercentDiskTime
$n = @(Get-NetAdapterStatistics | Select-Object ReceivedBytes, SentBytes)
$b = Get-CimInstance Win32_Battery | Select-Object -First 1 EstimatedChargeRemaining, BatteryStatus
$ld = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID, Size, FreeSpace)
$up = @(Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' }).Count
try { Add-Type -ErrorAction Stop -Name U -Namespace W -MemberDefinition @'
[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint pid);
[StructLayout(LayoutKind.Sequential)] public struct LII { public uint cb; public uint t; }
[DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LII i);
'@ } catch {}
$fg = 0; $idle = 0
try { [uint32]$fp = 0; [void][W.U]::GetWindowThreadProcessId([W.U]::GetForegroundWindow(), [ref]$fp); $fg = $fp } catch {}
try { $li = New-Object W.U+LII; $li.cb = 8; [void][W.U]::GetLastInputInfo([ref]$li); $idle = [int](([Environment]::TickCount - $li.t) / 1000) } catch {}
$tz = 0; try { $tz = [int](@(Get-CimInstance -Namespace root/wmi MSAcpi_ThermalZoneTemperature -ErrorAction Stop)[0].CurrentTemperature / 10 - 273) } catch {}
@{ fg = $fg; idle = $idle; tz = $tz; p = $p; w = $w; g = $g; d = $d; n = $n; b = $b; ld = $ld; up = $up } | ConvertTo-Json -Compress -Depth 3
