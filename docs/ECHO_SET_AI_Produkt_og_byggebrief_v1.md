# ECHO SET AI — produkt- og byggebrief v1.2

Dato: 15. desember 2026  
Arbeidsnavn: ECHO SET AI  
Foreslått plassering: modul i Groovehouse Vault, med en egen Windows-app for Prepare og Perform  
Metode: Breakthrough Idea Forge  
Prioritet: Echo Grooves personlige arbeidsverktøy først; eventuell kommersialisering vurderes senere.  
Status: produktforslag og teknisk spesifikasjon. Ingen programvare er bygget, installert eller testet på brukerens maskin i dette arbeidet.

## 1. Anbefalt beslutning

Utvikle én personlig DJ-assistent med to like viktige arbeidsmåter: **Prepare** for å forhåndslage sett og **Perform** for å bruke dem live med Pioneer-bordet via laptop. Samme låter, cues og overgangsplaner skal følge settet mellom de to modusene. Rekordbox-import og eksport beholdes.

Oppdatert brukerkrav 15. desember 2026: direkte bruk med Pioneer-bordet via laptop er valgt. Brukeren har presisert at forhåndslaging av sett også skal være med. Original XDJ-RX brukes som foreløpig maskinvareprofil fra tidligere opplysninger. Ingen faktisk tilkobling til maskinvaren er testet.

Første og styrende bruk er Echo Grooves eget arbeid: forberede sett, høre og forbedre overganger, øve og spille live med egne lokale musikkfiler, laptop og Pioneer-bord. Brukeren har uttrykkelig prioritert personlig nytte før eventuell kommersialisering.

Original Pioneer XDJ-RX er foreslått referanseutstyr fra tidligere opplysninger. Installert rekordbox-versjon, firmware og dagens arbeidsflyt må kontrolleres ved implementering.

Mål for egen bruk: «Planlegg settet. Hør overgangene. Spill det live med kontrollene dine.»

«Perfekte overganger» er en ambisjon, ikke en testbar universell garanti. Vi skal i stedet måle hvor mange forslag som beholdes, hvor raskt settet blir klart, og om overgangene kan gjenskapes på utstyret.

Klassifisering: **Personlig musikkverktøy med en sammenhengende Prepare–Perform-arbeidsflyt. Gjenbruk eksisterende plattform der det gjør løsningen enklere å bygge og bruke.**

Groovehouse Vault er en naturlig kandidat for gjenbruk av bibliotek, spillelister, filidentitet og avspilling. Ingen kodegjennomgang av Vault er gjennomført i denne leveransen. Gjenbruk er derfor en anbefaling som skal bekreftes mot den faktiske koden, ikke en påstand om at disse komponentene er klare.

## 2. Hva produktet skal hjelpe med

Brukeren skal kunne velge et bibliotek eller en spilleliste og be om:

«Lag et 60-minutters mørkt, soulful house-sett. Begynn rundt 122 BPM, bygg opp til 126, bruk disse tre låtene, og unngå at hovedvokalene konkurrerer.»

Assistenten skal gi:

1. Et sammenhengende forslag til rekkefølge.
2. Valgte deler av hver låt og beregnet spilletid.
3. En konkret overgang mellom hvert par.
4. Faktisk lydforhåndslytting.
5. Enkle valg for å beholde, justere eller bytte forslaget.
6. En godkjent spilleliste, kompatible markører og en kort spilleplan.
7. «Open in Perform»: åpne det lagrede settet direkte for livebruk via laptop og Pioneer-bord.
8. Mulighet til å bytte neste låt, justere tempo og avvike fra planen underveis.

Forhåndslaging og livebruk skal dele data og lydmotor. Brukeren skal kunne forberede uten tilkoblet bord og senere koble til bordet for å spille.

Den avgjørende brukersituasjonen er øyeblikket der man hører en god overgang og kan trykke «Keep» uten å måtte finne alle innstillingene selv.

## 3. Tre nivåer i ett produkt

