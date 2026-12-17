# ECHO SET AI — Cheat Deck og Artist Mode

**Arbeidsplan v1.0 · Echo Groove · 17. desember 2026**

Tillegg til [ECHO_SET_AI_Prosjektbeskrivelse.md](ECHO_SET_AI_Prosjektbeskrivelse.md). Planen gjelder personlig bruk på Windows-laptop med original Pioneer XDJ-RX som første testoppsett.

**Status** · Funksjonene er planlagt. Designprototypen bruker demolyd og simulerte anbefalinger. Fysisk styring, lydruting og stabilitet under et show må prøves på eget utstyr.

## 1. Hva skal bli enklere?

Når publikum responderer på et parti, skal Knut kunne forlenge det med én hånd og holde kontakten med salen. Når han trenger tid til mikrofonen, skal han se hvor lenge musikken er dekket og hva som skjer etterpå. Han skal alltid kunne overta selv.

Første prøve bruker tre egne låter. Forbered to overganger, forleng første groove, la assistenten utføre én overgang og overta midt i den andre. Vurder hvor ofte du må se ned, hvilke valg som skaper tvil og om musikken fortsetter slik du forventer.

## 2. Fra Prepare til scenen

### Prepare

1. Velg låter og ønsket energiforløp. Lås åpning, avslutning og låter som må med.
2. Lytt til overgangene med de faktiske lydfilene. Juster innslag, lengde og bassbytte. Bruk **Keep** for å godkjenne en versjon.
3. Merk minst ett parti som tåler repetisjon. Hør både skjøten og veien ut av loopen.
4. Velg hvilke overganger SHOWTIME får bruke. Vis tilgjengelig spilletid ut fra de godkjente partiene.
5. Lagre planen. Hvis lydfil, beatgrid eller cue endres, merk berørte overganger for ny lytting.

### Perform

Åpne settet eller start en fri økt. Vis aktiv låt, neste låt, takter til neste handling og hva som er klart. Ved låtbytte beregnes nye forslag for resten av økten. Behold originalplanen. En pågående overgang skal aldri endres av en ny anbefaling i bakgrunnen.

| Nivå | Hvem utfører miksingen? |
|---|---|
| Manual | DJ-en styrer lyd og miks. Direkte effekter og loopknapper er tilgjengelige. |
| Guide | DJ-en mikser. Appen viser forslag og teller ned til innslag og bassbytte. |
| Assist | DJ-en aktiverer én navngitt handling eller godkjenner en avgrenset sekvens. Appen viser omfanget før start. |

### Artist Mode

Skjul bibliotek og detaljinnstillinger. Vis aktiv og neste låt, tid igjen, energiretning, neste handling og åtte store knapper. **TAKE OVER** skal alltid ligge øverst til høyre, også når andre knappesider eller paneler er åpne.

| Side | Øverst fra venstre | Nederst fra venstre |
|---|---|---|
| Show | SAVE ME · BUY TIME · MIX NOW · TAKE OVER | NEXT BEST · MAGIC · ENERGY ↑ · SHOWTIME |
| Creative | MAGIC LOOP · VOCAL STEAL · DROP SWAP · TAKE OVER | FAKE DROP · BASS SWAP · LIVE MASHUP · RELEASE |
| Direction | GO DEEPER · MORE GROOVE · DARKER · TAKE OVER | KEEP THEM HERE · PEAK TIME · RESET THE FLOOR · GRAND FINALE |

For å bevare fast plass til TAKE OVER ligger STUTTER og BRING THE SOUL i utvalget av alternative knapper. DARKER er en stemningsvariant av GO DEEPER. ENERGY ↑ er kortnavnet for MORE ENERGY. RELEASE avslutter en klargjort oppbygging. Disse snarveiene teller ikke som egne funksjoner i katalogen.

## 3. Betjening uten opplæringsrunde

Bruk engelsk i selve programmet. La hver knapp vise handling, virkning og tidspunkt. Bruk samme plassering på laptop og på eventuelle eksterne kontrollflater. Farge suppleres med tekst og symbol.

