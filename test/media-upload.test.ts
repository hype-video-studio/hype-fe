import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadFiles } from '~/utils/editor/mediaUpload';

const named = (name: string) => new File(['data'], name);
const response = (name: string) => Response.json({ name }, { status: 201 });
afterEach(() => vi.unstubAllGlobals());

describe('media imports', () => {
  it('continues after local validation or a single corrupt file without re-posting anything', async () => {
    const fetcher = vi
      .fn<(url: string, options: { body: File }) => Promise<Response>>()
      .mockResolvedValueOnce(response('처음.jpg'))
      .mockResolvedValueOnce(new Response('', { status: 422 }))
      .mockResolvedValueOnce(response('마지막.mp4'));
    vi.stubGlobal('fetch', fetcher);
    const received: string[] = [];
    const files = ['처음.jpg', '문서.txt', '손상.jpg', '마지막.mp4'].map(named);
    const error = await uploadFiles(
      'visual',
      '/media',
      files,
      0,
      new AbortController().signal,
      (asset) => received.push(asset.name)
    );
    expect(received).toEqual(['처음.jpg', '마지막.mp4']);
    expect(fetcher.mock.calls.map((call) => call[1].body.name)).toEqual([
      '처음.jpg',
      '손상.jpg',
      '마지막.mp4'
    ]);
    expect(error).toContain('4개 중 2개');
  });

  it('stops at the project limit before starting another upload', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response('first.wav'));
    vi.stubGlobal('fetch', fetcher);
    const error = await uploadFiles(
      'audio',
      '/media',
      [named('first.wav'), named('next.mp3')],
      11,
      new AbortController().signal,
      vi.fn<() => void>()
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(error).toContain('12개');
  });

  it.each([401, 409, 429, 503])(
    'stops without automatic retries after HTTP %i',
    async (status) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response('', { status }));
      vi.stubGlobal('fetch', fetcher);
      const add = vi.fn<() => void>();
      const error = await uploadFiles(
        'audio',
        '/media',
        [named('one.mp3'), named('two.mp3')],
        0,
        new AbortController().signal,
        add
      );
      expect(error).toBeTruthy();
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(add).not.toHaveBeenCalled();
    }
  );

  it('never adds an in-flight file or starts the next file after a project switch', async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<typeof fetch>(async () => {
      controller.abort();
      return response('one.jpg');
    });
    vi.stubGlobal('fetch', fetcher);
    const add = vi.fn<() => void>();
    const error = await uploadFiles(
      'visual',
      '/media',
      [named('one.jpg'), named('two.jpg')],
      0,
      controller.signal,
      add
    );
    expect(error).toBe('');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(add).not.toHaveBeenCalled();
  });
});