| Nivå | Omfang | Vurdering |
|---|---|---|
| A. Første komplette flyt | Forbered et kort sett, lagre det, åpne det live og spill med Pioneer-kontroller via laptop | Første produktmål |
| B. Assistert fremføring | Neste-låtforslag, frasevisning og én godkjent overgang utført av appens lydmotor etter brukerens aktivering | Hovedretning |
| C. Videre automatikk | Flere overgangstyper og valgfri avspilling av en større godkjent sekvens | Senere utvidelse etter stabilitetsprøver |

Live-modus foreslås med Manual, Guide og Assist. Prepare beholdes i alle nivåer.

For å kjenne faktisk låt, posisjon og tempo skal første direkte løsning eie avspillingen i sin egen lydmotor på laptopen. Et separat tillegg som følger rekordbox-avspilling må ha en egen, verifisert kilde til avspillingsdata og kontroll. MIDI-knappetrykk alene er ikke tilstrekkelig.

## 4. Referanser for egen arbeidsflyt

Eksisterende verktøy brukes som tekniske og praktiske referanser ved behov. Oppgaven er å finne en arbeidsmåte som passer Echo Groove og eget oppsett.

Offentlige produktbeskrivelser kontrollert 15. desember 2026:

- rekordbox beskriver personlige automatiske cue-punkter, vokalvisning, lignende låter og verktøy for å prøve to spor sammen. [1]
- Mixed In Key Pro beskriver forslag basert på toneart og energi, to decks, overgangslytting og stem-verktøy. [2]
- DJ.Studio beskriver automatisk rekkefølge og redigerbare overganger. Den separate eksportguiden beskriver spilleliste og overgangscues til rekordbox, med mulighet for å bake valgte endringer inn i kopierte lydfiler. [3][4]

Dette er leverandørenes dokumenterte funksjonsbeskrivelser. Verktøyene er ikke sammenlignet ved praktisk lytting i denne gjennomgangen.

Prioriter funksjoner som gjør egen bruk bedre:

- Få valg og rask lytting.
- Forslag som passer brukerens smak og kan korrigeres.
- Gjennomførbare overganger på det faktiske spilleroppsettet.
- Gjenbruk av eget bibliotek og egne sett.
- Enklere forberedelse og stabil liveavspilling.

At andre verktøy har lignende funksjoner, endrer ikke behovet for et personlig tilpasset arbeidsverktøy. Eventuelle kommersielle vurderinger tas senere.

## 5. Foreslått arbeidsflate

Produktet har to hovedmoduser: **Prepare** og **Perform**. Prepare inneholder de fire områdene nedenfor.

### Library

Velg en mappe, en eksisterende spilleliste eller et importert rekordbox-bibliotek. Se bare informasjon som hjelper et valg: navn, artist, tempo, toneart, vurdert energi og status for tilgjengelig lyd.

### Build Set

Synlige innstillinger:

- Duration.
- Mood.
- Energy Curve.
- Must Play.
- Opening Track / Closing Track.
- Equipment Profile.

Avanserte valg for tempoavvik, repetisjon og minimum spilletid ligger under «More options».

### Transitions

Ett låtpar om gangen, med bølgeform, innslag, utgang og enkel begrunnelse.

Primære handlinger:

- Preview.
- Keep.
- Try Another.
- Adjust.
- Lock.

Mulige tilbakemeldinger: «Too busy», «More drive», «Too long», «Wrong mood». Første versjon bruker dette som eksplisitte preferanser og rangering. Personlig tilpasning vurderes gjennom om forslagene fungerer bedre i egen bruk.

### Export

Vis en samlet status for settet og konkrete forhold som må løses: manglende lyd, usikkert grid eller cue-konflikt. Eksporter valgt sett etter gjennomgang.

### Perform

Åpne et lagret sett via «Open in Perform», eller start en fri økt fra biblioteket. Vis Current Track, Next Track, Transition, Remaining Time og assistansenivå.

Primære handlinger: «Load Next», «Preview in Headphones», «Arm Transition», «Cancel Assist» og «Manual». Der tilgjengelige kontroller kan mappes uten konflikt, skal handlingene også kunne utføres fra Pioneer-bordet.

