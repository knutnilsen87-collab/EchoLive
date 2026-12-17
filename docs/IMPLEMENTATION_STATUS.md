# Implementeringsstatus – EchoLive 0.1.0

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
| Analyse: BPM, toneart, RMS/topp, beatgrid, med kilde/metode/versjon/konfidens | VERIFIED | Enhetstester + ekte bibliotek | BPM v1.1 med finjustering; toneartkonfidens ofte lav |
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
| Maskinvareside (PnP-oppslag, Web MIDI-monitor kun lesing) | IMPLEMENTED | Programvaretestet | Ingen MIDI sendes |
| Valg av lydutgang (setSinkId) | IMPLEMENTED | Programvaretestet | Brukerstyrt; systemoppsett endres ikke |
| Windows-pakke og installer (NSIS per bruker, x64) | VERIFIED | Pakket app består hele e2e-flyten | Installer ikke signert; installasjonen er ikke kjørt |
| Startskript (START/VERIFY/BUILD) | VERIFIED | Parset i PS 5.1, start røyktestet | |
| Groovehouse Vault (kun lesing) | NOT STARTED | | |
| Miljø-/arkitekturdokumenter | NOT STARTED | | Kommer i neste milepæl |

## Pioneer XDJ-RX

| Punkt | Status |
|---|---|
| USB-gjenkjenning (VID_08E4 PID_01A4, generisk Microsoft-driver) | Observert i Windows (PnP) – ikke testet i bruk |
| MIDI-inngang (lesing) | IMPLEMENTED som monitor; **ikke fysisk verifisert** |
| MIDI-utgang | Ikke implementert med vilje (ingen udokumenterte meldinger) |
| Lyd via XDJ-RX | Kun linjeinngang «Linje (PIONEER XDJ-RX)» synlig; Pioneer ASIO-driver ikke installert. **Ikke verifisert** |
| Beat sync, ASIO, latenstid | Ikke påstått, ikke verifisert |
| XDJ-RX2/RX3 | Ikke antatt kompatibel |

## Kjente begrensninger
- Toneartestimering har lav konfidens på mange spor.
- Tempo endrer tonehøyde (ingen key lock); fase justeres på øret.
- Vokal, fraser og drops analyseres ikke ennå.
- Hoved-JS-bunten er cirka 750 kB.
