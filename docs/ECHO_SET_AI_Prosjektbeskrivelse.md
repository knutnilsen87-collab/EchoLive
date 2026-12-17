# ECHO SET AI – prosjektbeskrivelse

**Personlig DJ-assistent for Echo Groove**  
Dato: 17. desember 2026  
Dokumentversjon: 1.0  
Fase: Planlegging og spesifikasjon

## 1. Sammendrag

ECHO SET AI er et prosjekt for å utvikle et personlig DJ-verktøy som samler forberedelse, forhåndslytting og live miksing i én arbeidsflyt. Verktøyet skal hjelpe Echo Groove med å velge låter, bygge sammenhengende sett og lage overganger som passer egen musikalsk stil.

Løsningen skal ha to hovedmoduser: **Prepare**, der sett og overganger planlegges og prøvelyttes, og **Perform**, der det samme settet åpnes for livebruk med Pioneer-bordet koblet til en Windows-laptop. Brukeren skal kunne velge mellom manuell miksing, veiledning og aktivering av en assistert overgang.

Personlig nytte er prosjektets første prioritet. Utviklingen skal styres av egen musikksamling, eget utstyr og erfaringer fra faktisk bruk. En eventuell kommersialisering vurderes senere.

Beskrivelsen konkretiserer den gjeldende [byggebriefen, versjon 1.2](ECHO_SET_AI_Produkt_og_byggebrief_v1.md) og [produktbeskrivelsen, versjon 1.1](ECHO_SET_AI_Produktbeskrivelse.md).

## 2. Bakgrunn og behov

Prosjektet skal gjøre veien fra musikksamling til et godt sett enklere. Låtvalg, rekkefølge, innslagspunkter og overgangslengde må fungere sammen og uttrykke Echo Grooves egen stil. Brukeren skal kunne høre forslag, beholde gode kombinasjoner og ta forberedelsene videre til livebruk, med frihet til å endre retning.

Utgangspunktet for den personlige profilen er deep, soulful og tech house, ofte rundt 122–126 BPM, med tydelig groove, mørkere stemning og plass til vokal og harmonisk innhold. Profilen skal kunne endres fra sett til sett.

## 3. Formål og mål

**Hovedmålet er å utvikle et verktøy Echo Groove faktisk ønsker å bruke til egne DJ-sett, både under forberedelse og fremføring.**

Prosjektet skal:

- Gjøre det enklere å finne gode låtrekkefølger og overganger.
- Gi hørbare forslag som brukeren kan vurdere og forbedre.
- Bevare sett, cue-punkter og overgangsplaner mellom Prepare og Perform.
- Gi praktisk hjelp under livebruk, med tydelig manuell kontroll.
- Passe inn i egen rekordbox-arbeidsflyt gjennom import og eksport.
- Fungere stabilt på eget oppsett, med en enkel og gjennomarbeidet brukerflate.

Brukerens lytting og egne valg avgjør om de musikalske forslagene fungerer.

## 4. Bruker og første bruksområde

Første bruker er Echo Groove. Den første versjonen planlegges for én personlig brukerprofil, lokale musikkfiler og en Windows-laptop. Original Pioneer XDJ-RX er valgt som foreløpig referanseutstyr ut fra tidligere opplysninger.

Verktøyet skal kunne brukes hjemme til planlegging og øving, og deretter til live fremføring med bordet tilkoblet. Eksakt modell, driver, firmware og rekordbox-versjon kontrolleres i den første tekniske fasen.

## 5. Planlagt funksjonalitet

### Prepare – forhåndslaging av sett

Brukeren skal kunne velge musikk fra biblioteket og angi ønsket varighet, stemning, tempo og energiforløp. Åpningslåt, avslutningslåt og låter som må være med, skal kunne låses.

Assistenten foreslår rekkefølge og overganger. Brukeren kan høre overgangene, sammenligne alternativer, flytte startpunkter og velge hvor lenge låtene skal overlappe. Gode kombinasjoner lagres sammen med settet.

Et sett skal kunne lagres i flere versjoner. Forberedelsen skal fungere på laptop uten tilkoblet DJ-utstyr.

### Perform – livebruk med Pioneer via laptop

Et lagret sett åpnes direkte i Perform med de samme låtene, cue-punktene og overgangsplanene. Oversikten viser nåværende låt, neste låt, kommende overgang og beregnet gjenværende spilletid.