- Manual: brukeren mikser selv.
- Guide: appen gir forslag og viser planlagt overgangstidspunkt.
- Assist: brukeren aktiverer en konkret overgang som appens lydmotor gjennomfører.
- En forberedt rekkefølge kan endres underveis. Beregn neste overgang på nytt uten å endre lyd som allerede spilles.
- Bevar den lagrede planen som egen versjon. Logg faktisk fremføring separat.
- Hvis to decks allerede inngår i en overgang, skal nye forslag ikke automatisk erstatte en aktiv låt.

UI foreslås på engelsk. Samtale og dokumentasjon kan være på norsk. Designretningen er mørk, rolig, med diskret dybde, glassflater og Echo Grooves cyan/magenta-aksenter. Bølgeformer, kontrast og lesbarhet prioriteres foran dekorasjon.

## 6. Personlig profil for Echo Groove

Følgende er et foreslått utgangspunkt basert på tidligere beskrevne preferanser, ikke resultat av ny lydanalyse:

- Deep, soulful og tech house.
- Omtrent 122–126 BPM.
- Mørk, bluespreget stemning.
- Tydelig groove og bass.
- Plass til vokal og akkorder.
- En energikurve som utvikler seg, med valgte pusterom.
- Mulighet til å låse bestemte egne låter.

Brukeren kan velge flere profiler: Warm-up, Dark Journey og Peak Time. Profilene er startinnstillinger som kan endres, ikke en fasit på hvordan musikken skal oppfattes.

Assistenten skal skille mellom «jeg liker ikke denne låten» og «denne overgangen fungerer ikke». Ellers kan en dårlig overgang feilaktig lære systemet å unngå en favorittlåt.

## 7. Overgangsmotoren

### 7.1 Analyser faktiske partier

Lydanalysen bør estimere beatgrid, frasering, tonalitet, lokale energiendringer, vokalaktivitet og nivå. Tilgjengelige, brukerkontrollerte rekordbox-data kan brukes som inngang.

BPM og toneart alene er utilstrekkelig som beslutningsgrunnlag. Vi må vurdere de delene som faktisk skal overlappe. En lang blanding kan være vanskelig selv når låtene har samme tempo og toneart.

Usikkerhet registreres separat for hvert analyseelement. Et sikkert tempo betyr ikke at fraseringen eller tonaliteten er sikker.

### 7.2 Planlegg A til B

En overgang beskrives av:

- Utgående låt og utgangsparti.
- Inngående låt og startparti.
- Planlagt avspillingstempo.
- Overgangens lengde.
- Overgangsmal.
- Foreslåtte mixerhandlinger.
- Forutsetninger og usikkerhet.
- Brukerens godkjenning.

A til B kan være bra selv om B til A er dårlig. Samme låt kan ha forskjellige optimale utganger avhengig av neste låt.

### 7.3 To maler først

**Lang blanding:** 16 eller 32 takter når musikken gir plass. Innslag på kontrollert frasegrense og et tydelig tidspunkt for bassbytte.

**Kort overgang:** eksempelvis 8 takter når en lang blanding vil gi for mye konkurrerende materiale.

Tallene er startvalg for prototypen. En kandidat skal forkastes hvis den krever mer plass enn musikken gir. Stem-separasjon, kompliserte effekter og automatisk transponering av toneart kan komme senere.

«No suitable transition found» er et gyldig resultat. Tilby et alternativt låtpar eller et manuelt startpunkt.

### 7.4 Planlegg hele settet

Rangering bør ta hensyn til:

- Rytme og frasering i overgangspartiene.
- Harmonisk innhold og ønsket uttrykk.
- Samtidig vokal og bass.
- Nødvendig tempoendring.
- Brukerens energikurve.
- Variasjon og obligatoriske låter.
- Tidligere tilbakemeldinger.
- Hva to decks og brukeren faktisk kan utføre.

Et begrenset søk over flere alternative rekkefølger er et bedre førstevalg enn å velge nærmeste låt gjentatte ganger. Hold vektingen enkel og justerbar til lytteforsøkene gir et datagrunnlag.

Kontroller også at mellomliggende låter får meningsfull spilletid. God A–B og god B–C er ikke nok hvis B avsluttes før hovedpartiet, eller overgangene krever et tredje deck.

