import {
  themes,
  type Payload,
  type Reply,
  type Work,
  type Result,
  type TimedPhrase
} from '../utils/device/contract';
import { limits, cpuBenchmark, detectGraphics } from '../utils/device/hardware';
import { compactDepth, PHOTO_HEIGHT, PHOTO_WIDTH } from '../utils/device/depth';
import { models, type ModelId } from '../utils/device/models';

type RGB = { width: number; height: number; data: Uint8ClampedArray };
type Output = {
  predicted_depth?: { data: Float32Array };
  data?: Float32Array;
  tolist?: () => number[][];
  text?: string;
  chunks?: TimedPhrase[];
  0?: { generated_text: string };
};
type Pipeline = (
  input: string | Float32Array | string[] | RGB,
  options: Record<string, unknown>
) => Promise<Output>;
type Engine = {
  RawImage: new (
    data: Uint8ClampedArray,
    width: number,
    height: number,
    channels: number
  ) => RGB;
  env: {
    allowRemoteModels: boolean;
    allowLocalModels: boolean;
    useBrowserCache: boolean;
    localModelPath: string;
    backends: {
      onnx: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
    };
  };
  pipeline: (
    task: string,
    model: string,
    options: Record<string, unknown>
  ) => Promise<Pipeline>;
};
const reply = (data: Reply) => self.postMessage(data);
let imageClass: Engine['RawImage'];
let active: ModelId | undefined;
let pipe: Pipeline | undefined;
let vectors: number[][] | undefined;

async function load(id: ModelId, threads: number) {
  if (active === id && pipe) return pipe;
  if (active) throw Error('Use one model per worker');
  const base = self.location.origin + '/device-models/';
  const library = base + 'engine/transformers.min.js';
  const { pipeline, env, RawImage } = (await import(
    /* @vite-ignore */ library
  )) as Engine;
  imageClass = RawImage;
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.useBrowserCache = false;
  env.localModelPath = base + 'models/';
  const wasm = env.backends.onnx.wasm;
  wasm.wasmPaths = base + 'engine/';
  wasm.numThreads = threads;
  wasm.proxy = false;
  const spec = models[id];
  let previous = -1;
  const transfers = new Map<string, number>();
  const progress = (event: {
    status: string;
    file?: string;
    loaded?: number;
  }) => {
    if (event.status !== 'progress' || !event.file || !event.loaded) return;
    transfers.set(event.file, event.loaded);
    const bytes = [...transfers.values()].reduce((a, b) => a + b, 0);
    if (bytes - previous >= 1024 * 1024) {
      previous = bytes;
      reply({ type: 'loading', progress: bytes });
    }
  };
  pipe = await pipeline(spec.task, spec.source, {
    device: spec.device,
    dtype: spec.dtype,
    local_files_only: true,
    progress_callback: progress
  });
  active = id;
  return pipe;
}

async function predict(
  id: ModelId,
  model: Pipeline,
  input: Payload
): Promise<Result> {
  if (input.kind === 'depth') {
    const image = new imageClass(input.rgb, PHOTO_WIDTH, PHOTO_HEIGHT, 3);
    const output = await model(image, {});
    const raw = output.predicted_depth?.data;
    if (!raw) throw Error('No depth');
    return { kind: 'depth', map: compactDepth(raw) };
  }
  if (input.kind === 'speech') {
    const result = await model(input.audio, {
      return_timestamps: true,
      task: 'transcribe',
      ...(input.language === 'auto' ? {} : { language: input.language }),
      do_sample: false,
      max_new_tokens: 240
    });
    return {
      kind: 'speech',
      text: result.text ?? '',
      phrases: result.chunks ?? []
    };
  }
  if (id === 'ideas') {
    const options = { pooling: 'mean', normalize: true };
    if (!vectors) {
      const bank = await model(
        themes.map((label) => 'query: ' + label),
        options
      );
      vectors = bank.tolist!();
    }
    const data = (await model('query: ' + input.text.slice(0, 240), options))
      .data!;
    const scores = vectors.map((row) =>
      row.reduce((s, v, i) => s + v * data[i], 0)
    );
    if (scores.some((x) => !Number.isFinite(x)))
      throw Error('Invalid embedding');
    return { kind: 'match', scores };
  }
  if (input.kind !== 'copy') throw Error('Unexpected task');
  const result = await model(input.prompt, {
    max_new_tokens: 64,
    return_full_text: false,
    repetition_penalty: 1.08,
    ...(input.variation > 0
      ? { do_sample: true, temperature: 0.68, top_p: 0.88, top_k: 20 }
      : { do_sample: false })
  });
  return { kind: 'copy', text: result[0]?.generated_text ?? '' };
}

self.onmessage = async ({ data }: MessageEvent<Work>) => {
  try {
    if (data.cmd === 'probe') {
      const profile = {
        ...limits(navigator, crossOriginIsolated),
        cpuMs: cpuBenchmark(),
        gpu: null,
        gpuReason: 'disabled' as const
      };
      reply({ type: 'hardware', profile });
      if (!data.cpuOnly) {
        const graphics = await detectGraphics();
        reply({ type: 'hardware', profile: { ...profile, ...graphics } });
      }
      return;
    }
    const model = await load(data.id, data.threads);
    reply({ type: 'running' });
    reply({ type: 'done', value: await predict(data.id, model, data.input) });
  } catch {
    // No text, audio, renderer details or exception reports leave this worker.
    reply({ type: 'failed' });
  }
};
