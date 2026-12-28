# Arkitektur – EchoLive 0.2.0

Sist oppdatert: 2026-12-17

## Lag

```
src/main/            Electron-hovedprosess: vindu, IPC, SQLite, import/analyse-arbeidere, filsystem, tillatelser
  permission-policy.ts   ren tillatelsesbeslutning (enhetstestet)
  permissions.ts         installerer handlere, logger lokalt til Logs/permissions-*.jsonl
  audio-devices.ts       kun-lesing-skanning av Windows-lydendepunkter, ASIO og drivere (PowerShell/registeret)
  hardware.ts            PnP-oppslag for XDJ-RX (kun lesing)
src/preload/         contextBridge – eksponerer bare navngitte API-metoder (API_METHODS)
src/shared/          typer og API-kontrakt delt mellom prosessene
src/core/            ren TypeScript uten Electron/DOM – enhetstestet
  midi/                parse, ring, actions, mapping, learn, router
  hardware/            readiness, routing
  (eksisterende)       analyse, AutoSet, regler, utveksling
src/renderer/src/    React 19 + zustand + Tailwind 4
  audio/engine.ts      Web Audio: decker, mikser, limiter, cue-buss, testtoner
  midi/manager.ts      Web MIDI-tilkobling, monitor, enhetsendringer (singleton)
  midi/wire.ts         binder MidiRouter til motor, Perform-store og Cheat Deck
  midi/hwStore.ts      maskinvaretilstand og kontrollerprofil
  views/Settings.tsx + views/settings/*   ny innstillingsseksjon
```

## Dataflyt for MIDI

```
XDJ-RX ──USB──► Windows MIDI ──► Chromium Web MIDI ──► MidiManager
                                                        │  (ett onmidimessage per port, kun kontrollerporter,
                                                        │   sanntidsbytes forkastet, monitor-ringbuffer 2000,
                                                        │   UI-varsling maks hvert 100 ms)
                                                        ├─► Learn-sink (under MIDI Learn)
                                                        └─► MidiRouter (core) ──► RouterTarget (wire.ts)
                                                                                  ├─ AudioEngine (play/cue/EQ/…)
                                                                                  ├─ usePerform.takeOver()
                                                                                  └─ Cheat Deck-registeret
```

- Lydbehandlingen avhenger ikke av MIDI og ikke av modellkall. MIDI-handlinger kaller bare motorens offentlige metoder.
- Profilen lagres som JSON i `prefs`-tabellen, med nøkkelen `hardware-profile:pioneer-xdj-rx-original`, og valideres i hovedprosessen.

## Tillatelser

Se `HARDWARE_STATUS.md` §1. Kort fortalt:

- Kun EchoLives hovedvindu, i hovedrammen, med EchoLives egen `index.html` (eller dev-origin i utviklingsbygg), får `midiSysex` i forespørsel og `midi` i sjekk.
- `speaker-selection`, `fullscreen` og lyd-`media` er også tillatt.
- Alt annet nektes. Hver avgjørelse logges.

## Native MIDI-reserve – vurdering

| Alternativ | Vurdering |
|---|---|
| Web MIDI (valgt) | Virker etter tillatelsesrettingen, ingen native avhengighet, testet i dev og pakket bygg |
| `@julusian/midi` / `midi` (RtMidi, N-API) | Krever forhåndsbygd binær for Electron 45 og x64 Windows, og at `npmRebuild` slås på (er av i dag). Øker installasjonsrisikoen. |
| `jzz` | Bruker Web MIDI eller en egen native plugin – gir ingen fordel her |

**Beslutning:** Ikke implementert. Den felles tilstandsmodellen i `MidiManager` (`state`, `ports`, `error`, `diagnostics`) gjør det mulig å legge til en native backend bak samme grensesnitt senere, hvis Web MIDI viser seg upålitelig ved fysisk bruk. Grensesnittet rapporterer `backend: 'web-midi'`.

## Settings

Seksjoner:

- Overview (kontrollerkort, beredskap, tetthet, musikk, lagring)
- Live Readiness
- Controller (tilkobling, enheter, monitor)
- MIDI Mapping (Learn og tabell)
- Audio Routing
- Music Library
- Analysis
- Storage
- Backup
- Advanced Diagnostics

Tetthet (Compact 0.9 / Standard 1 / Comfortable 1.1 / Performance 1.2) settes som CSS-zoom på rotelementet og lagres i innstillingene.

## Oppstart

- `START-ECHOLIVE` starter `electron.exe` direkte. Den bygger bare når noe i `src/` er nyere enn `out/renderer/index.html`, som er den siste filen en bygging skriver.
- Lever alltid ferdig bygd `out/` sammen med endringer i `src/`, og skriv `out/renderer/index.html` til slutt. Da slipper neste start å bygge.
- Analyse, filsjekk og mappeovervåking venter til første skjermbilde er klart (`uiReady`). Sjangerlytting venter 20 sekunder til, fordi modellen er på 92 MB.
- Hver oppstart måles i `Logs/startup.jsonl` i datamappen, i millisekunder fra prosessen startet.