Settlengden beregnes fra de valgte utdragene, tempojustering og overlapp. Hele låtlengder skal ikke summeres ukritisk.

## 8. Hørbar forhåndslytting

Forhåndslyttingen skal bruke de faktiske lydfilene og samme overgangsplan som visningen.

Krav:

- Lytt litt før, gjennom hele overgangen og litt etter.
- Sammenlign to forslag med tilsvarende nivå.
- Unngå digital klipping.
- La brukeren høre hvordan måltempo påvirker resultatet.
- Bevar en tydelig forbindelse mellom lyden og anbefalt handling.
- Gjør gamle forhåndslyttinger ugyldige ved endret fil, grid, cue eller overgang.

Ved 124 BPM og fire slag per takt varer 32 takter omtrent 62 sekunder: 32 × 4 × 60 / 124. En hurtigsjekk kan spille et kort utsnitt, men hele overgangen må være tilgjengelig.

Forhåndslytting og live avspilling skal bruke samme overgangsoppskrift og prosessering i appen. Likhet mellom offline- og sanntidsresultatet må verifiseres. En eksport til separat USB-fremføring på XDJ-RX kan gi et annet EQ-, effekt- eller timestretch-resultat, og må ikke fremstilles som identisk uten måling.

En språkmodell kan oversette en beskrivelse til innstillinger og forklare resultatet. BPM, tidskoder og markører må komme fra verifiserbare data og lydanalyse. De skal ikke gjettes fra låttitler.

## 9. Rekordbox-kompatibilitet

### Dokumentert grunnlag

AlphaTheta publiserer et XML-format for deling av spillelister. Formatet har filreferanser, låtdata, TEMPO-elementer for beatgrid og POSITION_MARK-elementer for markører og looper. Det beskriver ikke generelle EQ- eller faderkurver. [5][6]

rekordbox 7.3.0-manualen beskriver fortsatt XML-import og eksport. Den har også en innstilling for å inkludere beatgrid i eksporten. [7]

Separat flyt for rekordbox-kompatibilitet:

1. Brukeren eksporterer eksisterende samlingsdata fra rekordbox når det trengs.
2. Assistenten leser disse og tilgjengelige lokale lydfiler.
3. Assistenten lager en ny fil med valgt spilleliste og godkjente markører.
4. Brukeren importerer dette i rekordbox.
5. rekordbox brukes til den ordinære USB-eksporten.
6. Det eksporterte settet prøves på original XDJ-RX.

XML inneholder filreferanser, ikke selve musikken. Assistenten må kontrollere at filene finnes. En streaminglenke skal aldri registreres som tilgjengelig lokal lyd uten faktisk støttet tilgang.

### Integrasjonsløftet

Det ble ikke funnet en offentlig dokumentert generell plugin-API som denne planen kan bygge på. Produktet foreslås derfor som en egen DJ-app eller Vault-modul med direkte MIDI-/USB-tilkobling til Pioneer-bordet, og en separat adapter for rekordbox-filutveksling.

«Kompatibel med rekordbox» skal gjelde testede versjoner og et dokumentert forløp. Det er ikke et løfte om kontinuerlig automatisk synkronisering.

### Original XDJ-RX

Produsenten beskriver to USB-spillere, to kanaler, bruk av rekordbox-forberedt USB, quantize og beat sync. Den beskriver også bruk som MIDI-kontroller for programvare. [8]

Vi bruker dette som grunnlag for en konservativ profil med to decks. Tilgjengelige cue-plasser og den faktiske cue-importen må kontrolleres på brukerens enhet. RX2- og RX3-egenskaper skal ikke antas.

En cue-plan får ikke spilleren til å utføre automatiske mixerbevegelser ved selvstendig USB-avspilling. I den foreslåtte laptop-løsningen kan appen i stedet utføre overgangen i sin egen programvaremikser.

### Direkte bruk via laptop

Pioneers offisielle MIDI-tabell dokumenterer hendelser fra knapper, joghjul, EQ og fadere samt støttet lysrespons. [9] En eldre offisiell Traktor-guide dokumenterer USB-lyd og to mikseroppsett: programvaremiks eller bruk av den fysiske mikseren. [10] Dette er et teknisk grunnlag, ikke sertifisering av vår app eller dagens Windows-driver.

