import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { expect, it } from 'vitest';
import DeviceRun from '~/components/device/DeviceRun.vue';
import { useDeviceTask } from '~/composables/device/useDeviceAI';

function renderDepth(setup: (job: ReturnType<typeof useDeviceTask>) => void) {
  return renderToString(
    h({
      setup() {
        const job = useDeviceTask('depth');
        job.ai.profile.value = {
          cores: 8,
          memory: 8,
          cpuMs: 10,
          isolated: true,
          mobile: false,
          gpu: {
            name: 'Example',
            fp16: true,
            bufferMiB: 1024,
            bindingMiB: 1024,
            elapsed: 5
          },
          gpuReason: 'ok'
        };
        job.ai.installed.value = { 'depth-cpu': 100, 'depth-gpu': 200 };
        job.ai.skipped.value = [];
        setup(job);
        return () => h(DeviceRun, { job });
      }
    })
  );
}

it('previews the recommended depth model and its CPU fallback', async () => {
  const initial = await renderDepth(() => {});
  expect(initial).toContain('사용할 모델');
  expect(initial).toContain('Depth Anything V2 Small · GPU');
  const fallback = await renderDepth((job) => {
    job.ai.skipped.value = ['depth-gpu'];
  });
  expect(fallback).toContain('Depth Anything V2 Small · CPU');
  expect(fallback).not.toContain('Depth Anything V2 Small · GPU');
});

it('shows the model doing the retry and keeps a completed run separate from the next choice', async () => {
  const retry = await renderDepth((job) => {
    job.active.value = true;
    job.progress.value = {
      id: 'depth-cpu',
      phase: 'running',
      attempt: 1,
      bytes: 0
    };
  });
  expect(retry).toContain('실행 모델');
  expect(retry).toContain('Depth Anything V2 Small · CPU');
  expect(retry).toContain('다시 시도');
  expect(retry).not.toContain('Depth Anything V2 Small · GPU');
  const completed = await renderDepth((job) => {
    job.result.value = { id: 'depth-cpu', elapsed: 1350, attempts: 2 };
  });
  expect(completed).toMatch(
    /사용한 모델.*Depth Anything V2 Small · CPU.*1\.4초/s
  );
  expect(completed).toContain('다른 로컬 모델');
  expect(completed).toMatch(/다음 실행.*Depth Anything V2 Small · GPU/s);
});