| Tilstand | Visuelt signal | Eksempel på knappetekst |
|---|---|---|
| Available | Diskré glassflate | BUY TIME · +16 bars |
| Suggested | Lys kant med rolig puls | Suggested · Extend groove |
| Armed | Fast kant og nedtelling | Starts in 4 bars · Cancel |
| Active | Fylt flate og fremdrift | 12 bars left · Exit on phrase |
| Unavailable | Nedtonet med konkret årsak | Select a loop first |

**Ett trykk** utfører den viste handlingen. **Hold inne** åpner alternativer uten å starte handlingen. Når en finger eller peker treffer knappen, låses det viste valget frem til slipp. Ved endrede forutsetninger avbrytes valget med en kort årsak.

**Foreslått forenkling for BUY TIME** · Ett trykk legger til 16 takter. Hold inne for 32 takter eller valgt tid. Neste trykk mens loopen går, bestiller utgang ved neste frase. Dobbelttrykk utgår i første versjon slik at det ikke kan forveksles med avslutning. Ved 124 BPM i 4/4 varer 16 takter omtrent 31 sekunder.

**TAKE OVER** avbryter planlagte og aktive automatiske bevegelser. Behold nåværende lydnivåer. Vis hvor den fysiske faderen må møte programverdien før den tar styring. En aktiv loop beholdes til DJ-en velger utgang. Ingen avbrutt automasjon starter igjen uten ny aktivering.

## 4. Katalog over de 36 knappene

### Grønn · Safety

| ID | Knapp | Forventet handling |
|---|---|---|
| 01 | SAVE ME | Hold et godkjent parti i gang og klargjør neste låt. Vis hva som faktisk er tilgjengelig hvis trygg loop mangler. |
| 02 | BUY TIME | Forleng et valgt parti og vis nedtelling til musikalsk utgang. |
| 03 | FIX MIX | Foreslå retting av timing, bass eller nivå. Ved usikkerhet lar DJ-en én valgt låt dominere. |
| 04 | CLEAN EXIT | Finn nærmeste egnede utgang. Tilby fade, echo, filter, cut eller dropbytte. |
| 05 | TAKE OVER | Stopp automasjon og overfør kontroll uten nivåhopp. |

### Cyan · Mixing

| ID | Knapp | Forventet handling |
|---|---|---|
| 06 | PERFECT BLEND | Velg og forhåndslytt en overgang ut fra fraser, tempo, harmoni, vokal og bass. Navnet uttrykker ambisjonen. |
| 07 | BASS SWAP | Bytt bassansvar mellom sporene ved valgt taktslag. Velg Instant, Smooth, Punchy eller Progressive. |
| 08 | DROP SWAP | Koble oppbyggingen i A til et kontrollert drop i B. |
| 09 | LONG MIX | Bland gradvis over 32, 64 eller 128 takter når begge spor har plass. |
| 10 | MIX NOW | Bruk korteste gjennomførbare overgang til klargjort låt. Vis når den starter. |
| 11 | NEXT BEST | Vis Safe, Lift og Wild med begrunnelse og separat forhåndslytting. Låtvalg alene starter ingen miks. |

### Lilla · Creative

| ID | Knapp | Forventet handling |
|---|---|---|
| 12 | MAGIC LOOP | Varier loop, filter, delay og rytme. Avslutt på en kjent frase. |
| 13 | VOCAL STEAL | Behold vokal fra A over B. Prioriter egne vokalspor fra Reason når de finnes. |
| 14 | LIVE MASHUP | Kombiner valgte stemmer, trommer, bass og melodier. Prøvelytt før aktivering. |
| 15 | GROOVE LOCK | La et valgt rytmisk element fortsette gjennom overgangen. |
| 16 | STUTTER | Spill en taktsynkron repetisjon med Soft, Groove, Build eller Glitch. Release går tilbake til originalen. |
| 17 | FAKE DROP | Utsett droppet 1, 2, 4 eller 8 takter og vis nøyaktig tidspunkt for retur. |
| 18 | REWIND | Gå tilbake til et merket hook eller drop ved et rytmisk riktig punkt. |

### Oransje · Energy