Foreslått hovedoppsett for Assist:

- Pioneer-bordet kobles til laptopen via USB.
- Appen eier de to avspillingsdekkene og den faktiske avspillingsposisjonen.
- Programvaremikseren håndterer nivå, EQ, tempo og planlagte overganger.
- Master og hodetelefonforhåndslytting får separate utganger.
- Pioneer-kontrollene mappes til de relevante funksjonene i appen.
- Assistentens oversikt vises på laptopen.

I den dokumenterte Windows-rutingen for programvaremiks går master til OUT 1/2 og monitor til OUT 3/4. [10] Dette må kontrolleres med faktisk driver og enhet før bruk.

MIDI-tilbakemeldinger om lys er ikke dokumentasjon på fjernstyring av den selvstendige spillerens avspilling eller den native mikserens verdier. Vi har heller ikke funnet en dokumentert metode for å installere en egen app på XDJ-RX-skjermen. Derfor ligger brukerflaten på laptop i denne planen.

Rekordbox-kompatibiliteten gjelder først bibliotek, spillelister og markører. Samtidig full livekontroll inne i rekordbox og deling av samme MIDI-/lydenhet mellom programmer krever en separat verifisert integrasjon.

### Manuell overtakelse

Fysisk input skal kunne avbryte relevant automatikk. Programmet må beholde det aktuelle hørbare nivået ved avbrudd og bruke myk overtakelse når en fysisk fader eller EQ-knott står et annet sted enn programverdien. Transporthandlinger som play, pause og cue skal ha tydelig umiddelbar prioritet.

Et signal fra assistenten skal ikke lastes eller startes på et deck som allerede er i hørbar bruk. Assist må vise hvilken overgang som er aktivert og når den skal begynne. Ved usikkert grid eller manglende lyd går den tilbake til veiledning.

Rytmisk timing skal styres av den lokale lydmotoren. Modellkall og tyngre analyse kjøres utenfor sanntidsbehandlingen.

## 10. Cue-konflikter og datamodell

Foreslåtte interne objekter:

| Objekt | Innhold |
|---|---|
| Track | Stabil intern ID, kildefil, filhash, metadata og grunnanalyse |
| SetItem | En forekomst av en låt i et konkret sett, valgt start/slutt og tempo |
| Transition | Forbindelsen mellom to forekomster, mal, timing, handlinger og godkjenning |
| Preference | Eksplisitte liker/avviser-signaler med kontekst |
| ExportProfile | Målversjon, utstyr og verifisert markørmapping |
| ExportReceipt | Hvilke data som ble eksportert, konflikter og versjoner |
| SetVersion | Lagret rekkefølge, låste valg og overgangsoppskrifter fra Prepare |
| LiveSession | Valgt settversjon, faktiske playheads, endringer og avspilt historikk |
| ControlMapping | Verifisert kobling mellom fysisk kontroll, apphandling og tilbakemelding |

XML-markører ligger under låten. [6] Derfor må settspesifikke overgangsoppskrifter leve i assistentens egen modell.

Første eksportpolicy:

- Eksporter ett valgt sett om gangen.
- Bevar eksisterende brukerdefinerte markører.
- Bruk ledige eller uttrykkelig valgte plasser.
- Vis konflikt når to sett trenger ulik verdi i samme plass.
- Tilby spilleliste og separat spilleplan hvis cue-konflikten ikke kan løses.
- Ikke lag skjulte lydkopier eller overskriv originaler.

Førsteversjonen bruker ny eksportfil og testimport. Direkte skriving i rekordbox-databasen inngår ikke i denne spesifikasjonen.

## 11. Teknisk oppdeling

### Lokal fil- og analysetjeneste

Tilgang til valgte Windows-mapper, filidentitet, analysejobber og hurtiglager. Behold musikken lokalt som standard. Gjenbruk eksisterende Vault-funksjoner hvis kodegjennomgangen viser at de passer.

### Planlegger

Tar mål og analysert bibliotek som input. Produserer rekkefølge og overgangskandidater. Skiller absolutte krav, for eksempel obligatoriske låter, fra preferanser som kan balanseres.