Pioneer-bordets kontroller skal knyttes til appens avspilling og miksing. Laptopen kjører lydmotoren og viser assistentens informasjon. Separat forhåndslytting i hodetelefoner inngår i måloppsettet.

Brukeren skal kunne bytte neste låt, forlenge et parti eller starte en fri økt. Nye forslag beregnes for fortsettelsen. Den lagrede originalplanen beholdes, mens faktisk fremføring registreres som en egen økt.

### Tre nivåer av hjelp

| Modus | Brukerens kontroll og assistentens oppgave |
|---|---|
| **Manual** | Brukeren styrer miksingen. Appen håndterer avspilling og oversikt. |
| **Guide** | Assistenten foreslår neste låt og overgangspunkter. Brukeren utfører miksingen. |
| **Assist** | Brukeren aktiverer en bestemt overgang. Appens lydmotor utfører den planlagte timingen, nivåjusteringen og EQ-behandlingen. |

Manuell overtakelse skal være tydelig og kontrollert. Når fysiske fadere og programverdier står ulikt, må overtakelsen håndteres slik at lydnivået ikke hopper. En avbrutt automasjon skal kreve ny aktivering før den kan fortsette.

## 6. Musikalsk analyse og overgangsplanlegging

Planleggingen skal ta hensyn til tempo, beatgrid, musikalske fraser, tonalitet, vokalaktivitet og energi i de partiene som faktisk skal overlappe. Usikre analyser skal kunne korrigeres manuelt.

Første versjon av overgangsmotoren bør støtte en lang blanding og en kortere overgang. Hvert forslag skal beskrive innslagspunkt, utgangsparti, overgangslengde, avspillingstempo og eventuelt bassbytte.

Settet må vurderes som en helhet. En låt skal få meningsfull spilletid mellom inngang og utgang, og overgangene må være gjennomførbare med to decks. Beregnet settlengde skal ta hensyn til valgte utdrag, tempo og overlapp.

Språkbaserte ønsker kan brukes til å angi retning, for eksempel «mer driv» eller «mørkere stemning». Tidskoder og rytmisk gjennomføring skal komme fra analysedata og lydmotoren.

## 7. Teknisk retning og integrasjoner

Løsningen planlegges som en egen Windows-app med lokal filtilgang, analyse, to avspillingsdecks og en egen lydmotor. Dette er den første tekniske formen på DJ-assistenten. Prepare og Perform skal bruke samme settdata og overgangsmodell, slik at planleggingen kan gjenbrukes i fremføringen. Manuelle korreksjoner skal bevares, og endringer som påvirker en overgang, skal markere tidligere forhåndslytting som utdatert.

Pioneer-tilkoblingen skal utvikles og testes gjennom USB, MIDI-kontroller og lydutganger. I det planlagte Assist-oppsettet utfører appens lydmotor nivå- og EQ-endringer, mens bordet brukes til kontroll og lydtilkobling. Den konkrete fordelingen mellom programvare og fysisk mixer må bekreftes på utstyret. Appen skal kjenne faktisk avspillingsposisjon i sine egne decks. Tunge analyseoppgaver skal kjøres utenfor den tidskritiske lydbehandlingen.

Rekordbox-kompatibiliteten planlegges gjennom import og eksport av bibliotekdata, spillelister og kompatible cue-punkter via XML. Dette er en egen flyt ved siden av liveavspillingen i appen. Overføring av data og bevaring av eksisterende cues skal testes på brukerens versjon. Overgangsautomasjonen tilhører ECHO SET AI; XML-utvekslingen skal ikke beskrives som overføring av hele appens mikseforløp eller som styring av rekordbox under avspilling.

Groovehouse Vault vurderes som grunnlag for gjenbruk av bibliotek, spillelister og annen eksisterende funksjonalitet. Hvilke deler som passer, avklares gjennom kodegjennomgang.

## 8. Brukeropplevelse og design

Brukerflaten skal gi rask tilgang til musikk, overganger og viktige valg. Prepare skal støtte konsentrert planlegging, mens Perform skal prioritere informasjon som er nødvendig mens brukeren spiller.

Designretningen er mørk og ryddig, med tydelige bølgeformer, diskret dybde og glassflater. Lesbarhet og raske handlinger er viktigere enn dekorasjon. Kontroller, statuser og hjelpetekster skal være på engelsk.

