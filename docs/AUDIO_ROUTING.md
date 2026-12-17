# Lydruting – EchoLive 0.2.0

Sist oppdatert: 2026-12-17

## Backend

- **Web Audio (Chromium) i Windows delt modus.** Samplerate, latens og antall kanaler leses fra den aktive `AudioContext`. Bufferstørrelsen styres av Chromium og kan ikke justeres.
- **ASIO brukes ikke.** ASIO-drivere listes fra registeret til diagnose, men EchoLive kan ikke åpne dem. Ingen falsk ASIO-funksjon vises.
- Tidskritisk lyd går i lydtråden, uavhengig av modellkall og MIDI.

## Signalvei

```
Deck → trim → EQ (lav/mid/høy) → filter ─┬─→ kanalfader → crossfader → master → limiter → MASTER-UTGANG
                                          └─→ PFL (cue-send, før fader) → cue-buss → HODETELEFONER
Testtone master  → limiter (forbi masterfader, −30 dBFS)
Testtone phones  → cue-buss (−30 dBFS)
```

## Hodetelefonmoduser (Settings → Audio Routing)

| Modus | Hva skjer | Krav |
|---|---|---|
| Off (standard) | Ingen cue fra EchoLive. Cue gjøres på maskinvaremikseren. | – |
| Separate output device | Cue-bussen spilles på en annen lydenhet via en media-strøm (`setSinkId`) | En annen enhet enn master |
| Channels 3/4 of the master device | Master på kanal 1/2 og cue på 3/4 av samme enhet | Enheten må melde ≥ 4 kanaler (`destination.maxChannelCount`) |

Fallback: Er isolasjon ikke mulig (samme enhet som master, færre enn 4 kanaler, ingen enhet valgt eller enheten kan ikke åpnes), går EchoLive tilbake til «kun master» og viser årsaken. Logikken ligger i `src/core/hardware/routing.ts` og er enhetstestet.

Kanalpar vises bare når de er oppdaget. På denne maskinen melder master-enheten 2 kanaler, så bare paret 1/2 vises.

## Testtoner

Testtoner starter kun ved klikk. De tones inn til −30 dBFS og stopper selv etter 8 s. STOP TEST stopper dem straks. Master er 440 Hz, hodetelefoner 660 Hz. Brukeren bekrefter med «YES, ON THE MASTER» og «ONLY IN HEADPHONES». Bekreftelsene gjelder bare inneværende økt.

## Funn på denne maskinen (programvaretestet, ikke lyttet)

- «Linje (PIONEER XDJ-RX)» er et aktivt avspillingsendepunkt: 2 kanaler, 44 100 Hz, 16 bit i delt modus.
- Ingen aktiv opptaksenhet fra XDJ-RX.
- XDJ-RX ASIO 32/64-bit er installert, men brukes ikke av EchoLive.
- Andre enheter med flere kanaler: Yeti X (8 kanaler). Den er ikke relevant for DJ-ruting.
- At en annen app har eksklusiv tilgang, kan ikke avgjøres uten å åpne enheten. Det rapporteres derfor ikke.

## Driver for XDJ-RX – veiledning (norsk)

**Status på denne maskinen:** Pioneer XDJ-RX-driver 1.300.0.0 og XDJ-RX ASIO (32/64-bit) er allerede installert. **Du trenger ikke installere noe.**

Hvis driveren en gang må installeres på nytt:

1. Gå til AlphaTheta/Pioneer DJ-support og velg **XDJ-RX** (originalen, ikke RX2 eller RX3).
2. Last ned **XDJ-RX Driver for Windows, versjon 1.300**. Pioneer DJ-arkivet oppgir 1.300 fra september 2018, og programvaresiden for XDJ-RX lister Windows 11 som støttet. Kontroller på support-siden at dette fortsatt er siste versjon.
3. Lukk EchoLive, rekordbox og annen lydprogramvare. Kjør installasjonsprogrammet som vanlig bruker og godkjenn Windows-spørsmålet. Start maskinen på nytt hvis du blir bedt om det.
4. Koble til XDJ-RX med USB og slå den på. Kontroller i EchoLive under **Settings → Audio Routing → Windows Audio Devices** at «XDJ-RX driver» og «XDJ-RX playback» vises.
5. Driveren for XDJ-RX3 (1.110) er **ikke** for originalen.

EchoLive installerer aldri drivere, endrer ikke fastvare, slår ikke av enheter og endrer ikke Windows-lydinnstillinger.