### Lydmotor

Driver to avspillingsdecks, programvaremiks, monitor og master. Bruker samme overgangsmodell i Prepare og Perform. Enheten mottar lyd fra appen; appen forsøker ikke å fjernstyre de selvstendige USB-spillerne. Forhåndsberegn kandidatene og hold tunge modelljobber utenfor lydtråden.

### Pioneer-adapter

Registrerer MIDI-enhet og lydutganger, leser kontroller og sender bare dokumentert tilbakemelding. Begynn med play/pause, cue, tempo, fadere, EQ og hodetelefon-cue. Utvid med jog og øvrige funksjoner etter en faktisk kontrolltest. Enhet, driver og firmware dokumenteres.

### Brukerflate

Prepare og Perform deler bibliotek og settversjoner. Lagrer manuelle endringer, skiller planlagt og faktisk avspilling og viser konkrete usikkerheter.

### Rekordbox-adapter

Leser og skriver dokumentert utvekslingsformat, bevarer relevant importinformasjon og rapporterer konflikter. Har en eksplisitt liste over verifiserte kombinasjoner av programvare og utstyr.

Bibliotekvalg, desktop-innpakning og lydmotor skal besluttes etter gjennomgang av dagens prosjekt. Denne briefen hevder ikke at en bestemt teknologistakk er kompatibel med den eksisterende koden.

## 12. Første prototype og akseptkriterier

Dette er foreslåtte mål, ikke gjennomførte tester eller dokumentert ytelse.

### A. Bevis direkte tilkobling tidlig

Første test bruker to kjente lokale lydfiler og den faktiske Pioneer-enheten:

1. Registrer modell, firmware, operativsystem, driver, MIDI-port og lydutganger.
2. Bekreft at fysiske play/cue- og faderhandlinger styrer appen.
3. Spill master og monitor separat. Neste låt i hodetelefonene skal ikke lekke til master.
4. Lagre et kort sett i Prepare og åpne akkurat samme plan i Perform.
5. Utfør én enkel overgang etter brukerens aktivering.
6. Avbryt med kontroller på bordet og kontroller at nivåer ikke hopper.
7. Bytt neste låt underveis uten å avbryte den som spiller.
8. Test klipping, timing, lydavbrudd, avbrutt automatikk og oppførsel ved mistet enhet.

Maskinvaretesten kan ikke regnes som gjennomført uten tilgang til den faktiske enheten. En simulert MIDI-test alene er utilstrekkelig.

### B. Bevis rekordbox-utvekslingen

Bruk omtrent ti representative filer i en liten testspilleliste:

- Noen låter som allerede har cues.
- Norske tegn og mellomrom i filstier.
- En fil som har flyttet plass.
- Samme låt brukt i to sett med ulike overgangsbehov.
- Gjentatt eksport av samme sett.

Kontroller rekkefølge, filkobling, cues, beatgrid og tidligere brukerarbeid etter import, USB-eksport og faktisk avspilling på XDJ-RX.

At XML kan leses av en parser er bare første kontroll. Fysisk kompatibilitet må bekreftes på spilleren.

### C. Vurder nytten i egen bruk

Prøv med et representativt utvalg av egne kjente house-låter, inkludert både enkle og vanskelige vokalpartier. Lag et komplett sett og gjennomfør det på eget oppsett.

Vurder:

- Om låtvalg, utvikling og overganger passer Echo Grooves ønskede uttrykk.
- Om forhåndslyttingen gjør det enkelt å velge og forbedre forslag.
- Om det lagrede settet åpnes riktig i Perform og kan endres underveis.
- Om Manual, Guide og Assist gir riktig grad av kontroll.
- Om lyd, monitor, timing og manuell overtakelse fungerer stabilt.
- Om rekordbox-utvekslingen bevarer de nødvendige dataene.
- Om verktøyet gjør forberedelsen og fremføringen enklere enn brukerens vanlige arbeidsmåte.

Registrer hvilke forslag som beholdes, endres eller forkastes, og hvilke friksjoner som merkes. Sammenligning med tilgjengelige verktøy kan brukes hvis det løser et konkret spørsmål.