| ID | Knapp | Forventet handling |
|---|---|---|
| 19 | MORE ENERGY | Foreslå mer driv, tettere perkusjon eller kortere pauser ved samme eller høyere tempo. |
| 20 | GO DEEPER | Prioriter mørkere harmonier, dyp bass og lengre forløp. |
| 21 | MORE GROOVE | Finn mer rytmisk bevegelse, swing og dansbar bass. |
| 22 | BRING THE SOUL | Prioriter bluesvokal, gospelakkorder, jazzharmonier og varm bass. |
| 23 | KEEP THEM HERE | Bruk øyeblikket som referanse for neste låt. |
| 24 | RESET THE FLOOR | Foreslå en bro over to eller tre låter til en ny stil. |
| 25 | PEAK TIME | Planlegg et høydepunkt om 5, 10 eller 15 minutter, etter tre låter eller ved første mulighet. |

### Rosa · Show

| ID | Knapp | Forventet handling |
|---|---|---|
| 26 | SHOWTIME | Følg en godkjent sekvens i valgt tidsrom. Vis gjenværende dekning og neste handling. |
| 27 | MIC MOMENT | Gi stemmen plass ved å dempe musikken og holde et instrumentalparti. Krever testet lydruting. |
| 28 | HANDS UP | Bygg spenning og la DJ-en utløse RELEASE. Vis avtalt automatisk retur hvis knappen ikke trykkes. |
| 29 | CROWD RESPONSE | Spill en merket vokalfrase, gi publikum plass og gå tilbake i takt. |
| 30 | SIGNATURE | Spill en egen Echo Groove-sekvens med artist-tag, motiv, bass eller drop. |
| 31 | GRAND FINALE | Beregn en avslutning fra tid igjen, ønsket uttrykk og låst sluttlåt. |

### Hvit · Autopilot

| ID | Knapp | Forventet handling |
|---|---|---|
| 32 | AUTO DJ | Følg en eksplisitt godkjent sekvens frem til valgt sluttpunkt. |
| 33 | CO-PILOT | DJ-en velger låt. Assistenten utfører miksingen innenfor godkjent omfang. |
| 34 | GHOST DJ | Vis diskrete varsler om tid, rytme, vokal og nivå uten å endre lyden. |
| 35 | HOLD THE VIBE | Hold ønsket uttrykk over en valgt periode. KEEP THEM HERE gjelder ett låtvalg. |
| 36 | FINISH ON TIME | Beregn gjenstående spilletid og foreslå justeringer av utdrag, låter og overlapp. Vis om målet er uoppnåelig. |

## 5. MAGIC og Crowd Intelligence

MAGIC er en snarvei til en eksisterende funksjon. Vis alltid konkret handling før trykk. Prioriter en nær forestående slutt foran kreative forslag. Vis bare handlinger med oppfylte forutsetninger.

| Situasjon | Forslag på skjermen |
|---|---|
| 20 sekunder igjen og verifisert loop tilgjengelig | BUY TIME · +16 bars |
| Ingen neste låt valgt | NEXT BEST · 3 options |
| Godkjent overgang er klar | PERFECT BLEND · Start in 8 bars |
| Publikum responderer positivt | KEEP THEM HERE · Find similar |
| Fem minutter igjen av settet | GRAND FINALE · Review ending |

**Crowd Intelligence** bygger på DJ-ens egne markeringer. THEY LOVE IT, KEEP GOING og LOSING THEM lagrer tidspunkt, låt, parti, overgang, energi og eventuell arrangementstype i den lokale økten. Markeringen endrer forslag for fortsettelsen. Den utløser ingen lydhandling. Etterpå kan DJ-en korrigere eller slette markeringer og merke kombinasjoner som bør prøves igjen.

## 6. Gjennomføring og prioritering

Tallene i katalogen er stabile funksjons-ID-er. Rekkefølgen under viser hva som bør utvikles først. Kryss av etter gjennomført prøve og før resultat i testloggen.

### M0–M1 · Kontroll og lyd

