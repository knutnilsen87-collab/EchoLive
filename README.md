# EchoLive

Echo Grooves personlige DJ-app for Windows: bibliotek, analyse, AutoSet, forberedelse av sett og fremføring med XDJ-RX. Prosjektdokumentene bruker arbeidstittelen **ECHO SET AI**. Grensesnittet er på engelsk, dokumentene på norsk.

Status per område, inkludert hva som er simulert, programvaretestet og fysisk verifisert: [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md). Neste steg: [docs/NEXT_SESSION.md](docs/NEXT_SESSION.md).

## Kom i gang (Windows 10/11 x64)

Krever Node.js 22.13 eller nyere.

| Skript | Hva det gjør |
|---|---|
| `START-ECHOLIVE.cmd` | Installerer avhengigheter ved første kjøring, bygger ved behov og starter appen. `-Dev` gir utviklingsserver på 127.0.0.1, `-Packaged` starter den pakkede appen. |
| `VERIFY-ECHOLIVE.ps1` | Typecheck, lint, enhetstester, bygg og e2e-arbeidsflyt. `-Packaged` tester også `dist\win-unpacked`, `-SkipE2E` hopper over e2e. |
| `BUILD-ECHOLIVE.ps1` | Lager `dist\EchoLive-Setup-<versjon>.exe` (per bruker, x64) og viser SHA-256 og signaturstatus. Installeren er **ikke signert**. |

npm-skript: `dev`, `build`, `test`, `test:e2e`, `lint`, `typecheck`, `verify`, `package`, `dist`.

## Data og sikkerhet

- Datamappe: `F:\EchoLive_Data` hvis disken finnes, ellers `%LOCALAPPDATA%\EchoLive`. Kan overstyres med `ECHOLIVE_DATA_DIR` eller fra Settings.
- Musikk leses bare. EchoLive endrer, flytter, omdøper eller sletter aldri kildefiler. En frakoblet disk merker spor som offline og sletter ingenting.
- Musikk, databaser, opptak, analysebuffer og private eksporter holdes utenfor Git (se `.gitignore`).
- Ingenting starter automatisk i Perform. Assist må aktiveres eksplisitt, og TAKE OVER avbryter automasjon uten nivåhopp.
- Det sendes ingen udokumenterte MIDI-meldinger. XDJ-RX2/RX3 er ikke antatt kompatible.

## Arbeidsflyt

1. **Library**: Legg til musikkmappen. Spor analyseres i bakgrunnen (BPM, toneart, nivå og beatgrid, med kilde og konfidens).
2. **AutoSet**: Velg modus og lengde, lås spor og generer tre alternativer. Lagre settet.
3. **Prepare**: Juster rekkefølge og overganger, lytt på overgangene og lagre en ny versjon.
4. **Perform**: Åpne samme settversjon. Bruk to decker, Cheat Deck, Artist Mode og TAKE OVER. Avvik logges i en egen liveøkt.

## Dokumenter

- [Implementeringsstatus](docs/IMPLEMENTATION_STATUS.md)
- [Groovehouse Vault – inspeksjon og integrasjonsforslag](docs/GROOVEHOUSE_VAULT.md)
- [Prosjektbeskrivelse og milepæler](docs/ECHO_SET_AI_Prosjektbeskrivelse.md)
- [Cheat Deck, Artist Mode og testlogg](docs/ECHO_SET_AI_Cheat_Deck.md)
- [Produkt- og byggebrief](docs/ECHO_SET_AI_Produkt_og_byggebrief_v1.md)
- [Produktbeskrivelse](docs/ECHO_SET_AI_Produktbeskrivelse.md)
- [Bibliotek og avgrensninger (første prototype)](docs/Bibliotek.md)
- Original design-TSX bevart i `docs/design-reference/` med SHA-256.

## Første prototype

[EchoLive-AutoSet.html](EchoLive-AutoSet.html) er den første nettleserprototypen. Den er beholdt som referanse.