Videre utvikling styres av resultatene fra egen bruk. Kravene til lydstabilitet og kontroll er de samme selv om verktøyet først er personlig.

## 13. Prioritert byggeplan

| Milepæl | Leveranse | Ferdig når |
|---|---|---|
| M0 | Kartlegg kode, maskinvare og lydtilgang | Gjenbruk, driver og målprofil er dokumentert |
| M1 | Direkte MIDI og lyd via laptop | To spor kan styres fra bordet med separat master og monitor |
| M2 | Prepare til Perform | Et forhåndslaget sett lagres og åpnes live med samme cues og overgangsplan |
| M3 | Guide og én Assist-overgang | Timing, avbrudd og myk manuell overtakelse fungerer |
| M4 | Settbygger og rekordbox-adapter | Varighet, låtvalg, overganger og XML-rundtur er kontrollert |
| M5 | Personlig bruksprøve | Både forhåndslaging og livebruk fungerer med egen musikk og eget utstyr |

Ingen dato eller utviklingstid er lovet. Egen liveavspilling gjør dette til en større utviklingsoppgave enn en ren forberedelsesapp. Et kalenderestimat krever kodegjennomgang og en avklart lydmotor.

Utvidelser prioriteres etter faktisk behov i egen bruk: flere overgangstyper, bedre personlig rangering eller mobilvisning. Flere sjangre og utstyrsprofiler legges til når de trengs. Generell støtte for andre brukere vurderes i en eventuell senere kommersiell fase.

## 14. Personlig bruk først og praktiske hensyn

Første fase er et personlig arbeidsverktøy for Echo Groove. Utviklingsvalg skal gi nytte med egen musikksamling, egne sett og eget oppsett.

Den første installasjonen planlegges for én brukerprofil på Windows, med lokal musikk og lagrede innstillinger for det valgte Pioneer-bordet. Gjenbruk av Groovehouse Vault skal vurderes ut fra hvor mye det forenkler denne arbeidsflyten.

| Forhold som må fungere | Konkret prioritering |
|---|---|
| Forslagene passer musikken | Bruk egne låter og egne tilbakemeldinger |
| Feil grid eller frasering kan korrigeres | Vis usikkerhet og bevar manuelle endringer |
| Preview kan følges opp live | Bruk samme overgangsplan i Prepare og Perform |
| Cue-konflikter håndteres | Egen overgangsmodell og kontrollert eksport |
| Omfanget er gjennomførbart | Bygg én komplett arbeidsflyt for eget oppsett |
| Personlig profil gir variasjon | Gjør retning og preferanser enkle å endre |
| Musikk og innstillinger er tilgjengelige | Lokal lagring og hurtiglager som utgangspunkt |
| Lydflyten er stabil | Lett sanntidsmotor og konkret test på egen maskinvare |
| Manuell overtakelse fungerer | Kontrollert avbrudd og myk overtakelse |
| Rekordbox-utvekslingen er forståelig | Dokumenter hva som flyttes og hva som skjer i egen app |

Kommersialisering er en mulig senere fase. Den vurderes dersom verktøyet fungerer godt i egen bruk og brukeren ønsker å ta det videre. Pris, betalingsflyt, kunderekruttering, investorarbeid og bred utstyrsstøtte inngår ikke i den aktive leveransen.

## 15. Prioritering for den personlige versjonen

| Prioritet | Innhold |
|---|---|
| Kjerne | Prepare og Perform med samme lagrede sett, cues og overgangsplan |
| Kjerne | Faktisk forhåndslytting og mulighet til å forbedre forslag |
| Kjerne | Livebruk med Pioneer via laptop, separat monitor og manuell kontroll |
| Kjerne | Manual, Guide og en aktivert Assist-overgang |
| Kjerne | Rekordbox-import og eksport tilpasset egen arbeidsflyt |
| Kjerne | Enkel, gjennomarbeidet brukerflate med engelske kontroller |
| Videre etter behov | Flere overgangstyper, bedre personlige forslag og annen funksjonalitet som hjelper egen bruk |
| Senere mulighet | Produktpakking og kommersialisering dersom brukeren velger dette |

