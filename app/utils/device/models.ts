import type { Hardware } from './hardware';

export type Task = 'depth' | 'write' | 'transcribe' | 'music';
export type Mode = 'auto' | 'fast' | 'quality' | 'off';
export type Settings = { mode: Mode; cpuOnly: boolean };
export const defaults: Settings = { mode: 'auto', cpuOnly: false };

export function readSettings(value: unknown): Settings {
  const item = value as Partial<Settings> | null;
  const mode = item?.mode;
  return {
    mode:
      mode === 'auto' || mode === 'fast' || mode === 'quality' || mode === 'off'
        ? mode
        : 'auto',
    cpuOnly: item?.cpuOnly === true
  };
}

const encoderGPU = {
  encoder_model: 'fp32',
  decoder_model_merged: 'q4'
} as const;
const writer = 'Qwen3-0.6B-ONNX';
const ideas = 'multilingual-e5-small';

export const models = {
  'depth-cpu': {
    name: 'Depth Anything V2 Small',
    source: 'depth-anything-v2-small',
    device: 'wasm',
    dtype: 'q8',
    task: 'depth-estimation'
  },
  'depth-gpu': {
    name: 'Depth Anything V2 Small',
    source: 'depth-anything-v2-small',
    device: 'webgpu',
    dtype: 'fp16',
    task: 'depth-estimation'
  },
  ideas: {
    name: 'Multilingual E5 Small',
    source: ideas,
    device: 'wasm',
    dtype: 'q8',
    task: 'feature-extraction'
  },
  'writer-cpu': {
    name: 'Qwen3 0.6B',
    source: writer,
    device: 'wasm',
    dtype: 'q8',
    task: 'text-generation'
  },
  'writer-gpu': {
    name: 'Qwen3 0.6B',
    source: writer,
    device: 'webgpu',
    dtype: 'q4f16',
    task: 'text-generation'
  },
  'writer-plus': {
    name: 'Qwen3 1.7B',
    source: 'Qwen3-1.7B-Split',
    device: 'webgpu',
    dtype: 'q4f16',
    task: 'text-generation'
  },
  'speech-tiny': {
    name: 'Whisper Tiny',
    source: 'whisper-tiny',
    device: 'wasm',
    dtype: 'q8',
    task: 'automatic-speech-recognition'
  },
  'speech-base': {
    name: 'Whisper Base',
    source: 'whisper-base',
    device: 'wasm',
    dtype: 'q8',
    task: 'automatic-speech-recognition'
  },
  'speech-accurate': {
    name: 'Whisper Small',
    source: 'whisper-small',
    device: 'wasm',
    dtype: 'q8',
    task: 'automatic-speech-recognition'
  },
  'speech-gpu': {
    name: 'Whisper Base',
    source: 'whisper-base',
    device: 'webgpu',
    dtype: encoderGPU,
    task: 'automatic-speech-recognition'
  },
  'speech-plus': {
    name: 'Whisper Small',
    source: 'whisper-small',
    device: 'webgpu',
    dtype: encoderGPU,
    task: 'automatic-speech-recognition'
  }
} as const;
export type ModelId = keyof typeof models;
export type Installed = Partial<Record<ModelId, number>>;

export function parseCatalog(input: unknown): Installed {
  const result: Installed = {};
  const data = input as {
    version?: unknown;
    sizes?: Record<string, unknown>;
  } | null;
  if (data?.version !== 1) return result;
  for (const key of Object.keys(models) as ModelId[]) {
    const n = data?.sizes?.[key];
    if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0)
      result[key] = n;
  }
  return result;
}

export function workerThreads(spec: Hardware) {
  return spec.isolated
    ? Math.min(spec.mobile ? 2 : 4, Math.max(1, Math.floor(spec.cores / 2)))
    : 1;
}

