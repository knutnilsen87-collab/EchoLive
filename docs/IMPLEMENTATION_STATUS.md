# Implementeringsstatus – EchoLive 0.2.0

Sist oppdatert: 2026-12-17. Gren: `feature/echolive-pioneer-v0.2.0` (bygger på `feature/echolive-foundation-v0.1.0`).

Statusord: IMPLEMENTED (kode finnes og brukes), VERIFIED (dekket av automatisk test), PARTIAL, SIMULATED, BLOCKED, NOT STARTED.
Verifikasjonsnivå holdes atskilt: **Simulert** / **Programvaretestet** / **Fysisk verifisert på XDJ-RX**.

## Oversikt

| Område | Status | Verifikasjonsnivå | Merknad |
|---|---|---|---|
| Electron-skall, vinduskontroller, fullskjerm, lagret vindusstørrelse | VERIFIED | Programvaretestet (e2e) | Skjermbilder 1366×768, 1536×864, 1920×1080 og 2560×1440 |
| Feilgrense, toasts, onboarding | VERIFIED | Programvaretestet | |
| SQLite (node:sqlite) med migreringer | VERIFIED | Enhetstester | |
| Import: mappe/filer, dra-og-slipp, rekursiv skanning, overvåking, pause/fortsett/avbryt | VERIFIED | e2e + ekte REASONDONE (33/33) | Kildefiler uendret (størrelse og mtime sjekket) |
| Metadata, omslagsbilde, stabilitetssjekk, kun lesing | IMPLEMENTED | Programvaretestet | |
| Smarte samlinger (AND/OR), spillelister, mapper, masse-tagging, rating, favoritter | IMPLEMENTED | Enhetstester (regler) | |
| Duplikater og versjoner | IMPLEMENTED | Enhetstester | |
| Avspilling: transportlinje, kø, forhåndslytting | VERIFIED | e2e | |
| To decker, likeeffekt-crossfader, EQ, filter, limiter | VERIFIED | e2e (lydnivå målt > 0) | |
| Bølgeformer fra ekte lyd | IMPLEMENTED | e2e | |
| Analyse: BPM, toneart, RMS/topp, beatgrid, med kilde/metode/versjon/konfidens | VERIFIED | Enhetstester + ekte bibliotek | Analyse v1.2: BPM med finjustering, toneart med målt stemmingsavvik (alle 24 tonearter riktig i syntetisk test, også ved ±40 cent). Konfidens er ofte lav på ekte spor. |
| Manuelle verdier vinner, ukjent vises som UNKNOWN | VERIFIED | Enhetstester | |
| AutoSet: moduser, obligatorisk/låst/utelatt, 3 alternativer, forklaringer, varighet | VERIFIED | Enhetstester + e2e | |
| Prepare: tidslinje, overgangsredigering, hørbar forhåndslytting, versjoner | VERIFIED | e2e | |
| Perform: Manual/Guide/Assist, TAKE OVER, Artist Mode, Cheat Deck | VERIFIED | e2e | Ingenting starter automatisk; Assist må aktiveres eksplisitt |
| Spor-lister under Deck A og Deck B (uavhengig søk) | VERIFIED | e2e | Fra fjern-commit f514f51 |
| Samme settversjon fra Prepare til Perform, avvik lagres i liveøkt | IMPLEMENTED | Programvaretestet | |
| ALL 36-funksjoner | PARTIAL | | 6 IMPLEMENTED, 12 PARTIAL, resten vist som UNAVAILABLE med årsak |
| rekordbox XML, M3U8, EchoLive JSON (rundtur, æøå-stier, cues bevares) | VERIFIED | Enhetstester | Ikke testet mot en ekte rekordbox-installasjon |
| Sikkerhetskopi, validering, gjenoppretting, helsesjekk, relink | IMPLEMENTED | Delvis enhetstestet | Frakoblet disk merkes offline, slettes aldri |
| Virtualiserte lister | IMPLEMENTED | | |
| Web MIDI-tillatelse (rettet: Chromium ber om `midiSysex`) | VERIFIED | e2e dev + pakket, ekte XDJ-RX-port oppført | Snevert avgrenset, logges lokalt |
| CONNECT/RETRY/REFRESH/DISCONNECT/RECONNECT, tilstand, feildetaljer, enhetsendringer | VERIFIED | e2e + simulert | |
| MIDI-monitor (filtre, pause, tøm, kopier/eksporter, struping, ringbuffer) | IMPLEMENTED | Simulert | Ingen ekte meldinger mottatt ennå |
| MIDI Learn og profil «Pioneer XDJ-RX Original» (statuser, duplikater, lagring) | IMPLEMENTED | Simulert + lagring testet | **Ingen kartlegging fysisk lært/verifisert** |
| MIDI-ruter (soft takeover, manuell prioritet, aldri lasting på spillende deck, Cheat Deck-lag) | IMPLEMENTED | Simulert | |
| Native MIDI-reserve | NOT STARTED (vurdert) | | Ikke nødvendig; se ARCHITECTURE.md |
| Lyddiagnose (endepunkter, formater, ASIO, drivere) | VERIFIED | Programvaretestet på maskinen | Kun lesing |
| Audio Routing Center (master, cue-moduser, PFL, målere, testtoner −30 dBFS) | IMPLEMENTED | Programvaretestet (UI) + simulert (ruting) | Ikke lyttet på XDJ-RX |
| Settings-redesign (10 seksjoner, tetthet) | VERIFIED | e2e + skjermbilder 1366×768 | |
| Live Readiness Center | VERIFIED | Simulert + e2e | |
| Valg av lydutgang (setSinkId) | IMPLEMENTED | Programvaretestet | Brukerstyrt; systemoppsett endres ikke |
| Windows-pakke og installer 0.2.0 (NSIS per bruker, x64) | VERIFIED | Pakket app består hele e2e-flyten og starter på kopi av ekte database | `dist-0.2.0\EchoLive-Setup-0.2.0.exe`; ikke signert; installasjonen er ikke kjørt. 0.1.0 bevart i `releases\0.1.0\` |
| Startskript (START/VERIFY/BUILD) | VERIFIED | Parset i PS 5.1, start røyktestet | |
| Groovehouse Vault (kun lesing) | Inspisert, forslag skrevet | | Se GROOVEHOUSE_VAULT.md |
| Miljø-/arkitekturdokumenter | IMPLEMENTED | | ENVIRONMENT_REPORT, ARCHITECTURE, DEVELOPMENT_BACKLOG |

## Pioneer XDJ-RX

Detaljer: `HARDWARE_STATUS.md`, `MIDI_MAPPING.md` og `AUDIO_ROUTING.md`.

| Punkt | Simulert | Programvaretestet | Fysisk verifisert |
|---|---|---|---|
| USB-gjenkjenning og driver 1.300.0.0 | – | Ja | – |
| Web MIDI-tilgang og XDJ-RX-port | Ja | Ja (dev og pakket) | – |
| Mottak av MIDI fra kontroller | Ja | – | **Nei** |
| Kartlegginger (Learn/Verify) | Ja | – | **Nei – ingen** |
| Lyd via «Linje (PIONEER XDJ-RX)» (2 kanaler avspilling) | Ruting ja | Endepunkt funnet | **Nei** |
| ASIO | – | Driver registrert, ikke brukt | – |
| MIDI-utgang/LED | Ikke implementert med vilje | | |
| XDJ-RX2/RX3 | Ikke antatt kompatibel | | |

## Kjente begrensninger
- Toneartestimering har lav konfidens på mange spor. Stemming kompenseres (v1.2), men uten fasit på ekte spor er nøyaktigheten ikke målt. 25 av 33 spor i REASONDONE får samme toneart i første og andre halvdel.
- Tempo endrer tonehøyde (ingen key lock); fase justeres på øret.
- Vokal, fraser og drops analyseres ikke ennå.
- Hoved-JS-bunten er cirka 790 kB.
- Se `KNOWN_ISSUES.md` for fullstendig liste.
