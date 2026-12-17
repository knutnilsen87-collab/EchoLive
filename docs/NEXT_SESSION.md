# Neste økt – EchoLive

Grener: `feature/echolive-foundation-v0.1.0` og `feature/echolive-pioneer-v0.2.0` (begge pushet, ingen flettet til main).
Status: `docs/IMPLEMENTATION_STATUS.md` · tester: `docs/TEST_RESULTS.md` · problemer: `docs/KNOWN_ISSUES.md`.

## Siste sjekkpunkt (2026-12-17) – 0.2.0
- Web MIDI-feilen er løst. Chromium ber om `midiSysex` også for `sysex:false`. Snever policy og lokal logg er på plass.
- Controller, MIDI Learn, monitor, Audio Routing Center, Live Readiness og ny Settings er ferdige.
- Typecheck og lint er rene, 82/82 enhetstester består, e2e består i dev og i pakket 0.2.0.
- Installer: `dist-0.2.0\EchoLive-Setup-0.2.0.exe` bygget fra af44716 (inkl. analyse v1.2), ikke signert, ikke installert.
- 0.1.0-installeren er kopiert til `releases\0.1.0\`.
- `dist\win-unpacked` er fortsatt 0.1.0. En åpen 0.1.0-app kjører derfra. Mappen ble gjenopprettet byte-identisk etter at en pakking hadde slettet ulåste filer.

## Gjenstår (prioritert)
1. P1: Fysisk testsekvens med XDJ-RX (`HARDWARE_STATUS.md` §4). Lim inn monitorrapportene.
2. P1: Lær og verifiser første prioritet. Finn driftsmodusen for MIDI.
3. P1: Skaff Pioneers offisielle MIDI-liste manuelt (lenker i `ENVIRONMENT_REPORT.md`).
4. P1: Lytt til testtonen via «Linje (PIONEER XDJ-RX)».
5. P2: Installer 0.2.0 med installeren etter en sikkerhetskopi. Se `DEVELOPMENT_BACKLOG.md`.

Lag og push et sjekkpunkt etter hver fullført milepæl. Ingen force-push.
