import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { expect, it, vi } from 'vitest';
import DeviceInstall from '~/components/device/DeviceInstall.vue';
import DeviceInstallList from '~/components/device/DeviceInstallList.vue';
import DeviceStorage from '~/components/device/DeviceStorage.vue';
import { useModelInstall } from '~/composables/device/useModelInstall';
import {
  canInstall,
  knownPackage,
  storageBudget,
  type Catalog,
  type InstallPlan
} from '~/utils/device/installation';
import { storageSize } from '~/utils/device/models';

const gb = 1024 ** 3;
const volume = { name: 'E:', free: 7 * gb, total: 256 * gb, virtual: true };
const plan: InstallPlan = {
  id: 'full',
  revision: 'a'.repeat(64),
  volume,
  state: 'LOW',
  size: 4 * gb,
  extra: 3 * gb,
  peak: 5 * gb,
  download: 3 * gb,
  engine: true
};
const catalog: Catalog = { reserve: gb, warn: 10 * gb, plans: [plan] };

function renderSpace(free: number, state: InstallPlan['state']) {
  const disk = { ...volume, free };
  return renderToString(
    h(DeviceStorage, {
      volume: disk,
      plan: { ...plan, state, volume: disk },
      reserve: gb,
      warn: 10 * gb,
      pending: false
    })
  );
}

it('counts only missing files after installation, including scratch space in the peak', () => {
  expect(storageBudget(plan, gb)).toEqual({
    after: 4 * gb,
    temporary: 2 * gb,
    shortfall: 0
  });
  expect(canInstall(plan, false, gb)).toBe(false);
  expect(canInstall(plan, true, gb)).toBe(true);
  const limited = { ...plan, volume: { ...volume, free: 6 * gb } };
  expect(canInstall(limited, true, gb)).toBe(true);
  limited.volume.free--;
  expect(canInstall(limited, true, gb)).toBe(false);
  expect(storageBudget(limited, gb)?.shortfall).toEqual(1);
  expect(
    canInstall({ ...plan, state: 'UNKNOWN', volume: null }, true, gb)
  ).toBe(false);
  for (const state of [
    'INSTALLED',
    'SHORT',
    'CONFLICT',
    'NO_RUNNER'
  ] as const) {
    expect(canInstall({ ...plan, state }, true, gb)).toBe(false);
  }
});

it('warns with the estimated balance and rounds required cleanup up', async () => {
  expect(storageSize(10 * gb - 1, 'available')).toBe('9.99 GB');
  expect(storageSize(gb + 1, 'required')).toBe('1.01 GB');
  expect(storageSize(1, 'required')).toBe('1 MB');
  const low = await renderSpace(7 * gb, 'LOW');
  expect(low).toMatch(/현재 남은 공간.*7 GB.*설치 후 예상.*4 GB/s);
  expect(low).toMatch(/role="alert".*설치하면.*4 GB.*만 남아요/s);
  const short = await renderSpace(5 * gb - 1, 'SHORT');
  expect(short).toMatch(/1\.01 GB.*더 비워 주세요/s);
  expect(short).not.toContain('만 남아요');
  const normal = await renderSpace(13 * gb, 'READY');
  expect(normal).not.toContain('role="alert"');
});

it('distinguishes browser bundles, installed variants and native model storage', async () => {
  const plans: InstallPlan[] = [
    plan,
    {
      ...plan,
      id: 'depth-cpu',
      state: 'INSTALLED',
      size: 48 * 1024 ** 2,
      extra: 0,
      peak: 0,
      download: 0
    },
    {
      ...plan,
      id: 'wan-finish',
      volume: { ...volume, name: 'G:', free: 17 * gb, virtual: false },
      size: 91705668,
      extra: 91705668,
      peak: 91705668,
      download: 91705668,
      state: 'READY'
    },
    {
      ...plan,
      id: 'wan-compact',
      volume: { ...volume, name: 'D:', free: 30 * gb, virtual: false },
      state: 'READY'
    }
  ];
  const render = (single: boolean) =>
    renderToString(
      h(DeviceInstallList, {
        catalog: { ...catalog, plans },
        single,
        pending: false
      })
    );
  const bundle = await render(false);
  expect(bundle).toContain('브라우저 모델 전체');
  expect(bundle).toContain('잔여 공간 적음');
  expect(bundle).not.toContain('Depth Anything');
  const single = await render(true);
  expect(single).toMatch(/Depth Anything V2 Small · CPU.*48 MB.*설치됨/s);
  expect(single).not.toContain('브라우저 모델 전체');
  for (const html of [bundle, single]) {
    expect(html).toContain('E 드라이브');
    expect(html).toContain('D 드라이브 · 30 GB 남음');
    expect(html).toContain('Wan 2.1 Fun 1.3B');
    expect(html).toContain('AI 영상 후처리');
    expect(html).toContain('RIFE 4.25 · Real-ESRGAN x2plus');
    expect(html).toContain('G 드라이브 · 17 GB 남음');
  }
  expect(knownPackage('constructor')).toBe(false);
  expect(knownPackage('new-model')).toBe(false);
});

