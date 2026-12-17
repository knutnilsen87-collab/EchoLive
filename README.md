# EchoLive

Echo Grooves personlige DJ-assistent. Prosjektdokumentene bruker arbeidstittelen **ECHO SET AI**. EchoLive er det selvstendige repoet. Mulig gjenbruk fra Groovehouse Vault vurderes etter kodegjennomgang.

**Første prototype** · Åpne [EchoLive-AutoSet.html](EchoLive-AutoSet.html) lokalt i en nettleser. Velg rekordbox XML eller lokale lydfiler. Filtrer, merk obligatoriske låter og velg Generate sets. [Bibliotek og avgrensninger](docs/Bibliotek.md). Windows-lydmotor og XDJ-RX gjenstår.

## Arbeidsflyt

1. **Prepare** — Velg tre lokale spor, lytt til to overganger og lagre settet.
2. **Perform** — Åpne samme sett på Windows-laptopen med XDJ-RX koblet til via USB.
3. **Artist Mode** — Forleng et parti med BUY TIME, aktiver en overgang og bruk TAKE OVER uten nivåhopp.

## Dokumenter

- [Prosjektbeskrivelse og milepæler](docs/ECHO_SET_AI_Prosjektbeskrivelse.md)
- [Cheat Deck, Artist Mode og testlogg](docs/ECHO_SET_AI_Cheat_Deck.md)
- [Produkt- og byggebrief](docs/ECHO_SET_AI_Produkt_og_byggebrief_v1.md)
- [Produktbeskrivelse](docs/ECHO_SET_AI_Produktbeskrivelse.md)

## Lokal kopi

Kjør i PowerShell med Git installert og tilgang til det private repoet. Målmappen må være tom eller ny.

```powershell
git clone https://github.com/knutnilsen87-collab/EchoLive.git "F:\prosjekter_MAIN\EchoLive"
git -C "F:\prosjekter_MAIN\EchoLive" status --short --branch
```

## Første tekniske prøve

Kartlegg Windows-versjon, driver, firmware, MIDI og lydutganger. Test to lokale spor med separat master og hodetelefoner. Dokumenter hva som faktisk høres og hvilke fysiske kontroller som virker. Oppbevar private opptak og rekordbox-eksporter utenfor versjonskontroll.
