import { effectScope, nextTick, ref } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { useEditorResource } from '~/composables/editor/useEditorResource';

vi.mock('vue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue')>()),
  onMounted: (run: () => void) => run()
}));

afterEach(() => vi.unstubAllGlobals());

it('isolates the active library from slow responses on project changes and unmount', async () => {
  const first = Promise.withResolvers<Response>();
  const second = Promise.withResolvers<Response>();
  const fetcher = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  vi.stubGlobal('fetch', fetcher);
  const url = ref<string | null>(null);
  const handlers = {
    reset: vi.fn<() => void>(),
    receive: vi.fn<(value: unknown, url: string) => void>(),
    failed: vi.fn<() => void>()
  };
  const scope = effectScope();
  const source = scope.run(() => useEditorResource(() => url.value, handlers))!;
  try {
    expect(fetcher).not.toHaveBeenCalled();
    url.value = '/first';
    await nextTick();
    const old = source.signal;
    url.value = '/second';
    await nextTick();
    expect(old.aborted).toBe(true);
    expect(source.signal.aborted).toBe(false);
    first.resolve(Response.json(['old']));
    second.resolve(Response.json(['new']));
    await vi.waitFor(() => expect(source.loading.value).toBe(false));
    expect(handlers.receive).toHaveBeenCalledExactlyOnceWith(
      ['new'],
      '/second'
    );
    expect(handlers.failed).not.toHaveBeenCalled();
  } finally {
    scope.stop();
  }
  expect(source.signal.aborted).toBe(true);
});

it('keeps the current draft on a failed reload and lets optional endpoints handle 404', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ revision: 1 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', fetcher);
  const handlers = {
    reset: vi.fn<() => void>(),
    receive: vi.fn<(value: unknown, url: string) => void>(),
    failed: vi.fn<() => void>(),
    missing: vi.fn<() => void>()
  };
  const scope = effectScope();
  const source = scope.run(() =>
    useEditorResource(() => '/timeline', handlers)
  )!;
  try {
    await vi.waitFor(() => expect(handlers.receive).toHaveBeenCalledTimes(1));
    source.reload();
    await vi.waitFor(() => expect(handlers.failed).toHaveBeenCalledTimes(1));
    expect(handlers.reset).toHaveBeenCalledTimes(1);
    source.reload();
    await vi.waitFor(() => expect(handlers.missing).toHaveBeenCalledTimes(1));
    expect(handlers.failed).toHaveBeenCalledTimes(1);
    expect(source.loading.value).toBe(false);
  } finally {
    scope.stop();
  }
});

it('uses the initial server result once and still reloads on version changes', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ revision: 3 }));
  vi.stubGlobal('fetch', fetcher);
  const url = ref('/timeline?version=a');
  const handlers = {
    reset: vi.fn<() => void>(),
    receive: vi.fn<(value: unknown, url: string) => void>(),
    failed: vi.fn<() => void>()
  };
  const scope = effectScope();
  const source = scope.run(() =>
    useEditorResource(() => url.value, handlers, { revision: 2 })
  )!;
  try {
    expect(handlers.receive).toHaveBeenCalledExactlyOnceWith(
      { revision: 2 },
      url.value
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(source.signal.aborted).toBe(false);
    url.value = '/timeline?version=b';
    await vi.waitFor(() =>
      expect(handlers.receive).toHaveBeenLastCalledWith(
        { revision: 3 },
        url.value
      )
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  } finally {
    scope.stop();
  }
});
