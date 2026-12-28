# Sjangermodell

Brukes av `src/core/analysis/genre-model.ts` til å gjette sjanger for låter som mangler det. Alt kjører lokalt.

| Fil | Hva | Kilde | Lisens |
| --- | --- | --- | --- |
| `maest-30s-int8.onnx.part0`–`3`, `discogs-maest-30s-pw-2.json` | MAEST 30s, 400 stilarter (Music Technology Group, Universitat Pompeu Fabra). Gjort om til 8 bit med `scripts/quantize-genre-model.py` og delt i fire biter | https://essentia.upf.edu/models.html | **CC BY-NC-SA 4.0: bare ikke-kommersiell bruk.** Egen lisens kan kjøpes. Må avklares før EchoLive eventuelt selges. |
| `ort.wasm.bundle.min.mjs`, `ort-wasm-simd-threaded.wasm` | ONNX Runtime Web 1.31.1, uendret fra npm-pakken `onnxruntime-web` | https://github.com/microsoft/onnxruntime | MIT |

Alonso-Jiménez, Serra, Bogdanov: *Efficient Supervised Training of Audio Transformers for Music Representation Learning*, ISMIR 2023.
