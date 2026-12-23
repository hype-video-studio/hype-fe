import { describe, expect, it, vi, afterEach } from 'vitest';
import { isSoftware, limits, type Hardware } from '~/utils/device/hardware';
import {
  candidates,
  defaults,
  installedModels,
  models,
  parseCatalog,
  readSettings,
  workerThreads,
  type ModelId
} from '~/utils/device/models';
import { knownPackage } from '~/utils/device/installation';
import { InferenceClient } from '~/utils/device/client';
import catalog from '../tools/device-models.json';

const hardware: Hardware = {
  memory: 16,
  cores: 8,
  isolated: true,
  cpuMs: 15,
  mobile: false,
  gpuReason: 'ok',
  gpu: {
    name: 'Example',
    fp16: true,
    bufferMiB: 2048,
    bindingMiB: 2047,
    elapsed: 3
  }
};
const installed = Object.fromEntries(
  Object.keys(models).map((id) => [id, 100])
);
const cpu = { ...hardware, gpu: null, gpuReason: 'unsupported' as const };
const fast = { ...defaults, mode: 'fast' as const };

describe('per-device choices', () => {
  it('offers E5 for music in every enabled mode when installed', () => {
    for (const mode of ['auto', 'fast', 'quality'] as const) {
      expect(
        candidates('music', hardware, { ...defaults, mode }, installed)
      ).toEqual(['ideas']);
    }
    expect(
      candidates('music', hardware, defaults, installed, ['ideas'])
    ).toEqual([]);
  });
  it('lists installed variants once per model without treating them as selected', () => {
    const files = { 'speech-accurate': 100, 'speech-plus': 200, ideas: 88 };
    expect(installedModels(files)).toEqual([
      { name: models.ideas.name, variants: ['ideas'] },
      { name: 'Whisper Small', variants: ['speech-accurate', 'speech-plus'] }
    ]);
    expect(candidates('transcribe', cpu, fast, files)).toEqual([]);
    expect(installedModels({})).toEqual([]);
  });
  it('selects half precision for a fast adapter and quantized depth when the GPU is unavailable', () => {
    expect(candidates('depth', hardware, defaults, installed)).toEqual([
      'depth-gpu',
      'depth-cpu'
    ]);
    expect(candidates('depth', cpu, defaults, installed)).toEqual([
      'depth-cpu'
    ]);
    expect(
      candidates('depth', hardware, defaults, installed, ['depth-gpu'])
    ).toEqual(['depth-cpu']);
    expect(
      candidates('depth', hardware, { ...defaults, mode: 'off' }, installed)
    ).toEqual([]);
    expect(candidates('depth', hardware, defaults, { ideas: 1 })).toEqual([]);
  });
  it('only selects variants whose verified source folder and weights are installed', () => {
    expect(Object.keys(catalog.variants).sort()).toEqual(
      Object.keys(models).sort()
    );
    for (const id of Object.keys(models) as ModelId[]) {
      const files = catalog.variants[id];
      expect(
        files.every(
          (p) =>
            p.startsWith('models/' + models[id].source + '/') &&
            Object.hasOwn(catalog.files, p)
        )
      ).toBe(true);
    }
    expect(
      parseCatalog({
        version: 1,
        sizes: { 'writer-plus': 100, ideas: 100, 'fake-model': 200 }
      })
    ).toEqual({ ideas: 100 });
    expect(parseCatalog({ version: 5, sizes: installed })).toEqual({});
    expect(knownPackage('writer-plus')).toBe(false);
    expect(knownPackage('ideas')).toBe(true);
    expect(candidates('music', hardware, defaults, { ideas: 88 })).toEqual([
      'ideas'
    ]);
    expect(candidates('transcribe', hardware, defaults, {})).toEqual([]);
  });
  it('measures GPU order and checks half precision for depth', () => {
    expect(candidates('transcribe', hardware, defaults, installed)).toEqual([
      'speech-plus',
      'speech-gpu',
      'speech-base',
      'speech-tiny'
    ]);
    const noHalf = { ...hardware, gpu: { ...hardware.gpu!, fp16: false } };
    expect(candidates('depth', noHalf, defaults, installed)).toEqual([
      'depth-cpu'
    ]);
    expect(candidates('transcribe', noHalf, defaults, installed)[0]).toBe(
      'speech-plus'
    );
    const weaker = {
      ...hardware,
      gpu: { ...hardware.gpu!, bindingMiB: 400, elapsed: 12 }
    };
    expect(candidates('transcribe', weaker, defaults, installed)[0]).toBe(
      'speech-gpu'
    );
    const slow = { ...hardware, gpu: { ...hardware.gpu!, elapsed: 92 } };
    expect(candidates('transcribe', slow, defaults, installed)).toEqual([
      'speech-base',
      'speech-tiny'
    ]);
    expect(
      candidates(
        'depth',
        { ...hardware, gpuReason: 'failure' },
        defaults,
        installed
      )
    ).toEqual(['depth-cpu']);
  });
  it('honors CPU, low memory, missing data, software renderers and disabling options', () => {
    expect(isSoftware('Google SwiftShader')).toBe(true);
    expect(isSoftware('Mesa llvmpipe (LLVM)')).toBe(true);
    expect(isSoftware('NVIDIA')).toBe(false);
    expect(
      limits(
        { hardwareConcurrency: 0, userAgent: 'Android' } as Navigator,
        false
      )
    ).toMatchObject({ mobile: true, memory: null, cores: 1 });
    const weak = { ...cpu, cores: 2, memory: 2, mobile: true, isolated: false };
    expect(workerThreads(weak)).toBe(1);
    expect(workerThreads(hardware)).toBe(4);
    expect(candidates('music', weak, defaults, installed)).toEqual(['ideas']);
    expect(
      candidates('music', { ...weak, memory: 1 }, defaults, installed)
    ).toEqual([]);
    expect(candidates('transcribe', weak, defaults, installed)).toEqual([
      'speech-tiny'
    ]);
    expect(
      candidates('depth', { ...hardware, memory: null }, defaults, installed)[0]
    ).toBe('depth-gpu');
    expect(
      candidates('depth', hardware, { ...defaults, cpuOnly: true }, installed)
    ).toEqual(['depth-cpu']);
    expect(
      candidates(
        'transcribe',
        cpu,
        { ...defaults, mode: 'quality' },
        installed
      )[0]
    ).toBe('speech-accurate');
    expect(candidates('transcribe', hardware, fast, installed)[0]).toBe(
      'speech-tiny'
    );
    expect(candidates('music', hardware, defaults, installed)).toEqual([
      'ideas'
    ]);
    expect(
      candidates('music', hardware, { ...defaults, mode: 'off' }, installed)
    ).toEqual([]);
    expect(readSettings({ mode: 'cloud', cpuOnly: 1 })).toEqual(defaults);
  });
});