Musikk, innstillinger og lagrede sett skal som utgangspunkt oppbevares lokalt. Kjente gode overganger og manuelle korreksjoner skal kunne gjenbrukes.

## 9. Leveranser i den første personlige versjonen

Den første komplette leveransen skal omfatte:

- En kjørbar app for egen Windows-laptop.
- Prepare med settplanlegging, hørbar overgangslytting og lagring.
- Perform med samme lagrede sett, to decks og separat hodetelefonmonitor.
- Manual, Guide og en aktivert Assist-overgang.
- Verifisert kontrollmapping for det valgte Pioneer-oppsettet.
- Rekordbox-import og eksport med håndtering av cue-konflikter.
- Lagrede personlige innstillinger og en kort veiledning for oppstart og bruk.

Leveransen skal dokumentere hvilke funksjoner og utstyrskombinasjoner som faktisk er testet.

## 10. Gjennomføring og milepæler

| Milepæl | Leveranse | Ferdig når |
|---|---|---|
| **M0** | Teknisk kartlegging | Kode som kan gjenbrukes, lydtilgang og faktisk maskinvareoppsett er dokumentert. |
| **M1** | Direkte lyd og kontroll | To kjente spor kan spilles og styres fra Pioneer-bordet, med separat master og monitor. |
| **M2** | Prepare til Perform | Et kort sett kan planlegges, prøvelyttes, lagres og åpnes live med samme overgangsdata. |
| **M3** | Veiledning og Assist | Én valgt overgang utføres etter aktivering, og manuell overtakelse fungerer kontrollert. |
| **M4** | Settbygger og rekordbox-utveksling | Et helt sett kan bygges og relevante data kan overføres med kontrollert cue-bevaring. |
| **M5** | Personlig bruksprøve | Forberedelse og fremføring fungerer med egen musikk på eget oppsett. |

Milepælene beskriver rekkefølgen på arbeidet. Datoer og utviklingsestimat fastsettes etter den tekniske kartleggingen, når gjenbruk og nødvendig lydarbeid er kjent.

## 11. Suksesskriterier og kvalitet

Prosjektet skal vurderes gjennom reell bruk. Den personlige versjonen er klar til å tas videre når:

1. Låtvalg og overganger gir et uttrykk brukeren ønsker å spille.
2. Forhåndslyttingen gjør det enkelt å vurdere og korrigere forslag.
3. Lagrede sett, cues og overgangsplaner åpnes riktig i live-modus.
4. Bytte av neste låt og avvik fra planen fungerer underveis.
5. Et komplett testsett kan spilles på valgt oppsett uten krasj eller hørbare lydavbrudd, med fungerende master, hodetelefonmonitor, timing og manuell overtakelse.
6. Rekordbox-utveksling bevarer nødvendige data og viser eventuelle konflikter.
7. Verktøyet oppleves enklere og mer nyttig enn brukerens vanlige arbeidsmåte.

Lydstabilitet skal testes med faktisk utstyr. Spesielt skal det kontrolleres at forhåndslytting ikke lekker til master, at overtakelse ikke gir uventede nivåhopp, og at analysearbeid ikke forstyrrer avspillingen. Dette er planlagte kontroller, ikke rapporterte testresultater.

## 12. Forutsetninger og videre utvikling

Utviklingen trenger tilgang til valgt repository, et representativt utvalg lokale musikkfiler, den aktuelle Windows-laptopen og Pioneer-bordet. En eksport fra brukerens rekordbox-bibliotek trengs for å kontrollere datautvekslingen.

Eksisterende funksjonalitet i Groovehouse Vault, drivertilgang og lydruting må undersøkes før endelig teknologistakk og omfang fastsettes. Ressursbehov og eventuelle programvarekostnader avklares i kartleggingen.

Videre utvikling prioriteres etter egen bruk. Kommersialisering kan vurderes senere dersom brukeren ønsker det.

## 13. Prosjektstatus og første konkrete mål

Det dokumenterte grunnlaget består av konsept, produktbeskrivelse og byggebrief. Implementering, kodegjennomgang av Groovehouse Vault og faktisk maskinvaretest er ikke dokumentert i dette grunnlaget.

**Første konkrete mål er å lage et kort sett med to–tre egne låter i Prepare, høre og lagre overgangene, åpne det samme settet i Perform og spille fra Pioneer-bordet via laptop, med én fungerende Assist-overgang og kontrollert manuell overtakelse.**