Suksess vurderes ut fra om Echo Groove vil bruke verktøyet til egne sett og fremføringer, og om det fungerer stabilt på eget oppsett. Det er dette som styrer den nåværende byggeplanen.

Anbefaling: **Bygg en sammenhengende personlig Prepare–Perform-versjon og forbedre den gjennom reell bruk.**

## 16. Brief til utviklingsagent

Bruk denne seksjonen som arbeidsordre når riktig repository og lokale lydfiler er tilgjengelige:

**Styrende krav: Bygg først for Echo Grooves egen bruk. Behold hele den avtalte Prepare–Perform-flyten. Kommersialisering er en separat senere beslutning.**

1. Les gjeldende prosjektinstruksjoner og kartlegg bibliotek, avspilling, analyse og eksport.
2. Behold både Prepare og Perform. Brukeren har valgt livebruk med Pioneer via laptop i tillegg til forhåndslaging.
3. Verifiser modell, driver, firmware og USB-/MIDI-tilgang før kompatibilitet erklæres.
4. Implementer eller gjenbruk en to-decks lydmotor med separat master og hodetelefon-cue.
5. Lag en verifisert kontrollmapping for Pioneer-profilen. Ikke anta fjernstyring av native standalone-avspilling.
6. Modeller lagrede sett og liveøkter separat, og gjenbruk samme overgangsoppskrift i begge.
7. Implementer én lang og én kort overgangsmal, faktisk forhåndslytting og lagring.
8. Åpne et lagret sett live. Bevar muligheten til å endre neste låt og avvike fra planen.
9. Legg til Manual, Guide og en eksplisitt aktivert Assist-overgang.
10. Verifiser myk manuell overtakelse, monitorisolasjon, timing og lydstabilitet.
11. Bevar rekordbox XML-import/-eksport og eksisterende cues; test separat rundtur.
12. Bruk engelske kontroller og enkel navigasjon. Vis status og konkrete usikkerheter.
13. Rapporter faktisk implementering, kjørte tester og utestet maskinvare tydelig.
14. Utsett bred maskinvarestøtte, avanserte stems og ubegrenset automatikk til den sammenhengende flyten er stabil.

## 17. Kilder og dokumentasjonsgrenser

Primærkilder åpnet og vurdert 15. desember 2026:

1. [rekordbox – Feature overview](https://rekordbox.com/en/feature/overview/)
2. [Mixed In Key Pro – offisiell produktbeskrivelse](https://mixedinkey.com/pro/)
3. [DJ.Studio – offisiell produktbeskrivelse](https://dj.studio/)
4. [DJ.Studio – Export Mix To Rekordbox](https://help.dj.studio/en/articles/8842722-export-mix-to-rekordbox)
5. [rekordbox for Developers](https://rekordbox.com/en/support/developer/)
6. [rekordbox XML-format](https://cdn.rekordbox.com/files/20200410160904/xml_format_list.pdf)
7. [rekordbox 7.3.0 – Instruction Manual](https://cdn.rekordbox.com/files/20261125175011/rekordbox7.3.0_manual_EN.pdf)
8. [Pioneer DJ – original XDJ-RX](https://www.pioneerdj.com/en/product/all-in-one-dj-systems/xdj-rx/)
9. [XDJ-RX – MIDI messages v2.21](https://downloads.support.alphatheta.com/software_info/all-in-one-dj-systems/XDJ-RX/XDJ-RX_List_of_MIDI_Message_E_Ver221.pdf)
10. [XDJ-RX – offisiell Traktor-integrasjonsguide](https://downloads.support.alphatheta.com/midi-mapping/all-in-one-dj-systems/XDJ-RX/XDJ-RX_TRAKTOR2_Import_Guide_E.pdf)

Dokumentasjonen viser et teknisk utgangspunkt. Den erstatter ikke kodegjennomgang, lydmålinger, praktiske programtester eller test på brukerens egen spiller. Arkitektur, funksjonsprioritering og akseptmål i denne briefen er forslag som skal vurderes gjennom egen bruk. Brukerens prioritering av personlig verktøy før kommersialisering er styrende.
