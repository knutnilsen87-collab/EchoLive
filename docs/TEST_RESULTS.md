# Testresultater – EchoLive 0.2.0

Kjørt 2026-12-17 på utviklingsmaskinen (Windows 11 Pro 10.0.26300).

## Sammendrag

| Kontroll | Resultat | Nivå |
|---|---|---|
| `npm run typecheck` (node + web) | Bestått | Programvaretestet |
| `npm run lint` (0 advarsler tillatt) | Bestått | Programvaretestet |
| Enhetstester (vitest) | **82/82 bestått** (7 filer: 38 eksisterende + 42 nye i 0.2.0 + 2 for toneart v1.2) | Simulert |
| E2E-arbeidsflyt, dev-bygg (17 steg) | Bestått | Programvaretestet |
| E2E-arbeidsflyt, **pakket 0.2.0** (`dist-0.2.0\win-unpacked\EchoLive.exe`) | Bestått | Programvaretestet |
| Oppstart av pakket 0.2.0 på **kopi** av ekte database (35 spor) | Bestått: 35/35 spor funnet, standardinnstillinger lagt til, ingen feil i konsollen, MIDI tilkoblet | Programvaretestet |
| Installer `EchoLive-Setup-0.2.0.exe` bygget | Ja, 123,1 MB, SHA-256 `1C1B0820…29C6BE` (bygget fra af44716, analyse v1.2), **ikke signert** | – |
| Selve installasjonen kjørt | **Nei** | Ikke testet |
| Fysiske knapper/fadere på XDJ-RX | **Ikke testet** | – |
| Hørbar lyd via XDJ-RX | **Ikke testet** | – |

## Nye enhetstester (simulert)

- **MIDI-parsing:** note on/off (velocity 0 = off), CC, pitch bend, kanaler, sanntidsbytes, hex.
- **Ringbuffer:** grense, antall forkastede, rekkefølge.
- **Kartlegging:**
  - duplikatsperre, og at Cheat Deck ikke kan ta over en DJ-kontroll
  - ny læring av samme handling
  - lagring og rensing av profilen
  - at standardprofilen ikke har oppfunne DOCUMENTED-oppføringer
  - verdimoduser og 14-bit LSB
- **Soft takeover:** pickup, kryssing, ny arming.
- **Learn-klassifisering:** knapp, absolutt, 14-bit, relativ (begge kodinger), pitch, jog med berøringsnote.
- **Ruter med falskt mål:**
  - knapper reagerer kun på trykk, og soft takeover gjelder
  - crossfader avbryter automasjon uten nivåhopp, det samme gjør lav-EQ
  - aldri lasting på en spillende deck
  - en utilgjengelig Cheat Deck-handling avvises, mens TAKE OVER alltid virker
  - skiftlag og EQ-skalering
- **MidiManager mot falsk Web MIDI (`tests/renderer/midi-manager.test.ts`):**
  - ber bare om `sysex:false`, og lytter kun på kontrollerporten
  - sanntidsbytes forkastes
  - ingen dupliserte lyttere etter refresh/reconnect
  - port fjernet og koblet til igjen, disconnect
  - DOMException rapporteres og retry virker; learn-sink
- **Tillatelsespolicy:**
  - `midiSysex` innvilges bare i forespørsel; sjekk av `midiSysex` nektes
  - fremmede origins, underrammer, andre vinduer, andre filer og video nektes
- **Beredskap:** BLOCKED/WARNING/NOT TESTED og `liveReady`.
- **Lagring:** profil og innstillinger (density, cueMode) overlever at databasen lukkes og åpnes igjen.
- **Ruting:** `planCueRouting` med fallback.
- **Registeret:** `parseDeviceFormat` (kanaler, samplerate, bitdybde).

## E2E steg 15 (nytt innhold)

Steget kjører i den ekte appen og bruker det ekte Web MIDI-systemet på maskinen.

1. Settings Overview viser kontrollerkortet.
2. Controller-seksjonen: tilstanden når `CONNECTED` uten klikk. Det beviser at tillatelsesfeilen er løst i dette bygget. Portene logges: `PIONEER XDJ-RX MIDI` inn og ut, pluss fire virtuelle porter.
3. Refresh → Disconnect (IDLE) → Connect (CONNECTED).
4. MIDI Mapping-tabellen vises.
5. Audio Routing viser rutingsdiagrammet.
6. Readiness viser `MIDI permission = READY`.
7. Diagnostics: maskinvareskanning og tillatelseslogg. Loggen må inneholde en innvilget `midiSysex`-forespørsel.
8. Display density Comfortable gir zoom 1.1, Standard gir 1.
9. Backup opprettes.
10. Skjermbilder av alle Settings-seksjoner tas i 1366×768.

Konsollfeil eller sidefeil underveis gjør at testen feiler.

## Funn under testing

- **En åpen EchoLive 0.1.0 brukte `dist\win-unpacked`.** `npm run dist` slettet alle ulåste filer i mappen (locales, pak-filer og flere), før byggingen stoppet med EPERM. Mappen ble gjenopprettet fra den arkiverte 0.1.0-installeren. Alle 74 filer er nå SHA-256-identiske med installerens innhold. Den kjørende appen ble ikke stoppet.
  - Tiltak: `BUILD-ECHOLIVE.ps1` nekter nå å pakke til en mappe som en åpen EchoLive kjører fra, og har fått `-OutDir`. 0.2.0 ble bygget til `dist-0.2.0`.
- En første e2e-kjøring feilet med «renderer crashed» (exit 143) i samme tidsrom. Neste kjøring på samme bygg besto, både i dev og pakket. Årsaken er trolig samtidig pakking eller ressurspress, men det er ikke bevist. `render-process-gone` logges nå lokalt.
