import { execFile } from 'node:child_process';
import type { AudioDeviceReport, AudioEndpointInfo } from '@shared/types';

// Read-only Windows audio inventory. Reads the MMDevices registry (endpoint names, state and the shared-mode
// format), the ASIO driver registry and installed MEDIA-class drivers. It never changes a device, driver or
// system setting, and it does not open any device (so it cannot tell whether another app holds exclusive access).

const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
function Read-Endpoints($flow) {
  $base = "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\$flow"
  Get-ChildItem $base | ForEach-Object {
    $k = $_; $p = Get-ItemProperty -Path (Join-Path $k.PSPath 'Properties')
    $fmt = $p.'{f19f064d-082c-4e27-bc73-6882a1bb8e4c},0'
    [pscustomobject]@{ flow=$flow; id=$k.PSChildName; state=(Get-ItemProperty -Path $k.PSPath).DeviceState;
      name=$p.'{a45c254e-df1c-4efd-8020-67d146a850e0},2'; iface=$p.'{b3f8fa53-0004-438e-9003-51a46e139bfc},6';
      fmt= if ($fmt) { [Convert]::ToBase64String([byte[]]$fmt) } else { $null } }
  }
}
$eps = @(Read-Endpoints 'Render') + @(Read-Endpoints 'Capture')
$asio = @()
foreach ($r in 'HKLM:\\SOFTWARE\\ASIO','HKLM:\\SOFTWARE\\WOW6432Node\\ASIO') {
  Get-ChildItem $r | ForEach-Object { $asio += [pscustomobject]@{ name=$_.PSChildName; description=(Get-ItemProperty $_.PSPath).Description; bits= if ($r -match 'WOW') {32} else {64} } }
}
$drv = Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceClass -eq 'MEDIA' } | Select-Object DeviceName, DriverVersion, DriverProviderName
[pscustomobject]@{ endpoints=@($eps); asio=@($asio); drivers=@($drv) } | ConvertTo-Json -Depth 4 -Compress
`;

/** Parses the PKEY_AudioEngine_DeviceFormat blob (PROPVARIANT header + WAVEFORMATEX). */
export function parseDeviceFormat(b64: string | null): { channels: number; sampleRate: number; bits: number } | null {
  if (!b64) return null;
  const b = Buffer.from(b64, 'base64');
  for (const off of [8, 0]) {
    if (b.length < off + 16) continue;
    const tag = b.readUInt16LE(off);
    const channels = b.readUInt16LE(off + 2);
    const sampleRate = b.readUInt32LE(off + 4);
    const bits = b.readUInt16LE(off + 14);
    if ([1, 3, 0xfffe].includes(tag) && channels > 0 && channels <= 32 && sampleRate >= 8000 && sampleRate <= 768000) return { channels, sampleRate, bits };
  }
  return null;
}

const STATE: Record<number, AudioEndpointInfo['state']> = { 1: 'active', 2: 'disabled', 4: 'not-present', 8: 'unplugged' };

export function scanAudioDevices(): Promise<AudioDeviceReport> {
  const empty = (error: string): AudioDeviceReport => ({ scannedAt: new Date().toISOString(), endpoints: [], asioDrivers: [], drivers: [], pioneer: { playback: false, recording: false, asio: false, driver: null }, error });
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(empty('Audio device inventory is implemented for Windows only.'));
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT], { windowsHide: true, timeout: 30000, maxBuffer: 8 << 20 }, (err, stdout) => {
      if (err && !stdout) return resolve(empty(err.message));
      try {
        const arr = <T,>(x: T | T[] | undefined): T[] => (Array.isArray(x) ? x : x ? [x] : []);
        const j = JSON.parse(stdout.trim() || '{}') as {
          endpoints?: Array<{ flow: string; id: string; state: number; name: string | null; iface: string | null; fmt: string | null }>;
          asio?: Array<{ name: string; description: string | null; bits: number }>;
          drivers?: Array<{ DeviceName: string; DriverVersion: string; DriverProviderName: string }>;
        };
        const endpoints: AudioEndpointInfo[] = arr(j.endpoints)
          .filter((e) => e && (e.name || e.iface))
          .map((e) => {
            const f = parseDeviceFormat(e.fmt);
            const state = STATE[(e.state ?? 0) & 0x0f] ?? 'unknown';
            return {
              flow: e.flow === 'Capture' ? 'recording' : 'playback',
              name: e.name ?? '',
              interfaceName: e.iface ?? '',
              state: (e.state ?? 0) & 0x10000000 ? 'disabled' : state,
              channels: f?.channels ?? null,
              sampleRate: f?.sampleRate ?? null,
              bitDepth: f?.bits ?? null
            };
          });
        const asioDrivers = arr(j.asio).map((a) => ({ name: a.name, description: a.description ?? '', bits: a.bits }));
        const drivers = arr(j.drivers).map((d) => ({ name: d.DeviceName, version: d.DriverVersion, provider: d.DriverProviderName }));
        const isPioneer = (s: string) => /XDJ-RX(?!\d)|PIONEER/i.test(s);
        const pioneerDriver = drivers.find((d) => /XDJ-RX(?!\d)/i.test(d.name));
        resolve({
          scannedAt: new Date().toISOString(),
          endpoints,
          asioDrivers,
          drivers,
          pioneer: {
            playback: endpoints.some((e) => e.flow === 'playback' && e.state === 'active' && isPioneer(e.interfaceName)),
            recording: endpoints.some((e) => e.flow === 'recording' && e.state === 'active' && isPioneer(e.interfaceName)),
            asio: asioDrivers.some((a) => /XDJ-RX(?!\d)/i.test(a.name)),
            driver: pioneerDriver ? `${pioneerDriver.provider} ${pioneerDriver.version}` : null
          },
          error: null
        });
      } catch (e) {
        resolve(empty(`Could not parse audio device list: ${(e as Error).message}`));
      }
    });
  });
}
