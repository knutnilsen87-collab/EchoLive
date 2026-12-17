import { execFile } from 'node:child_process';
import type { HardwareSnapshot } from '@shared/types';

// Read-only device discovery through Windows PnP. Does not change any system or audio setting.
// Works with Windows PowerShell 5.1 (powershell.exe), which ships with Windows.

const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$devs = Get-PnpDevice -PresentOnly | Where-Object { $_.Class -in @('MEDIA','AudioEndpoint','SoftwareDevice','MidiEndpoint') -or $_.FriendlyName -match 'XDJ|Pioneer|MIDI|DDJ' } |
  Select-Object FriendlyName, Class, Status, InstanceId
$drv = Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceName -match 'XDJ|Pioneer|DDJ|AlphaTheta' } |
  Select-Object DeviceName, DriverVersion, DriverDate, Manufacturer
[pscustomobject]@{ devices = @($devs); drivers = @($drv) } | ConvertTo-Json -Depth 4 -Compress
`;

export function scanHardware(): Promise<HardwareSnapshot> {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ scannedAt: new Date().toISOString(), pnpDevices: [], drivers: [], xdjRxDetected: false, error: 'Device discovery is implemented for Windows only.' });
      return;
    }
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT], { windowsHide: true, timeout: 20000, maxBuffer: 4 << 20 }, (err, stdout) => {
      if (err && !stdout) {
        resolve({ scannedAt: new Date().toISOString(), pnpDevices: [], drivers: [], xdjRxDetected: false, error: err.message });
        return;
      }
      try {
        const j = JSON.parse(stdout.trim() || '{}') as {
          devices?: Array<{ FriendlyName: string; Class: string; Status: string; InstanceId: string }> | { FriendlyName: string };
          drivers?: Array<{ DeviceName: string; DriverVersion: string; DriverDate: string; Manufacturer: string }>;
        };
        const devices = (Array.isArray(j.devices) ? j.devices : j.devices ? [j.devices] : []) as Array<{ FriendlyName: string; Class: string; Status: string; InstanceId: string }>;
        const drivers = Array.isArray(j.drivers) ? j.drivers : j.drivers ? [j.drivers] : [];
        const pnpDevices = devices.filter((d) => d && d.FriendlyName).map((d) => ({ name: d.FriendlyName, className: d.Class, status: d.Status, instanceId: d.InstanceId }));
        resolve({
          scannedAt: new Date().toISOString(),
          pnpDevices,
          drivers: drivers.map((d) => ({ name: d.DeviceName, version: d.DriverVersion, date: String(d.DriverDate ?? ''), manufacturer: d.Manufacturer })),
          // Original XDJ-RX: Pioneer USB vendor 08E4, product 01A4 (as enumerated on this machine).
          xdjRxDetected: pnpDevices.some((d) => /XDJ-RX(?!\d)/i.test(d.name) && d.status === 'OK'),
          error: null
        });
      } catch (e) {
        resolve({ scannedAt: new Date().toISOString(), pnpDevices: [], drivers: [], xdjRxDetected: false, error: `Could not parse device list: ${(e as Error).message}` });
      }
    });
  });
}
