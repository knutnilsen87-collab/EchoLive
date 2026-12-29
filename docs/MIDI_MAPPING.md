# MIDI-kartlegging – profil «Pioneer XDJ-RX Original»

Sist oppdatert: 2026-12-17 · EchoLive 0.2.0

## Prinsipper

- Profilen gjelder **bare den originale XDJ-RX**. XDJ-RX2 og XDJ-RX3 er ikke antatt kompatible.
- **Ingen MIDI-nummer er oppfunnet.** Numrene i `src/core/midi/xdjrxMessages.ts` har kilde og er kontrollert mot det enheten selv har sendt (se under).
- EchoLive er **kun lyttende**. Den sender aldri MIDI, LED-meldinger eller SysEx til kontrolleren.
- Hver kartlegging har sin egen status:

| Status | Betydning |
|---|---|
| DOCUMENTED | Hentet fra Pioneers offisielle MIDI-meldingsliste for original XDJ-RX |
| DETECTED | Melding sett fra enheten, ikke bekreftet av brukeren |
| LEARNED | Brukeren beveget kontrollen i MIDI Learn og bekreftet |
| VERIFIED | Brukeren testet handlingen med den fysiske kontrollen og bekreftet at den virket |
| UNSUPPORTED | Kontrollen sender ikke MIDI i gjeldende modus (merket «HARDWARE-ONLY» av brukeren) |

## Meldingstabellen – kilder

`src/core/midi/xdjrxMessages.ts` inneholder meldingene XDJ-RX sender. Pioneers egen PDF lot seg ikke laste ned, så tabellen bygger på tre kilder som er kontrollert mot hverandre (2026-12-26):

1. openDJ sin enhetsfil for XDJ-RX, skrevet fra AlphaThetas meldingsliste.
2. Mixxx-oppsettet til norayr, tatt opp fra en ekte XDJ-RX.
3. Det Knuts egen enhet sendte i oppsettsguiden 2026-12-22: 30 av 32 kontroller stemmer. De to andre er PLAY på begge deck, som var lagret fra en statusmelding (CC 100) i stedet for knappen.

Ved oppstart fyller `completeXdjRxProfile` inn det som mangler (status DOCUMENTED) og retter kontroller som er lært fra en melding ingen kontroll sender. Egne valg, VERIFIED og «sender ingenting» beholdes. SHIFT, MEMORY, DELETE, MENU, INFO, TAG LIST, GATE/COMP, VINYL SPEED, TIME og effektvelgerne finnes ikke i kildene og må læres.

Nye meldinger fra enheten logges én gang per kjøring i `<datamappe>\Logs\permissions-*.jsonl` med `phase: midi-seen`. `UNKNOWN` betyr at EchoLive ikke kjenner meldingen.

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

**LED-tilbakemelding:** ikke implementert, og EchoLive sender ikke MIDI. Pioneers liste Ver. 2.21 har en egen del for lys, så enheten ser ut til å kunne styres. Teksten lot seg bare lese med navn og numre blandet sammen, så ingen numre er tatt i bruk.

## XDJ-RX-speilet i Perform (2026-12-22)

Perform har to oppsett: **XDJ-RX** (standard) og **Cheat Deck**. Speilet viser kontrollene der de sitter på den originale XDJ-RX. Plasseringen er målt fra et perspektivrettet bilde av enheten og ligger i `src/core/midi/xdjrx.ts`. Bare skjermen øverst er tegnet større enn i virkeligheten. Bryterne for inngangsvalg og crossfader-kurve, mikrofon, booth og USB er utelatt.

- **Set up controls:** speilet markerer én kontroll om gangen, og brukeren beveger den på mikseren. Resultatet lagres som LEARNED i samme profil som MIDI Learn. Opptaket godtar ikke feil type kontroll eller en kontroll som allerede er i bruk.
- **MIRROR ONLY:** kontroller uten funksjon i EchoLive (handlinger som begynner med `HW_`) lyser i speilet når de brukes, og gjør ellers ingenting.
- **Stiplet omriss:** den fysiske posisjonen når den avviker fra programverdien (soft takeover venter på pickup).
- **Guide:** med hjelpenivå Guide eller Assist markeres neste kontroll. Reglene er faste og ligger i `guideStep`.
- **Practice:** 12 kontroller skal finnes. Kontrolleren styrer ikke musikken så lenge øvingen pågår. Setup og Practice kan ikke startes mens en deck spiller.
- **Pads:** HOT CUE lagrer på tom pad og hopper på lagret pad. AUTO BEAT LOOP looper 1, 2, 4 eller 8 slag.

Alt dette er testet med simulert MIDI. Ingenting er fysisk verifisert.

## Låtlistene og toppskjermen i Perform (2026-12-26)

