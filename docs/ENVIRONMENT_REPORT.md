# Miljørapport

Registrert 2026-12-17. Alt er lest uten endringer på maskinen.

## Maskin og verktøy

| Punkt | Verdi |
|---|---|
| OS | Windows 11 Pro 10.0.26300, x64 |
| Node (system) | 24.15.0 |
| Electron / Chromium / Node i Electron | 45.8.1 / 156.0.8078.157 / 24.24.0 |
| electron-builder | 26.18.0 (NSIS, per bruker, x64, `npmRebuild: false`) |
| Git | 2.54.0.windows.1 |
| Datamappe | `F:\EchoLive_Data` (35 spor i biblioteket, ikke endret av utviklingen) |

## DJ-maskinvare

| Punkt | Verdi |
|---|---|
| Kontroller | Pioneer XDJ-RX (original), USB VID_08E4 PID_01A4, status OK |
| Driver | pioneer 1.300.0.0 |
| MIDI-porter | `PIONEER XDJ-RX MIDI` inn og ut |
| Andre MIDI-porter | Chord Engine, ECHO GROOVE LAB, EGL Notes, EGL Clock (virtuelle, inn og ut). EchoLive lytter ikke på disse som standard. |
| ASIO | XDJ-RX ASIO (32- og 64-bit), FiiO, Focusrite, BC Connector (registrert) |

## Aktive avspillingsendepunkter (Windows delt modus)

| Endepunkt | Format |
|---|---|
| Linje (PIONEER XDJ-RX) | 2 kanaler · 44 100 Hz · 16 bit |
| SPDIF Interface (Realtek USB2.0 Audio) | 2 kanaler · 48 000 Hz · 24 bit |
| Hodetelefoner (LinkBuds Fit) | 2 kanaler · 48 000 Hz · 16 bit |
| Høyttalere (Yeti X) | 8 kanaler · 48 000 Hz · 24 bit |
| MC35120QWQHD2 / DELL U3824DW (NVIDIA HDMI/DP) | 2 kanaler · 48 000 Hz · 16 bit |

Hele listen vises i appen under **Settings → Audio Routing → Windows Audio Devices**, og kan eksporteres fra Advanced Diagnostics.

## Kilder

- Pioneer DJ, XDJ-RX programvareside (støttede OS): https://www.pioneerdj.com/en/support/software-information/xdj-rx/
- Pioneer DJ-arkiv, XDJ-RX-driver 1.300: https://www.pioneerdj.com/en-gb/support/software/all-in-one-system/archive/xdj-rx/
- XDJ-RX List of MIDI Messages (blokkert ved nedlasting):
  - https://www.pioneerdj.com/-/media/pioneerdj/software-info/system/xdj-rx/xdj-rx_list_of_midi_message_e_ver221.pdf
  - https://www.pioneerdj.com/-/media/pioneerdj/software-info/system/xdj-rx/xdj-rx_list_of_midi_message_e_ver200.pdf
