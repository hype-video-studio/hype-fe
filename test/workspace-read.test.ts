import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const session = { id: 'travel', editing: 'false' };
beforeEach(() => {
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler);
  vi.stubGlobal('getQuery', (query: unknown) => query);
  vi.stubGlobal('sessionHeader', () => 'session=fixture');
  vi.stubGlobal('createError', (error: unknown) => error);
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { apiBaseUrl: 'http://hype.invalid' }
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function workspace() {
  return (await import('../server/api/workspace.get')).default as unknown as (
    query: typeof session
  ) => Promise<unknown>;
}

it('starts the saved plan and studio reads together and never submits work', async () => {
  const { promise, resolve } = Promise.withResolvers<Response>();
  const fetcher = vi.fn<
    (url: string, options: RequestInit) => Promise<Response>
  >((url: string, _options: RequestInit) =>
    url.endsWith('/studio')
      ? promise
      : Promise.resolve(Response.json({ ideas: [] }))
  );
  vi.stubGlobal('fetch', fetcher);
  const read = await workspace();
  const result = read(session);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    'http://hype.invalid/api/flows/travel/studio',
    'http://hype.invalid/api/flows/travel'
  ]);
  for (const [, options] of fetcher.mock.calls) {
    expect(options).toEqual({
      headers: { cookie: 'session=fixture' },
      cache: 'no-store'
    });
  }
  resolve(Response.json({ selection: null }));
  expect(await result).toMatchObject({ view: { selection: null }, ideas: [] });
});

it('skips plan reads for an editor and preserves saved-job redirects', async () => {
  const fetcher = vi.fn<
    (url: string, options: RequestInit) => Promise<Response>
  >((url: string) =>
    Promise.resolve(
      url.endsWith('/studio')
        ? Response.json({ selection: { kind: 'A' } })
        : new Response(null, { status: 500 })
    )
  );
  vi.stubGlobal('fetch', fetcher);
  const read = await workspace();
  expect(await read({ ...session, editing: 'true' })).toMatchObject({
    view: { selection: { kind: 'A' } }
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(await read(session)).toEqual({ redirect: '/edit?flow=travel' });
});

it('restores conversation on a completed production link without issuing another generation request', async () => {
  const view = {
    selection: { ideaId: '1' },
    production: true,
    status: 'COMPLETE'
  };
  const thread = { turns: [{ message: '오사카의 야경을 보여 줘' }] };
  const fetcher = vi
    .fn<(url: string, options: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json(view))
    .mockResolvedValueOnce(Response.json({ thread }))
    .mockResolvedValueOnce(Response.json(view))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetcher);
  const read = await workspace();
  const editor = { ...session, editing: 'true' };
  expect(await read(editor)).toMatchObject({ view, thread });
  expect(await read(editor)).toMatchObject({ view, thread: null });
  expect(fetcher).toHaveBeenCalledTimes(4);
  for (const [, options] of fetcher.mock.calls)
    expect(options.method ?? 'GET').toBe('GET');
});

it('does not mistake a failed read for an empty, billable plan', async () => {
  vi.stubGlobal('fetch', (url: string) =>
    Promise.resolve(
      url.endsWith('/studio')
        ? Response.json({ selection: null })
        : new Response(null, { status: 503 })
    )
  );
  const read = await workspace();
  await expect(read(session)).rejects.toMatchObject({ statusCode: 503 });
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(null, { status: 401 }))
  );
  expect(await read(session)).toEqual({ redirect: '/' });
});
