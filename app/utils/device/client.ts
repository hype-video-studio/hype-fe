import type { Payload, Reply, Result, Work } from './contract';
import { limits, type Hardware } from './hardware';
import { type ModelId, workerThreads } from './models';

function createWorker() {
  return new Worker(
    new URL('../../workers/inference.worker.ts', import.meta.url),
    {
      type: 'module',
      name: 'hype-device'
    }
  );
}
export function profileDevice(cpuOnly: boolean): Promise<Hardware> {
  return new Promise((resolve, reject) => {
    const worker = createWorker();
    let partial: Hardware = {
      ...limits(navigator, crossOriginIsolated),
      cpuMs: 0,
      gpu: null,
      gpuReason: 'timeout'
    };
    const close = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    const timer = setTimeout(() => {
      close();
      resolve({ ...partial, gpuReason: 'timeout' });
    }, 6000);
    worker.onerror = (event) => {
      event.preventDefault();
      close();
      reject(
        Error(
          '브라우저가 기기 검사를 차단했어요. 웹 워커를 지원하는 브라우저에서 다시 시도해 주세요.'
        )
      );
    };
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type !== 'hardware') {
        close();
        resolve({ ...partial, gpuReason: 'failure' });
        return;
      }
      partial = data.profile;
      if (cpuOnly || partial.gpuReason !== 'disabled') {
        close();
        resolve(partial);
      }
    };
    worker.postMessage({ cmd: 'probe', cpuOnly } satisfies Work);
  });
}

export type Progress = {
  id: ModelId;
  phase: 'loading' | 'running';
  bytes: number;
  attempt: number;
};
export type Completed = {
  id: ModelId;
  value: Result;
  elapsed: number;
  compute: number;
  attempts: number;
};
export function stopped() {
  return new DOMException('실행을 중지했어요.', 'AbortError');
}

type Options = {
  profile: Hardware;
  choices: ModelId[];
  input: Payload;
  signal: AbortSignal;
  progress: (data: Progress) => void;
  failed: (id: ModelId) => void;
};

// One worker owns its entire ONNX heap. A timeout, cancellation, model switch
// or idle release tears down that worker and its GPU resources together.
export class InferenceClient {
  private cached?: { worker: Worker; id: ModelId };
  private timer?: ReturnType<typeof setTimeout>;
  private running = false;
  private factory: () => Worker;
  constructor(factory: () => Worker = createWorker) {
    this.factory = factory;
  }

  release() {
    if (this.running) return;
    this.dispose();
  }

  private dispose() {
    clearTimeout(this.timer);
    this.cached?.worker.terminate();
    this.cached = undefined;
  }

  private execute(id: ModelId, attempt: number, options: Options) {
    const { input, signal, progress, profile } = options;
    clearTimeout(this.timer);
    if (this.cached?.id !== id) {
      this.dispose();
      this.cached = { id, worker: this.factory() };
    }
    const { worker } = this.cached;
    const start = performance.now();
    let computeStart = start;
    let lastBytes = 0;
    let timeout: ReturnType<typeof setTimeout>;
    let settled = false;

    return new Promise<{ value: Result; compute: number }>(
      (resolve, reject) => {
        const cleanup = () => {
          settled = true;
          clearTimeout(timeout);
          signal.removeEventListener('abort', abort);
          worker.onmessage = null;
          worker.onerror = null;
          worker.onmessageerror = null;
        };
        const fail = () => {
          if (settled) return;
          cleanup();
          reject(Error('inference failed'));
        };
        const abort = () => {
          if (settled) return;
          cleanup();
          reject(stopped());
        };
        const deadline = (ms: number) => {
          clearTimeout(timeout);
          timeout = setTimeout(
            fail,
            Math.min(ms, Math.max(0, start + 180000 - performance.now()))
          );
        };
        worker.onerror = (event) => {
          event.preventDefault();
          fail();
        };
        worker.onmessageerror = fail;
        worker.onmessage = ({ data }: MessageEvent<Reply>) => {
          if (settled) return;
          switch (data.type) {
            case 'loading':
              lastBytes = data.progress;
              deadline(45000);
              progress({ id, phase: 'loading', bytes: lastBytes, attempt });
              return;
            case 'running':
              computeStart = performance.now();
              deadline(90000);
              progress({ id, phase: 'running', bytes: lastBytes, attempt });
              return;
            case 'done':
              cleanup();
              resolve({
                value: data.value,
                compute: performance.now() - computeStart
              });
              return;
            default:
              fail();
          }
        };
        if (signal.aborted) return abort();
        signal.addEventListener('abort', abort, { once: true });
        deadline(45000);
        progress({ id, phase: 'loading', bytes: 0, attempt });
        // Keep the original 30-second recording intact for CPU retries.
        try {
          worker.postMessage({
            cmd: 'run',
            id,
            threads: workerThreads(profile),
            input
          } satisfies Work);
        } catch {
          fail();
        }
      }
    );
  }

  async run(options: Options): Promise<Completed> {
    if (this.running) throw Error('이 탭에서 이미 AI를 사용 중이에요.');
    this.running = true;
    const start = performance.now();
    try {
      for (const [attempt, id] of options.choices.entries()) {
        if (options.signal.aborted) throw stopped();
        try {
          const result = await this.execute(id, attempt, options);
          if (options.signal.aborted) throw stopped();
          this.timer = setTimeout(() => this.release(), 60000);
          return {
            id,
            ...result,
            elapsed: performance.now() - start,
            attempts: attempt + 1
          };
        } catch {
          this.dispose();
          if (options.signal.aborted) throw stopped();
          options.failed(id);
        }
      }
      throw Error(
        '사용 가능한 모델을 실행하지 못했어요. 다른 탭을 닫고 기기를 다시 검사하거나 CPU로 시도해 주세요.'
      );
    } finally {
      this.running = false;
    }
  }
}
