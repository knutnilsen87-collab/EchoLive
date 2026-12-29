# Groovehouse Vault – lesebeskyttet inspeksjon

Dato: 2026-12-17. Status: **inspisert (kun lesing), integrasjon NOT STARTED.**
Ingen filer i Vault ble endret, og ingen tjenester ble startet. `.env`, `groovehouse.local.json` og andre lokale konfigurasjonsfiler ble ikke lest.

## Hva som er hva
| Kandidat | Konklusjon |
|---|---|
| `GroovehousePlayer` (søstermappe til EchoLive) | **Dette er Groovehouse Vault**: privat lytterom og arkiv for Groovehouse Records (pnpm-monorepo med `apps/web`, `apps/server`, `packages/ingest`, `packages/shared`). |
| `EchoVault` | Et annet prosjekt: B2B-lisensmarkedsplass (Next.js og Stripe). Ikke relevant for EchoLive. |

## Datamodell (observert)
- `media/index.json`: `{ schema: 1, updatedAt, assets[] }`, med **348 oppføringer**. Hver oppføring har `kind`, `slug`, `title`, `variant`, `version` og en peker til `manifest`.
- Per versjon: `media/<slug>/<variant>/v<nnnn>/` med `manifest.json`, `analysis.json`, `master.flac`, `preview.m4a`, HLS-strøm, cover og `stems.json`.
- `manifest.json` har blant annet:
  - `title`, `artist`, `album`, `durationMs`, `sampleRate`, `channels` og `sourceFormat`
  - `bpm` og `bpmConfidence`
  - `key { name, camelot, confidence }`
  - `masterSha256`
  - `loudness { integratedLufs, truePeakDbtp, lra }`
- `data/` inneholder app-tilstand som `listens.json`, `favorites.json`, `dupe-groups.json` og `fingerprints.json`. Dette er private lyttedata og skal **ikke** leses inn uten eget samtykke.
- Serveren kjører lokalt på 127.0.0.1 med `/api/health`, `/api/catalog` og flere endepunkter. EchoLive skal **ikke** være avhengig av at den kjører.
- Vault har sin egen settbygger (`packages/shared/src/setbuilder.ts` og `albumbuilder.ts`) med Camelot-regler. Den kan være nyttig å sammenligne med EchoLives AutoSet.

## Forslag til integrasjon (P2, ikke implementert)
1. Valgfri kilde i Settings, «Groovehouse Vault (read-only)», der brukeren peker på Vault-mappen.
2. Les `media/index.json` og hver `manifest.json`. Spill `master.flac` direkte, og kopier ingenting.
3. BPM og toneart importeres med kilde `imported` og konfidensen fra Vault. Manuelle verdier i EchoLive vinner fortsatt, og EchoLives egen analyse kan kjøres ved siden av.
4. Matching mot eksisterende spor:
   - Bruk tittel, artist og varighet (±1 s).
   - `masterSha256` er hash av FLAC-masteren og vil normalt **ikke** være lik hashen av kilde-WAV-en i REASONDONE.
5. Lyttedata (`data/`) leses ikke inn i første versjon.
6. Test: enhetstester mot en syntetisk minimal Vault-struktur, aldri mot den ekte mappen som destruktiv fixture.