// Benchmarks measure the same work on every client. The thresholds are
// conservative admission criteria, not estimates of physical VRAM or TFLOPS.
// Smaller alternatives stay in order so a failed allocation can be retried.
export function candidates(
  task: Task,
  spec: Hardware,
  settings: Settings,
  installed: Installed,
  skipped: readonly ModelId[] = []
): ModelId[] {
  if (settings.mode === 'off') return [];
  const fast = settings.mode === 'fast';
  const quality = settings.mode === 'quality';
  const gpu = settings.cpuOnly || spec.gpuReason !== 'ok' ? null : spec.gpu;
  const memory = spec.memory ?? (spec.mobile ? 2 : 4);
  const large = !spec.mobile && memory >= 8 && spec.cores >= 6;
  const regular = !spec.mobile && memory >= 4 && spec.cores >= 4;
  const capable = regular && spec.cpuMs > 0 && spec.cpuMs < 32;
  const fits = (mb: number, ms: number) =>
    Boolean(
      gpu &&
      gpu.elapsed > 0 &&
      gpu.elapsed <= ms &&
      Math.min(gpu.bufferMiB, gpu.bindingMiB) >= mb
    );
  const options: ModelId[] = [];
  if (task === 'write' && !fast) {
    if (gpu?.fp16 && large && fits(768, quality ? 18 : 7))
      options.push('writer-plus');
    if (gpu?.fp16 && regular && fits(384, quality ? 35 : 19))
      options.push('writer-gpu');
    if ((quality && regular) || (large && capable && spec.isolated))
      options.push('writer-cpu');
  }
  if (task === 'depth') {
    if (gpu?.fp16 && regular && fits(256, quality ? 35 : 16))
      options.push('depth-gpu');
    if (memory >= 2 && spec.cores >= 2) options.push('depth-cpu');
  } else if (task === 'transcribe') {
    if (!fast) {
      if (large && fits(512, quality ? 25 : 9)) options.push('speech-plus');
      if (quality && large && spec.isolated) options.push('speech-accurate');
      if (regular && fits(256, quality ? 40 : 23)) options.push('speech-gpu');
      if (capable || (memory >= 4 && spec.cores >= 4 && quality))
        options.push('speech-base');
    }
    options.push('speech-tiny');
    if (fast && capable) options.push('speech-base');
  } else if (memory >= 2) options.push('ideas');
  return options.filter((id) => !!installed[id] && !skipped.includes(id));
}

// The writing tool can either match a phrase or generate new text. The first
// eligible generator is not necessarily the option selected when it opens.
export function writingModels(order: readonly ModelId[], mode: Mode) {
  const quick = order.find((id) => id === 'ideas');
  const generate = order.find((id) => models[id].task === 'text-generation');
  return {
    quick,
    generate,
    initial: mode === 'auto' && quick ? quick : (generate ?? quick)
  };
}

export const taskLabels = {
  quick: '빠른 추천',
  write: '새 문장 생성',
  transcribe: '음성 자막',
  music: '음악 추천',
  depth: '빠른 입체 효과'
};

export function processor(id: ModelId) {
  return models[id].device === 'webgpu' ? 'GPU' : 'CPU';
}

export function describe(id: ModelId) {
  return models[id].name + ' · ' + processor(id);
}

// Group variants for display only. An installed variant may be unsuitable for
// this device or mode, or have been excluded after a failed run.
export function installedModels(installed: Installed) {
  const groups = new Map<string, ModelId[]>();
  for (const id of Object.keys(models) as ModelId[]) {
    if (!installed[id]) continue;
    const name = models[id].name;
    const variants = groups.get(name) ?? [];
    variants.push(id);
    groups.set(name, variants);
  }
  return Array.from(groups, ([name, variants]) => ({ name, variants }));
}
// Use the same units as the local drive in Windows. Never overstate free
// space or understate how much more must be freed before installation.
export function storageSize(
  bytes: number,
  rounding: 'available' | 'required' | 'estimate' = 'estimate'
) {
  if (bytes <= 0) return '0 MB';
  const mb = bytes / 1024 ** 2;
  if (mb < 1 && rounding === 'available') return '1 MB 미만';
  const gb = mb >= 1024;
  const round =
    rounding === 'available'
      ? Math.floor
      : rounding === 'required' || !gb
        ? Math.ceil
        : Math.round;
  const amount = gb ? round((mb / 1024) * 100) / 100 : round(mb);
  return amount.toLocaleString('ko-KR') + (gb ? ' GB' : ' MB');
}

export function sizeLabel(size: number | undefined) {
  return size ? storageSize(size) : '';
}