class TestWorker {
  onmessage?: (value: { data: unknown }) => void;
  terminate = vi.fn<() => void>();
  postMessage = vi.fn<(data: unknown) => void>();
  send(data: unknown) {
    this.onmessage?.({ data });
  }
}
function arrange() {
  const workers: TestWorker[] = [];
  const client = new InferenceClient(() => {
    const next = new TestWorker();
    workers.push(next);
    return next as unknown as Worker;
  });
  const controller = new AbortController();
  const opts = {
    profile: hardware,
    choices: ['speech-plus', 'speech-base'] as ModelId[],
    input: {
      kind: 'speech' as const,
      language: 'korean' as const,
      audio: new Float32Array([1, 2])
    },
    progress: vi.fn<(data: unknown) => void>(),
    failed: vi.fn<(id: ModelId) => void>(),
    signal: controller.signal
  };
  return { workers, client, controller, opts };
}
const done = {
  type: 'done',
  value: { kind: 'speech', text: '부산', phrases: [] }
};

describe('offline inference lifecycle', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it('frees a failed GPU, falls back once, preserves audio and reuses the CPU model briefly', async () => {
    vi.useFakeTimers();
    const { workers, client, opts } = arrange();
    const running = client.run(opts);
    workers[0].send({ type: 'failed' });
    await Promise.resolve();
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    expect(opts.failed).toHaveBeenCalledWith('speech-plus');
    expect(workers[1].postMessage.mock.calls[0][0]).toMatchObject({
      id: 'speech-base',
      input: opts.input
    });
    workers[1].send({ type: 'running' });
    workers[1].send(done);
    expect(await running).toMatchObject({
      id: 'speech-base',
      attempts: 2,
      value: done.value
    });
    const again = client.run({ ...opts, choices: ['speech-base'] });
    workers[1].send(done);
    await again;
    expect(workers.length).toBe(2);
    await vi.advanceTimersByTimeAsync(60000);
    expect(workers[1].terminate).toHaveBeenCalledOnce();
  });
  it('aborts without retrying or accepting stale messages', async () => {
    const { workers, client, opts, controller } = arrange();
    const running = client.run(opts);
    await expect(client.run(opts)).rejects.toThrow('이미');
    controller.abort();
    workers[0].send(done);
    await expect(running).rejects.toMatchObject({ name: 'AbortError' });
    expect(workers).toHaveLength(1);
    expect(opts.failed).not.toHaveBeenCalled();
    expect(workers[0].terminate).toHaveBeenCalledOnce();
  });
  it('recovers from a stuck download with a bounded local fallback', async () => {
    vi.useFakeTimers();
    const { workers, client, opts } = arrange();
    const pending = client.run(opts);
    await vi.advanceTimersByTimeAsync(46000);
    expect(workers).toHaveLength(2);
    workers[1].send(done);
    expect(await pending).toMatchObject({ id: 'speech-base', attempts: 2 });
    client.release();
    expect(workers[1].terminate).toHaveBeenCalledOnce();
  });
});