- **Én liste per deck:** venstre liste laster deck 1, høyre liste laster deck 2. Ett klikk laster, eller låten kan dras til decket. Er det under 300 px ledig på hver side av speilet, ligger listene i toppskjermen i stedet. Speilet krympes aldri. Listene er borte i Artist Mode.
- **Faner:** `Fits` (rangert mot det andre decket med `core/smart/match.ts`), `Set` (det åpne settet, neste låt merket) og `All`. Et åpent sett gir `Set` som standard, ellers `Fits`. Søk leter i hele biblioteket.
- **Lås:** et deck som spiller, har dempet liste med hengelås. Sperren ligger i `loadToDeck` og gjelder klikk, dra og slipp, LOAD og Cheat Deck på alle hjelpenivåer, også Manual og Artist Mode.
- **BPM-forskjell** (`+0.5`) er mot det andre decket slik det spiller nå. Halvt og dobbelt tempo regnes som samme tempo.
- **Toppskjermen:** bølgeformer i full bredde, fire hurtigknapper (Mix 8, Mix 16, Bass swap, Loop 4), tre lamper for quantize, auto-gain og auto-loop, og ett merke mellom bølgeformene for hvor godt låtene passer. Med neste låt fra settet blir Mix 8 og 16 til én knapp som kjører den forberedte overgangen.
- **Hot cues:** navnet står under paden når låten har lagrede punkter. Klikk på navnet for å endre det. EchoLive finner ikke intro, vokal, drop eller outro selv.
- **Spole med musen:** dra i den store bølgeformen (nøyaktig) eller i oversikten (hele låten). Et stoppet deck følger hånden. Et deck som spiller, spiller videre mens målet vises, og hopper først når museknappen slippes. Små rykk og Esc gir ikke noe hopp. I Assist holdes takten. Under en automatisk miks er spoling sperret.
- **Cue points på tidslinjen:** klikk i den store bølgeformen og velg CUE eller A–D. Dra et flagg for å flytte punktet, klikk på det for å hoppe dit eller slette det. I Assist legges punktet på nærmeste slag. Hot cues lagres med låten, CUE gjelder til en ny låt lastes. Et stoppet deck flytter seg til punktet når CUE settes eller flyttes, så CUE og PLAY starter derfra.
- **Favoritt:** hjertet ved tittelen er samme merke som i Library og Prepare (`favorite`).
- **Nødlåt:** livbøyen på en rad gir taggen `emergency`. Nederst i listen til det ledige decket vises den nødlåten som passer best.
- Build-up ligger i Cheat Deck under Creative.
- Kode: `views/mirror/{DeckList,SidePanels,MixPads,CueNames,WaveDeck}.tsx`. Testet med syntetiske låter, ikke på fysisk XDJ-RX.

## Atferdsregler (implementert og simulert testet)

- **Mikseren er fasit.** Når ingenting høres på et deck, tar den fysiske kontrollen over med en gang. Når du trykker PLAY på mikseren, settes volum, EQ og COLOR til de fysiske stillingene.
- **Soft takeover mens musikken spiller:** står kontrollen et annet sted enn lyden, blir det aldri hopp. Beveger du den mot verdien, tar den over når de møtes. Beveger du den bort, følger lyden med i samme forhold.
- Enheten sender ikke stillingene sine før en kontroll beveges. En kontroll som ikke er rørt siden oppstart, kan derfor stå feil på skjermen.
- **Manuell kontroll vinner:** beveger du crossfaderen, eller lav-EQ/kanalfader på en deck som er med i en automatisk overgang, utløses TAKE OVER først. Nivåene holdes uten hopp.
- **Lasting:** et spor lastes aldri inn på en deck som spiller, eller som er med i en overgang.
- **CUE** virker som på XDJ-RX, både på enheten og på skjermen. Deck som spiller: tilbake til cue-punktet og stopp. Stoppet et annet sted: cue-punktet settes der. Stoppet på cue-punktet: spiller så lenge knappen holdes, og går tilbake når den slippes. PLAY mens CUE holdes lar låten spille videre. Et deck som bare høres mens CUE holdes, regnes ikke som «på lufta».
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

## Hjelpenivå og fysiske kontroller

- **Manual** og **Artist Mode**: ingen lys, ingen automatikk. Det DJ-en gjør, er det som skjer.
- **Guide**: ett lys om gangen, korte hverdagslinjer, og forslag til neste spor.
- **Assist** (standard for nye brukere): som Guide, og i tillegg smart crossfader, quantize, auto-gain, auto-rescue og «Mix over».
- Fysiske fadere og knotter flytter seg ikke. Når EchoLive har flyttet en kontroll, må den fysiske kontrollen innom verdien på skjermen før den tar over (soft takeover), så lyden hopper ikke.
- Rører DJ-en LOW eller COLOR under en overgang med smart crossfader, er den kontrollen manuell resten av overgangen.
- Bass, filter, ekko og brems som EchoLive bruker i en overgang, settes tilbake av seg selv når overgangen er over, også etter TAKE OVER. På en stoppet deck skjer det straks, på låta som spiller glir de tilbake på inntil 2 sekunder. Spiller begge låtene fortsatt sammen, venter EchoLive. En kontroll DJ-en selv har rørt, blir stående. Volum heves aldri av seg selv mens decken spiller. EchoLive kan ikke vri de fysiske knappene på enheten.
- Master Tempo (låst toneart) finnes ikke i lydmotoren ennå: tempo endrer fortsatt tonehøyden.
- Alt over er testet med simulert MIDI, ikke bekreftet på en fysisk XDJ-RX.

### Én sporliste per deck i XDJ-RX-visningen

Deck 1 har listen til venstre, Deck 2 til høyre. BROWSE-hjulet virker i én liste om gangen: den med blå ramme. EchoLive velger listen til decket som trenger et spor. BROWSE-knappen eller et klikk bytter liste. Begge LOAD-knappene laster det blå sporet, slik enheten også har ett felles valg.

Listene viser hvor godt hvert spor passer til det som spiller nå, med samme merkelapper som Library (`src/core/smart/match.ts`): Seamless, Energy lift, Short mix, Clash og Not sure. Merkelappene vises i alle hjelpenivåer. Toneartkoder vises i Artist Mode.
