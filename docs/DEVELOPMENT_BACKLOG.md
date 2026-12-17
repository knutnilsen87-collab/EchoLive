# Utviklingsbacklog

Sist oppdatert: 2026-12-17. P1 = neste økt, P2 = snart, P3 = senere.

## P1 – fysisk verifisering med XDJ-RX
- [ ] Kjør testsekvensen i `HARDWARE_STATUS.md` §4, og lim inn monitorrapportene.
- [ ] Finn driftsmodusen som får XDJ-RX til å sende MIDI. Noter hvilke kontroller som er maskinvare-only.
- [ ] Lær og verifiser første prioritet: Play/Cue A/B, Volum A/B, Crossfader, Browse, Load A/B.
- [ ] Bekreft hørbar lyd via «Linje (PIONEER XDJ-RX)», og hvilken mikserkanal den kommer på.
- [ ] Skaff «XDJ-RX List of MIDI Messages» manuelt, og legg inn DOCUMENTED-oppføringer med kilde.
- [ ] Installer 0.2.0 med installeren (per bruker) og bekreft oppstart mot `F:\EchoLive_Data`. Ta en sikkerhetskopi først.

## P2
- [ ] Andre og tredje prioritet: EQ, Trim, Filter, Tempo, Loop, Jog, Sync, Hot Cues.
- [ ] Native MIDI-reserve bare hvis Web MIDI svikter fysisk. Se `ARCHITECTURE.md`.
- [ ] Opprett hot cue fra MIDI, i dag bare hopp til eksisterende cue.
- [ ] Del opp hoved-JS-bunten.
- [x] Stemmingskompensasjon for toneart (analyse v1.2, 2026-12-17).
- [ ] Fasit for toneart på et utvalg egne spor (manuelt satt), slik at nøyaktigheten kan måles. En testet variant med spektraltopper og Temperley-profiler ble forkastet: den ga ikke bedre samsvar mellom halvdelene.
- [ ] Signering av installeren.

## P3
- [ ] LED-tilbakemelding, bare med offisiell dokumentasjon.
- [ ] Key lock (tidsstrekking uten tonehøydeendring).
- [ ] Groovehouse Vault-integrasjon (se `GROOVEHOUSE_VAULT.md`).
