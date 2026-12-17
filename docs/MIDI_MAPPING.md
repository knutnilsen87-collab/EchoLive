# MIDI-kartlegging – profil «Pioneer XDJ-RX Original»

Sist oppdatert: 2026-12-17 · EchoLive 0.2.0

## Prinsipper

- Profilen gjelder **bare den originale XDJ-RX**. XDJ-RX2 og XDJ-RX3 er ikke antatt kompatible.
- **Ingen MIDI-nummer er oppfunnet.** Standardprofilen er tom.
- EchoLive er **kun lyttende**. Den sender aldri MIDI, LED-meldinger eller SysEx til kontrolleren.
- Hver kartlegging har sin egen status:

| Status | Betydning |
|---|---|
| DOCUMENTED | Hentet fra Pioneers offisielle MIDI-meldingsliste for original XDJ-RX |
| DETECTED | Melding sett fra enheten, ikke bekreftet av brukeren |
| LEARNED | Brukeren beveget kontrollen i MIDI Learn og bekreftet |
| VERIFIED | Brukeren testet handlingen med den fysiske kontrollen og bekreftet at den virket |
| UNSUPPORTED | Kontrollen sender ikke MIDI i gjeldende modus (merket «HARDWARE-ONLY» av brukeren) |

## Offisiell dokumentasjon – status

Pioneers dokument «XDJ-RX List of MIDI Messages» finnes som Ver. 2.00 og Ver. 2.21 på pioneerdj.com. Under utviklingen ble begge URL-ene sendt videre til support.pioneerdj.com, og direkte nedlasting ble blokkert (CloudFront 403). Dokumentet ble derfor **ikke lest**, og ingen kartlegging er merket DOCUMENTED.

Neste steg: last ned PDF-en manuelt fra AlphaTheta/Pioneer-support og legg den ved. Først da kan DOCUMENTED-oppføringer legges inn, med kildehenvisning per melding.

## MIDI Learn – arbeidsflyt (Settings → MIDI Mapping)

1. Velg handling og lag: primært, eller sekundært lag mens lagkontrollen holdes.
2. Trykk **LEARN**. Handlinger fra kontrolleren pauses mens EchoLive lytter.
3. Beveg kontrollen. Opptaket avsluttes 1,2 s etter siste melding, eller med STOP.
4. EchoLive viser adresse (Note/CC/Pitch, kanal, nummer), verdier og foreslått modus, med begrunnelse.
5. Juster modus eller invertering ved behov → **CONFIRM & SAVE** (status LEARNED).
6. **TEST** → bruk kontrollen → **IT WORKED — VERIFY** (status VERIFIED). VERIFY er bare mulig etter at en kartlagt melding faktisk er mottatt.
7. Profilen lagres i den lokale databasen og leses inn igjen ved oppstart.

Verdimoduser: momentan knapp, vippeknapp, absolutt 7-bit, absolutt 14-bit (MSB + LSB = MSB+32), relativ 1/127 (tokomplement), relativ rundt 64, og pitch bend (14-bit). Jog-hjul læres som relativ dreiing; berøringsnoten vises som «also moved».

Duplikater: samme fysiske kontroll på samme lag kan ikke brukes to ganger uten **REPLACE ASSIGNMENT**. En ny læring av samme handling erstatter den forrige.

## Prioriterte handlinger

1. Deck A/B Play/Pause, Deck A/B Cue, Channel A/B Volume, Crossfader, Browse encoder, Load selected track A/B.
2. High/Mid/Low EQ, Trim, Filter, Tempo, Loop In, Loop Out, Reloop/Exit (per deck).
3. Jog wheel, Sync, Hot Cue 1–3, Headphone cue (PFL), Secondary layer (hold).

**LED-tilbakemelding:** ikke implementert. Den er udokumentert, og EchoLive sender ikke MIDI.

## Atferdsregler (implementert og simulert testet)

- **Soft takeover** på alle kontinuerlige kontroller. Kontrollen tar over først når den fysiske posisjonen når programvareverdien, ellers vises «pickup» i monitoren. Ingen plutselige nivåendringer.
- **Manuell kontroll vinner:** beveger du crossfaderen, eller lav-EQ/kanalfader på en deck som er med i en automatisk overgang, utløses TAKE OVER først. Nivåene holdes uten hopp.
- **Lasting:** et spor lastes aldri inn på en deck som spiller, eller som er med i en overgang.
- **Jog:** stoppet deck = skrubbing; spillende deck = midlertidig tempo-nudge, tilbakestilt etter 150 ms.

## Cheat Deck-tilordninger

BUY TIME, TAKE OVER, SAVE ME, PERFECT BLEND, NEXT BEST, MIX NOW, SHOWTIME, MAGIC, BASS SWAP og ENERGY UP (= MORE ENERGY) kan læres som knapper.

- En Cheat Deck-handling kjøres bare når den tilsvarende knappen i Perform er tilgjengelig. Er den utilgjengelig, vises årsaken, og ingenting kjøres.
- Cheat Deck-handlinger kan ikke ta over en kontroll som allerede er en DJ-kontroll. Bruk det sekundære laget.
- TAKE OVER er alltid tilgjengelig: på skjermen, med T-tasten og med en eventuell tilordnet knapp.
- Cheat Deck-kontroller virker bare mens Perform er åpen.

## Kode

- Ren logikk med enhetstester: `src/core/midi/{parse,ring,actions,mapping,learn,router}.ts`.
- Renderer: `src/renderer/src/midi/{manager,wire,hwStore}.ts`.
- Lagring: IPC `getHardwareProfile` og `saveHardwareProfile`, validert med `sanitizeProfile` i hovedprosessen.
