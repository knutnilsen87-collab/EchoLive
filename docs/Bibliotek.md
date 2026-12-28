# EchoLive — bibliotek og AutoSet

## Tilgjengelig i HTML-prototypen

Åpne EchoLive-AutoSet.html lokalt. Hver ny import erstatter økten. Data behandles i nettleseren. Eksporter før du bytter kilde eller lukker vinduet.

- Music folder og Audio files bruker nettleserens varighet og spiller enkeltspor. Skriv inn BPM selv. Nettleserens formatstøtte avgjør hvilke filer som kan leses.
- Import rekordbox XML bruker COLLECTION med TotalTime og lokale filstier. Den leser tilgjengelige BPM, toneart, artist og sjanger. Identiske stier slås sammen. Lydfiler åpnes ikke fra XML. Sjekk stiene på egen maskin.
- Valgt mappe og søk avgrenser utvalget. Fjern filteret hvis en obligatorisk låt faller utenfor.
- Velg minutter og anslått overlapp. Smooth søker jevnt tempo, Build stigende tempo og Peak en topp før avslutningen. Samme toneart får en liten fordel. Ny generering varierer rangeringen. Forslag kan bli like. Manglende BPM gir nøytral verdi.
- Tiden er summen av fulle spor minus overlapp begrenset til 40 prosent av hvert nabospor. Obligatoriske spor prioriteres foran varighet. Visningen anslår tid uten tempoendring. Kontroller faktisk miks ved lytting.
- Perform viser en kjøreplan. JSON lagrer en kopi for videre utvikling. Gjenåpning av JSON gjenstår. M3U8 fra XML inneholder filstier i rekkefølge. Cue-punkter og automasjon følger ikke med. Hold eksportene lokale.

## Anbefalt organisering for neste versjon

Bruk én katalog med stabil låt-ID. Skill selve filen, innspillingen, versjonen og forekomsten i et sett. Samme master kan være med i mange sett uten lydkopier. En ny master skal ikke bytte ut lyd i et ferdig sett automatisk.

| Område | Hva DJ-en finner |
|---|---|
| Inbox | Nye filer fra Reason, uavspilte versjoner og låter som trenger kontroll |
| Library | Alle spor, egne produksjoner, favoritter, fritekst og kombinerbare filtre |
| Smart crates | Lagrede regler som Ready for DJ + Dark + 122–126 BPM |
| Connections | Godkjente låtpar med retning, cue, bassbytte og notater |
| Sets | Utkast, øvingsversjoner, låste spilleversjoner og arkiv |
| Shows | Arrangement, spilletid, valgt versjon, reservevalg og faktisk historikk |
| Maintenance | Manglende filer, mulige duplikater, feil grid og endrede mastere |

## Prioritert arbeid

- [ ] Les valgte mapper uten å flytte originaler. Oppdater kun endrede filer. Skill frakoblet disk fra slettet fil.
- [ ] Lagre katalog og relative stier lokalt. Bruk hash for identiske filer og bekreftelse ved tvetydig gjenkobling.
- [ ] Koble til Groovehouse Vault etter kodegjennomgang. Bevar manuelle metadata og versjoner. Støtt smarte samlinger med inkluder og ekskluder.
- [ ] Gi AutoSet separate valg for obligatorisk, åpning, avslutning og utelatt. Bruk reell energi, vokal, fraser og tidligere godkjente overganger når analysen finnes.
- [ ] Lagre og gjenåpne settversjoner. Sjekk filer, godkjente cues og reservevalg før Perform. Behold liveendringer separat.
- [ ] Eksporter ny rekordbox XML med konfliktrapport. Test med eget bibliotek og XDJ-RX.

Hold kode i Git og privat innhold utenfor repoet. Foreslått lokal datamappe er F:\EchoLive_Data med Library, Sets, Shows, Exports, Backups og Cache. Behold musikk der den ligger. Sikkerhetskopier katalog, sett og manuelle endringer. Hold en separat kopi av originalmusikken. Cache kan bygges på nytt.

## Sjanger

- BY GENRE i Library grupperer låtene med en overskrift per sjanger. Låter uten sjanger står sist.
- Sjanger fra filens tagger, rekordbox eller brukeren beholdes alltid. Bare låter uten sjanger analyseres.
- Gjettingen lagres i EchoLives database (`genre_source = 'estimated'`), aldri i musikkfilene. Stiplet ramme betyr gjettet, og «?» betyr usikker.
- THAT IS RIGHT, et forslag eller egen tekst i Track DNA gjør sjangeren til brukerens egen. Den endres da ikke av ny analyse.
- Modellen kjenner 400 Discogs-stiler. Afro House, Amapiano og Melodic House finnes ikke blant dem og må settes for hånd.
- Grensene i `genre.ts` er satt etter å ha sett på 35 egne låter, men er ikke målt mot fasit. Én låt tar omtrent et halvt minutt. Modell og lisens: `assets/genre/README.md`.
