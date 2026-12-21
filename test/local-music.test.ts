import { afterEach, expect, it, vi } from 'vitest';
import { useLocalMusic } from '~/composables/device/useLocalMusic';

vi.mock('vue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue')>()),
  onBeforeUnmount: vi.fn<() => void>()
}));
vi.mock('~/composables/useVisiblePolling', () => ({
  useVisiblePolling: vi.fn<() => void>()
}));

const studio = () => '/api/flows/fixture/studio';
const url = studio() + '/audio-edit/generate';
const available = {
  installed: true,
  requiredMiB: 2304,
  availableMiB: 3200,
  latest: null,
  csrf: 'offline'
};
const song = {
  id: 'fcab71bb',
  state: 'READY',
  style: '해 질 무렵',
  percussion: false,
  seconds: 81
};
afterEach(() => vi.unstubAllGlobals());

it('only inspects on open, sends the chosen settings once and never replays a lost submission', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(available))
    .mockRejectedValueOnce(new TypeError('disconnected'))
    .mockResolvedValueOnce(
      Response.json({ ...available, latest: { ...song, state: 'RUNNING' } })
    );
  vi.stubGlobal('fetch', fetcher);
  const ready = vi.fn<Parameters<typeof useLocalMusic>[1]>();
  const music = useLocalMusic(studio, ready);
  await music.open();
  expect(fetcher).toHaveBeenCalledTimes(1);
  await music.submit(song.style, false);
  expect(fetcher.mock.calls[1][0]).toBe(url);
  expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({
    style: song.style,
    percussion: false
  });
  expect(music.error.value).toContain('접수 상태');
  await music.open();
  expect(music.running.value?.id).toBe(song.id);
  await music.submit(song.style, false);
  expect(
    fetcher.mock.calls.filter(([, options]) => options?.method === 'POST')
  ).toHaveLength(1);
  expect(ready).not.toHaveBeenCalled();
  music.close();
});

it('reopens a completed preview without changing any audio assets', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ ...available, latest: song }))
    .mockResolvedValueOnce(
      new Response('sample', { headers: { 'Content-Type': 'audio/mpeg' } })
    );
  vi.stubGlobal('fetch', fetcher);
  const ready = vi.fn<Parameters<typeof useLocalMusic>[1]>();
  const music = useLocalMusic(studio, ready);
  await music.open();
  expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
    url,
    url + '/' + song.id
  ]);
  expect(fetcher.mock.calls.every(([, init]) => !init?.method)).toBe(true);
  expect(ready.mock.calls[0][0]).toMatchObject({
    type: 'audio/mpeg',
    name: 'ACE-Step 해 질 무렵 fcab71bb.mp3'
  });
  expect(ready.mock.calls[0][2]).toBe(false);
  music.close();
});

it.each([{ installed: false }, { availableMiB: 1024 }])(
  'prevents AI generation when the machine is not ready (%j)',
  async (limits) => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ...available, ...limits }));
    vi.stubGlobal('fetch', fetcher);
    const music = useLocalMusic(
      studio,
      vi.fn<Parameters<typeof useLocalMusic>[1]>()
    );
    await music.open();
    expect(music.blocked.value).toMatch(/RAM|ACE-Step/);
    await music.submit(song.style, true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    music.close();
  }
);
