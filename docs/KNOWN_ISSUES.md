# Kjente problemer og begrensninger – EchoLive 0.2.0

Sist oppdatert: 2026-12-17

## Maskinvare og MIDI

1. **Ingen fysisk verifisering ennå.** Ingen kartlegging er LEARNED eller VERIFIED. Se testsekvensen i `HARDWARE_STATUS.md`.
2. **Pioneers offisielle MIDI-liste mangler.** Nedlasting ble blokkert. Ingen DOCUMENTED-kartlegginger.
3. **Ukjent driftsmodus.** Det er ikke kjent hvilken modus XDJ-RX må stå i for å sende MIDI, eller om mikserkontrollene sender MIDI i det hele tatt.
4. **Ingen LED-tilbakemelding og ingen MIDI-utgang.** Dette er bevisst.
5. **SysEx kan ikke sperres i hovedprosessen.** Chromium sender alle Web MIDI-forespørsler som `midiSysex`. SysEx-sperren ligger derfor i rendererens kode (`sysex:false`, ingen sending). Se `HARDWARE_STATUS.md`.
6. **Native MIDI-reserve er ikke implementert.** Web MIDI virker etter rettingen. Se vurderingen i `ARCHITECTURE.md`.
7. **Cheat Deck-tilordninger virker bare mens Perform er åpen.**
8. **Hot cue-knapper hopper bare til eksisterende cues.** De lager ikke nye.

## Lyd

1. **Ingen ASIO, og bufferstørrelsen kan ikke justeres** (Chromium/Web Audio i delt modus).
2. **Hodetelefon-cue fra EchoLive krever en egen enhet, eller ≥ 4 kanaler.** XDJ-RX melder 2 kanaler i Windows, så standard er «cue på maskinvaremikseren».
3. **Hørbar lyd via «Linje (PIONEER XDJ-RX)» er ikke bekreftet ved lytting.**
4. **Testtone-bekreftelser lagres ikke mellom økter.** Etter omstart viser Readiness «NOT TESTED» igjen. Dette er med vilje før hver spillejobb.
5. **Tempo endrer tonehøyde.** Det finnes ingen key lock.

## Bygg og pakking

1. **Installeren er ikke signert.** SmartScreen kan advare.
2. **Pakking mens appen kjører:** Ikke pakk til samme mappe som en åpen EchoLive bruker. Byggeskriptet stopper nå dette.
3. **Hoved-JS-bunten er cirka 790 kB.**
4. **Installasjonen er ikke kjørt.** Det gjelder både 0.1.0 og 0.2.0; bare den utpakkede appen er testet.
5. **`dist\win-unpacked` inneholder fortsatt 0.1.0.** Den åpne 0.1.0-appen kjører derfra. 0.2.0 ligger i `dist-0.2.0\`. Kopi av 0.1.0-installeren ligger i `releases\0.1.0\`.

## Analyse (uendret fra 0.1.0)

- Toneartestimering har ofte lav konfidens. v1.2 kompenserer for stemming. Nøyaktigheten på ekte spor er ikke målt, fordi vi mangler fasit. Sett toneart manuelt der det betyr noe; manuelle verdier vinner alltid.
- Vokal, fraser og drops analyseres ikke.
