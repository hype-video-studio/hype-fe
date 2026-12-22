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
    query: typeof session & { version?: string; handoff?: string }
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
      cache: 'no-store',
      redirect: 'error',
      signal: expect.any(AbortSignal)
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
  const timeline = { sourceCuts: [], arrangement: { revision: 2 } };
  const production = { phase: 'COMPLETE', ideaId: '1' };
  let failHistory = false;
  const fetcher = vi.fn<
    (url: string, options: RequestInit) => Promise<Response>
  >(async (url: string) => {
    if (url.endsWith('/studio')) return Response.json(view);
    if (url.endsWith('/timeline')) return Response.json(timeline);
    if (url.endsWith('/production'))
      return Response.json({ csrf: 'private', state: production });
    if (url.endsWith('/media')) return Response.json([]);
    if (url.endsWith('/audio-edit')) return new Response(null, { status: 404 });
    return failHistory
      ? new Response(null, { status: 503 })
      : Response.json({ thread });
  });
  vi.stubGlobal('fetch', fetcher);
  const read = await workspace();
  const editor = { ...session, editing: 'true' };
  const first = await read(editor);
  expect(first).toMatchObject({
    view,
    thread,
    editor: { audio: null, timeline, media: [] },
    production
  });
  expect(JSON.stringify(first)).not.toContain('private');
  expect(new Set(fetcher.mock.calls.map(([url]) => url)).size).toBe(6);
  expect(fetcher).toHaveBeenCalledTimes(6);
  failHistory = true;
  expect(await read(editor)).toMatchObject({ view, thread: null });
  for (const [, options] of fetcher.mock.calls) {
    expect(options.method ?? 'GET').toBe('GET');
    expect(options.headers).toEqual({ cookie: 'session=fixture' });
  }
  fetcher.mockClear();
  expect(await read({ ...editor, handoff: 'true' })).toMatchObject({ view });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('loads the selected version and lets only failed resources retry', async () => {
  const view = {
    status: 'COMPLETE',
    selection: {},
    renders: { versions: [{ id: 'preview' }], published: 'main' }
  };
  const fetcher = vi.fn<(url: string) => Promise<Response>>(
    async (url: string) => {
      if (url.endsWith('/studio')) return Response.json(view);
      if (url.endsWith('/timeline?version=preview'))
        return Response.json({ original: {} });
      if (url.endsWith('/audio-edit')) return Response.json({ media: [] });
      return new Response(null, { status: 503 });
    }
  );
  vi.stubGlobal('fetch', fetcher);
  const read = await workspace();
  expect(
    await read({ ...session, editing: 'true', version: 'preview' })
  ).toMatchObject({
    editor: {
      timeline: { original: {} },
      audio: { media: [] },
      media: undefined
    }
  });
  expect(fetcher).toHaveBeenCalledTimes(4);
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

it('resumes a saved production without leaking credentials or fetching editor resources', async () => {
  const state = { ideaId: 'chosen', phase: 'REVIEW', revision: 'r1' };
  const fetcher = vi.fn<(url: string) => Promise<Response>>(
    async (url: string) => {
      if (url.endsWith('/studio'))
        return Response.json({
          production: true,
          selection: { ideaId: 'chosen' }
        });
      if (url.endsWith('/production'))
        return Response.json({ csrf: 'secret-token', state });
      return Response.json({ ideas: [] });
    }
  );
  vi.stubGlobal('fetch', fetcher);
  const read = await workspace();
  const result = await read(session);
  expect(result).toMatchObject({ production: state, ideas: [] });
  expect(JSON.stringify(result)).not.toContain('secret-token');
  expect(fetcher).toHaveBeenCalledTimes(3);
});
