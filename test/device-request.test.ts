import { afterEach, expect, it, vi } from 'vitest';
import { deviceJson, deviceRequest } from '~/utils/device/request';

const url = '/api/studio/device/wan';
const signal = new AbortController().signal;

afterEach(() => vi.unstubAllGlobals());

it('reads binary device data without forwarding tokens or following redirects', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response('preview'));
  vi.stubGlobal('fetch', fetcher);
  const response = await deviceRequest(url, signal);
  expect(await response.text()).toBe('preview');
  expect(fetcher).toHaveBeenCalledWith(url, {
    mode: 'same-origin',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal
  });
});

it('sends one CSRF-protected command and preserves the failure status', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(null, { status: 412 }));
  vi.stubGlobal('fetch', fetcher);
  await expect(
    deviceJson(url, signal, { csrf: 'token', body: { revision: 8 } })
  ).rejects.toBe(412);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledWith(url, {
    method: 'POST',
    mode: 'same-origin',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': 'token' },
    body: '{"revision":8}'
  });
});

it('discards a status received after the request was cancelled', async () => {
  const controller = new AbortController();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(Response.json({ latest: null }))
  );
  const pending = deviceJson(url, controller.signal);
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
});