it('resets low-space confirmation on refresh and prevents duplicate or stale installs', async () => {
  const requests: RequestInit[] = [];
  const load = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) => {
      if (init?.method === 'POST') {
        requests.push(init);
        return new Response(null, { status: 409 });
      }
      return Response.json({ catalog, job: null, csrf: 'local-test' });
    });
  const html = await renderToString(
    h({
      async setup() {
        const store = useModelInstall(vi.fn<() => void>());
        await store.refresh();
        store.selected.value = plan.id;
        await store.change();
        expect(requests).toHaveLength(0);
        store.acknowledge.value = true;
        expect(store.ready.value).toBe(true);
        await store.refresh();
        expect(store.acknowledge.value).toBe(false);
        store.acknowledge.value = true;
        await Promise.all([store.change(), store.change()]);
        expect(store.ready.value).toBe(false);
        expect(store.acknowledge.value).toBe(false);
        return () => h(DeviceInstall, { store });
      }
    })
  );
  expect(requests).toHaveLength(1);
  expect(requests[0]?.headers).toMatchObject({ 'X-CSRF-TOKEN': 'local-test' });
  expect(JSON.parse(String(requests[0]?.body))).toEqual({
    id: 'full',
    revision: plan.revision,
    acceptLow: true
  });
  expect(load.mock.calls.at(-1)?.[0]).toBe('/api/studio/device/models');
  expect(html).toContain('파일이나 저장공간이 달라졌어요.');
});

it('recovers a running install after a lost POST without submitting the download twice', async () => {
  vi.useFakeTimers();
  try {
    const running = {
      task: 'local',
      id: 'full',
      phase: 'DOWNLOADING',
      bytes: gb,
      total: 3 * gb,
      active: true,
      error: null
    };
    const done = { ...running, phase: 'DONE', bytes: 3 * gb, active: false };
    const menu = { catalog, job: null, csrf: 'local-test' };
    const complete = {
      ...plan,
      state: 'INSTALLED',
      extra: 0,
      download: 0,
      peak: 0
    };
    const network = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(menu))
      .mockRejectedValueOnce(new TypeError('lost response'))
      .mockResolvedValueOnce(Response.json({ ...menu, job: running }))
      .mockRejectedValueOnce(new TypeError('temporarily unavailable'))
      .mockResolvedValueOnce(Response.json({ job: done }))
      .mockResolvedValueOnce(
        Response.json({
          ...menu,
          job: done,
          catalog: { ...catalog, plans: [complete] }
        })
      );
    const installed = vi.fn<() => void>();
    const html = await renderToString(
      h({
        async setup() {
          const store = useModelInstall(installed);
          await store.refresh();
          store.selected.value = 'full';
          store.acknowledge.value = true;
          await store.change();
          expect(store.active.value).toBe(true);
          store.reset();
          expect(store.job.value?.id).toBe('full');
          await vi.runAllTimersAsync();
          expect(store.error.value).toBe('');
          expect(store.active.value).toBe(false);
          return () => h(DeviceInstall, { store });
        }
      })
    );
    expect(installed).toHaveBeenCalledOnce();
    expect(
      network.mock.calls.filter(([, options]) => options?.method === 'POST')
    ).toHaveLength(1);
    expect(html).toContain('설치 완료');
    expect(html).toContain('남은 공간');
  } finally {
    vi.useRealTimers();
  }
});
