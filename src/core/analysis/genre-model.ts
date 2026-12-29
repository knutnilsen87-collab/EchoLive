import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BANDS, excerptStarts, modelInput, pickGenre, WINDOW_FRAMES, type GenreGuess } from './genre';

// Runs the genre model on this computer. The runtime is ONNX Runtime's WebAssembly build, kept beside the model in
// assets/genre, so nothing has to be compiled or installed and no sound leaves the machine.

interface OrtTensor {
  data: Float32Array;
  dims: readonly number[];
}
interface OrtSession {
  inputNames: string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>>;
}
interface Ort {
  env: { wasm: { numThreads: number; wasmBinary?: Uint8Array } };
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => unknown;
  InferenceSession: { create(model: Uint8Array, options: object): Promise<OrtSession> };
}

/** The model is stored in parts, because one 92 MB file is awkward to copy and close to GitHub's limit. */
const MODEL_PARTS = [0, 1, 2, 3].map((i) => `maest-30s-int8.onnx.part${i}`);
let loaded: Promise<{ ort: Ort; session: OrtSession; classes: string[] }> | null = null;

async function load(dir: string) {
  const [wasm, meta, ...model] = await Promise.all(['ort-wasm-simd-threaded.wasm', 'discogs-maest-30s-pw-2.json', ...MODEL_PARTS].map((f) => readFile(join(dir, f))));
  const ort = (await import(/* @vite-ignore */ pathToFileURL(join(dir, 'ort.wasm.bundle.min.mjs')).href)) as Ort;
  ort.env.wasm.numThreads = 1; // each analysis already has its own worker thread
  ort.env.wasm.wasmBinary = wasm;
  const session = await ort.InferenceSession.create(Buffer.concat(model), { executionProviders: ['wasm'] });
  return { ort, session, classes: (JSON.parse(meta.toString('utf8')) as { classes: string[] }).classes };
}

/** Listens to a mono signal, about 10 seconds of work per excerpt. Null means the model did not recognise a genre. */
export async function guessGenre(samples: Float32Array, sampleRate: number, modelDir: string): Promise<GenreGuess | null> {
  loaded ??= load(modelDir);
  loaded.catch(() => (loaded = null)); // try again with the next track
  const { ort, session, classes } = await loaded;
  const starts = excerptStarts(samples.length / sampleRate);
  const mean = new Float64Array(classes.length);
  for (const at of starts) {
    const input = new ort.Tensor('float32', modelInput(samples, sampleRate, at), [1, WINDOW_FRAMES, BANDS]);
    const { logits } = await session.run({ [session.inputNames[0]]: input });
    if (logits?.data.length !== classes.length) throw new Error('Genre model has an unexpected output');
    for (let k = 0; k < classes.length; k++) mean[k] += 1 / (1 + Math.exp(-logits.data[k])) / starts.length;
  }
  return pickGenre(mean, classes);
}