- [ ] Kontroller modell, firmware, Windows-driver, lydutganger og tilgjengelige MIDI-signaler.
- [ ] Spill to egne spor. Kontroller at hodetelefonlyd ikke lekker til master.
- [ ] **1 · BUY TIME** — prøv innslag, gjentakelse og utgang på frase.
- [ ] **2 · TAKE OVER** — avbryt før start og midt i en bevegelse. Kontroller fysisk overtakelse.

### M2–M3 · Fra forberedelse til utført overgang

- [ ] **3 · PERFECT BLEND** — lagre og gjenåpne én hørbar overgang med identiske cue-punkter.
- [ ] **4 · NEXT BEST** — sammenlign tre forslag og bytt låt uten å endre master.
- [ ] **5 · BASS SWAP** — lytt etter både dobbel bass og uønsket tomrom.
- [ ] **6 · SHOWTIME** — gjennomfør én godkjent overgang med nedtelling og synlig overtakelse.
- [ ] **7 · SAVE ME** — prøv både med og uten en verifisert loop.
- [ ] **8 · MIX NOW** — kontroller at starttid vises og at manglende neste låt håndteres.

### M4–M5 · Helt sett og egen bruksprøve

- [ ] **9 · HOLD THE VIBE** — behold ønsket groove gjennom flere låtvalg.
- [ ] **10 · FINISH ON TIME** — prøv ti minutter kortere og lengre spilletid.
- [ ] **11 · MIC MOMENT** — kontroller mikrofonvei, demping og retur på eget oppsett.
- [ ] **12 · CROWD INTELLIGENCE** — merk et øyeblikk og finn igjen riktig parti etter økten.
- [ ] Prøv Artist Mode og MAGIC uten introduksjon. Registrer feiltrykk og uklare statuser.
- [ ] Kontroller rekordbox XML med et testbibliotek. Bevar filreferanser, rekkefølge og støttede cues. Appens automasjon lagres separat.
- [ ] Spill et helt sett i planlagt varighet. Logg lydavbrudd, krasj, uventede handlinger og manuelle inngrep.

### Etter første bruksprøve

Velg neste funksjoner ut fra konkrete øyeblikk der DJ-en måtte slippe kontakten med publikum. Prioriter kreative effekter med ferdigmerkede lydpartier før automatisk separasjon. Utvid SHOWTIME fra én overgang til 30 sekunder, 1, 3 eller 5 minutter og tre låter når dekningen er kontrollert. Ved for kort dekning skal appen vise faktisk tilgjengelig tid før start.

## 7. Testkort for øving

| Prøve | Gjør dette | Godkjent når |
|---|---|---|
| Tidspress | Vent til siste del av låten og trykk BUY TIME. | Loopen går i takt og utgangen skjer på vist frase. |
| Kontroll | Flytt fysisk fader til en annen posisjon enn appverdien og trykk TAKE OVER. | Ingen nivåhopp. Appen viser hvor faderen tar over. |
| Endret plan | Bytt neste låt etter at en overgang er klargjort. | Tidligere automasjon avbrytes. Ny overgang krever ny aktivering. |
| Manglende fil | Gjør neste testfil utilgjengelig før SHOWTIME. | Appen gir beskjed før aktivering og viser tilgjengelig alternativ. |
| Publikum | Merk THEY LOVE IT mens en miks pågår. | Merkingen lagres uten å endre den aktive miksen. |
| Første møte | Finn neste låt, forleng et parti og overta uten forklaring. | DJ-en forstår virkning og avbrudd fra knappene alene. |

### Testlogg

Kopier én rad per forsøk. Bruk status **Ikke prøvd**, **Bestått**, **Delvis** eller **Feilet**. Skill mellom nettleserdemo og fysisk XDJ-RX.

| Dato | Versjon og utstyr | Låter / parti | Funksjon | Status | Hva skjedde? | Neste endring |
|---|---|---|---|---|---|---|
| — | — | — | — | Ikke prøvd | — | — |

**Spørsmål etter økten** · Når kunne jeg løfte blikket fra skjermen? Hvilken knapp stolte jeg på? Hva måtte jeg likevel gjøre manuelt? Hvilken enkelt endring vil gi meg mer tid med publikum neste gang?