import { afterEach, expect, it, vi } from 'vitest';
import {
  requestExport,
  type ExportOptions
} from '~/utils/editor/requestExport';

const endpoint = '/studio/audio-edit';
const options: ExportOptions = {
  version: 'picture',
  timelineRevision: 4,
  burnCaptions: false,
  bundle: true,
  resolution: 'FHD'
};
afterEach(() => vi.unstubAllGlobals());

it('exports the saved audio and picture versions together and encodes downloads', async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
    Response.json({
      id: 'movie/1',
      version: 'saved copy',
      captions: true,
      resolution: 'FHD'
    })
  );
  vi.stubGlobal('fetch', fetcher);
  const { signal } = new AbortController();
  const result = await requestExport(endpoint, 3, options, signal);
  expect(result).toEqual({
    href: endpoint + '/versions/saved%20copy/bundle',
    caption: endpoint + '/exports/movie%2F1/captions'
  });
  expect(fetcher).toHaveBeenCalledWith(
    endpoint + '/exports',
    expect.objectContaining({
      method: 'POST',
      credentials: 'include',
      signal
    })
  );
  expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
    revision: 3,
    pictureVersion: 'picture',
    timelineRevision: 4,
    burnCaptions: false,
    resolution: 'FHD'
  });
});

it('allows legacy HD responses but refuses an unintended resolution downgrade', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json({ id: 'movie' }))
  );
  const { signal } = new AbortController();
  await expect(requestExport(endpoint, 3, options, signal)).rejects.toThrow(
    '해상도'
  );
  expect(
    await requestExport(endpoint, 3, { ...options, resolution: 'HD' }, signal)
  ).toEqual({
    href: endpoint + '/exports/movie',
    caption: null
  });
});

it.each([
  [409, '다른 창'],
  [429, '다른 영상'],
  [422, '파일과 길이'],
  [500, '내보내지 못했어요']
] as const)(
  'reports HTTP %i without resubmitting an export',
  async (status, message) => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status }));
    vi.stubGlobal('fetch', fetcher);
    await expect(
      requestExport(endpoint, 3, options, new AbortController().signal)
    ).rejects.toThrow(message);
    expect(fetcher).toHaveBeenCalledTimes(1);
  }
);

it('distinguishes missing faces from other export failures', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(Response.json({ reason: 'NO_FACES' }, { status: 422 }))
  );
  await expect(
    requestExport(endpoint, 3, options, new AbortController().signal)
  ).rejects.toThrow('얼굴을 찾지 못했어요');
});
