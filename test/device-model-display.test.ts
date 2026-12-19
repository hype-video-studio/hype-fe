import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { expect, it } from 'vitest';
import DeviceRun from '~/components/device/DeviceRun.vue';
import { useDeviceTask } from '~/composables/useDeviceAI';

function renderWriter(setup: (job: ReturnType<typeof useDeviceTask>) => void) {
  return renderToString(
    h({
      setup() {
        const job = useDeviceTask('write');
        job.ai.profile.value = {
          cores: 8,
          memory: 8,
          cpuMs: 10,
          isolated: true,
          mobile: false,
          gpu: null,
          gpuReason: 'unsupported'
        };
        job.ai.installed.value = { ideas: 135392016, 'writer-cpu': 626816115 };
        setup(job);
        return () => h(DeviceRun, { job });
      }
    })
  );
}

it('previews the actual default and a manual writing choice', async () => {
  const initial = await renderWriter(() => {});
  expect(initial).toContain('사용할 모델');
  expect(initial).toContain('Multilingual E5 Small · CPU');
  expect(initial).not.toContain('Qwen');
  const generate = await renderWriter((job) => {
    job.quick.value = false;
  });
  expect(generate).toContain('Qwen3 0.6B · CPU');
  expect(generate).not.toContain('E5');
});

it('offers the remaining writer if the chosen quick model is excluded', async () => {
  const afterFailure = await renderWriter((job) => {
    job.quick.value = true;
    job.ai.skipped.value = ['ideas'];
  });
  expect(afterFailure).toContain('Qwen3 0.6B · CPU');
  expect(afterFailure).not.toContain('E5');
});

it('shows the model doing the retry and keeps a completed draft separate from the next choice', async () => {
  const retry = await renderWriter((job) => {
    job.quick.value = false;
    job.active.value = true;
    job.progress.value = {
      id: 'ideas',
      phase: 'running',
      attempt: 1,
      bytes: 0
    };
  });
  expect(retry).toContain('실행 모델');
  expect(retry).toContain('Multilingual E5 Small · CPU');
  expect(retry).toContain('다시 시도');
  expect(retry).not.toContain('Qwen');
  const draft = await renderWriter((job) => {
    job.quick.value = false;
    job.result.value = { id: 'ideas', elapsed: 1350, attempts: 2 };
  });
  expect(draft).toMatch(/사용한 모델.*Multilingual E5 Small · CPU.*1\.4초/s);
  expect(draft).toContain('다른 로컬 모델');
  expect(draft).toMatch(/다음 실행.*Qwen3 0.6B · CPU/s);
});
