import { afterEach, describe, expect, it, vi } from 'vitest';
import { editorRead } from '~/utils/editor/editorRead';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe('editor startup', () => {
  it('retries a failed GET with bounded backoff', async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(Response.json({ ready: true }));
    vi.stubGlobal('fetch', fetcher);
    const pending = editorRead('/timeline', new AbortController().signal);
    await vi.advanceTimersByTimeAsync(399);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1200);
    expect(fetcher).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect((await pending).ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(
      fetcher.mock.calls.every(
        ([, options]) => !options?.method || options.method === 'GET'
      )
    ).toBe(true);
  });
  it.each([401, 403, 404, 409])('does not retry HTTP %i', async (status) => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('', { status }));
    vi.stubGlobal('fetch', fetcher);
    const response = await editorRead(
      '/audio-edit',
      new AbortController().signal
    );
    expect(response.status).toBe(status);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('cancels a pending retry on navigation', async () => {
    vi.useFakeTimers();
    const project = new AbortController();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('', { status: 503 }));
    vi.stubGlobal('fetch', fetcher);
    const pending = editorRead('/timeline', project.signal);
    await vi.advanceTimersByTimeAsync(100);
    project.abort();
    await Promise.all([
      expect(pending).rejects.toMatchObject({ name: 'AbortError' }),
      vi.advanceTimersByTimeAsync(1000)
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
