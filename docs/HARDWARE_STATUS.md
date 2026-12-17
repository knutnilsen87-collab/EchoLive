# Maskinvarestatus – Pioneer XDJ-RX (original)

Sist oppdatert: 2026-12-17 · EchoLive 0.2.0 · gren `feature/echolive-pioneer-v0.2.0`

Verifikasjonsnivåene holdes atskilt:

- **Simulert**: automatiske tester med falske MIDI-meldinger eller falsk Web MIDI.
- **Programvaretestet**: kjørt i den ekte appen på denne maskinen, uten at noen rørte kontrolleren.
- **Fysisk verifisert**: en person har brukt kontrollen på XDJ-RX og bekreftet resultatet.

## 1. MIDI-tillatelsesfeilen (løst)

**Symptom (0.1.0):** `NotAllowedError: Permission to use Web MIDI API was not granted.` → «MIDI in: none / MIDI out: none».

**Eksakt årsak:** I Electron 45.8.1 / Chromium 156.0.8078.157 sendes `navigator.requestMIDIAccess({ sysex: false })` til `session.setPermissionRequestHandler` med tillatelsesnavnet **`midiSysex`**, ikke `midi`. Chromium ruter nå all Web MIDI-tilgang gjennom SysEx-forespørselen. Navnet `midi` brukes bare i *sjekk*-handleren. 0.1.0 tillot kun `midi` i forespørselshandleren og avslo derfor. Samtidig svarte `navigator.permissions.query({ name: 'midi' })` «granted», fordi sjekk-handleren godtok `midi`. Det gjorde feilen forvirrende.

**Slik ble det påvist (programvaretestet på denne maskinen):** En minimal Electron 45.8.1-sele logget alle sjekker og forespørsler:

| Variant | Forespørsel mottatt | Resultat |
|---|---|---|
| Handler som i 0.1.0 (kun `midi`) | `midiSysex` | `NotAllowedError` |
| `midiSysex` tillatt i forespørsel, `midi` i sjekk | `midiSysex` | Tilgang gitt, 5 inn / 5 ut, inkl. `PIONEER XDJ-RX MIDI` |
| Ingen handlere (Electron-standard) | – | Tilgang gitt |

Andre registrerte fakta: sikker kontekst = ja (`file://`), API tilgjengelig = ja, brukeraktivering kreves ikke, standard-sesjonen brukes, `webContents` id 1. Utviklings- og pakket bygg oppfører seg likt; begge er bekreftet i e2e.

**Løsning:** `src/main/permission-policy.ts` (ren funksjon) og `src/main/permissions.ts`:

- `midiSysex` og `midi` innvilges bare til EchoLives hovedvindu, i hovedrammen, fra den pakkede `renderer/index.html` eller (kun i utviklingsbygg) fra dev-serverens origin.
- Sjekk-handleren svarer fortsatt `false` på `midiSysex`.
- Kamera nektes. WebHID, WebUSB og Web Serial nektes. Eksterne origins og andre filer nektes.
- Hver avgjørelse logges lokalt til `<datamappe>\Logs\permissions-ÅÅÅÅ-MM-DD.jsonl`. Stier reduseres til origin.

**SysEx:** Hovedprosessen kan ikke skille `sysex:true` fra `sysex:false`; begge kommer som `midiSysex`. EchoLive ber derfor bare om `sysex:false` og sender aldri MIDI. Sikkerheten ligger i at rendereren er egen, signert-fri men lokal kode med contextIsolation, sandbox og CSP. Websikkerhet og contextIsolation er ikke slått av.

**Status:** Programvaretestet i både dev-bygg og pakket 0.2.0. Kun `midiSysex` innvilges, og en MIDI-tilgang er registrert i tillatelsesloggen.

## 2. Hva Windows og EchoLive ser

| Lag | Funn | Nivå |
|---|---|---|
| USB | XDJ-RX til stede, status OK (VID_08E4 PID_01A4) | Programvaretestet (PnP) |
| Driver | `PIONEER XDJ-RX`, leverandør pioneer, versjon 1.300.0.0 | Programvaretestet (Win32_PnPSignedDriver) |
| MIDI | Inngang og utgang `PIONEER XDJ-RX MIDI` synlige og «connected» i EchoLive 0.2.0 | Programvaretestet |
| Lyd – avspilling | Windows-endepunkt **«Linje (PIONEER XDJ-RX)»**, *Render* (avspilling), aktivt, delt modus 2 kanaler / 44 100 Hz / 16 bit | Programvaretestet (registeret) |
| Lyd – opptak | Ingen aktiv opptaksenhet fra XDJ-RX | Programvaretestet |
| ASIO | `XDJ-RX ASIO Driver` (32-bit) og `XDJ-RX ASIO 64 bit Driver` registrert | Programvaretestet (registeret) |

Retting av tidligere dokumentasjon: 0.1.0-notatene sa at «Linje (PIONEER XDJ-RX)» var en linjeinngang, og at ASIO-driveren ikke var installert. Begge deler stemmer ikke med registeret: endepunktet ligger under *Render*, og ASIO-driveren er registrert.

USB-gjenkjenning, MIDI-tilgjengelighet og lydgrensesnitt er tre forskjellige ting og rapporteres hver for seg i appen.

## 3. Ikke fysisk verifisert ennå

- At XDJ-RX faktisk sender MIDI når kontroller beveges. Ingen meldinger er mottatt i automatiske kjøringer, fordi ingen rørte kontrolleren.
- Hvilken driftsmodus XDJ-RX må stå i for å sende MIDI. Se brukerhåndboka, kapitlet «Operating DJ software by MIDI».
- Hvilke mikserkontroller som sender MIDI og hvilke som bare er maskinvare.
- At lyd fra EchoLive høres via «Linje (PIONEER XDJ-RX)», og på hvilken mikserkanal.
- Hodetelefon-isolasjon.
- Ingen kartlegging er LEARNED eller VERIFIED.

## 4. Kort fysisk testsekvens (ca. 5 minutter)

Forutsetning: EchoLive 0.2.0 kjører, XDJ-RX er tilkoblet og slått på, volumet er skrudd ned.

1. **Settings → Controller.** Kontroller at kortet viser «MIDI connected — PIONEER XDJ-RX MIDI».
2. Trykk **PLAY/PAUSE på venstre deck**. Se i **MIDI MONITOR** at det dukker opp en linje. Trykk **COPY REPORT** og lim inn i chatten.
3. Beveg **kanalfader 1**, **crossfaderen** og **browse-hjulet**. Lim inn rapporten igjen. Da ser vi om mikseren sender MIDI i gjeldende modus.
4. Hvis ingenting kommer: sett XDJ-RX i MIDI-kontrollermodus ifølge håndboka og trykk **RECONNECT**.
5. **Settings → MIDI Mapping:** velg «Deck A Play/Pause» → **LEARN** → trykk knappen → **CONFIRM & SAVE** → **TEST** → trykk igjen → **IT WORKED — VERIFY**.
6. **Settings → Audio Routing:** velg «Linje (PIONEER XDJ-RX)» som master → **ENABLE AUDIO** → **TEST MASTER** (−30 dBFS). Bekreft om du hører tonen, og på hvilken kanal på XDJ-RX.
