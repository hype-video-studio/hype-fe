import { createApp } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { useStartFlow } from '~/composables/flow/useStartFlow';
import { destinationError } from '#shared/prompt';
import { createFlow } from '../server/utils/create-flow';

const push = vi.hoisted(() => vi.fn<(path: string) => Promise<unknown>>());
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

type StartBody = { prompt: string; requestId: string };

function composer(response: unknown) {
  let prompt = '경주 야경';
  const post = vi.fn<
    (url: string, options: { body: StartBody }) => Promise<unknown>
  >(async () => response);
  vi.stubGlobal('$fetch', post);
  vi.stubGlobal(
    'FormData',
    class {
      get() {
        return prompt;
      }
    }
  );
  const app = createApp({});
  app.provide('flow-form-result', null);
  const flow = app.runWithContext(() => useStartFlow());
  const submit = () => flow.submit(new Event('submit') as SubmitEvent);
  return {
    ...flow,
    submit,
    post,
    setPrompt: (value: string) => (prompt = value)
  };
}

it('retries the same creation after a lost response and retires the ID on success', async () => {
  const flow = composer({ id: 'original' });
  flow.post.mockRejectedValueOnce(new TypeError('connection lost'));
  expect(await flow.submit()).toBeFalsy();
  expect(push).not.toHaveBeenCalled();
  const first = flow.post.mock.calls[0]![1].body;
  expect(first).toEqual({ prompt: '경주 야경', requestId: expect.any(String) });
  expect(await flow.submit()).toBe(true);
  expect(flow.post.mock.calls[1]![1].body).toEqual(first);
  expect(push).toHaveBeenCalledExactlyOnceWith('/flow/original');
  await flow.submit();
  expect(flow.post.mock.calls[2]![1].body.requestId).not.toBe(first.requestId);
});

it('keeps a failed request only for that form and submitted topic', async () => {
  const flow = composer({ error: 'failed' });
  await flow.submit();
  flow.setPrompt('  경주 야경  ');
  await flow.submit();
  flow.setPrompt('부산 야경');
  await flow.submit();
  const [first, retry, changed] = flow.post.mock.calls.map(
    ([, options]) => options.body.requestId
  );
  expect(retry).toBe(first);
  expect(changed).not.toBe(first);
  const other = composer({ id: 'new' });
  other.setPrompt('부산 야경');
  await other.submit();
  expect(other.post.mock.calls[0]![1].body.requestId).not.toBe(changed);
});

it('forwards request IDs from /api/start to /api/flows and preserves legacy requests', async () => {
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler);
  vi.stubGlobal('getHeader', () => 'application/json');
  vi.stubGlobal('readBody', (body: unknown) => body);
  vi.stubGlobal('createFlow', createFlow);
  vi.stubGlobal('sessionHeader', () => 'session=fixture');
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { apiBaseUrl: 'http://hype.invalid' }
  }));
  const backend = vi.fn<typeof fetch>(async () =>
    Response.json({ id: 'saved' })
  );
  vi.stubGlobal('fetch', backend);
  const start = (await import('../server/api/start.post'))
    .default as unknown as (body: {
    prompt: string;
    requestId?: string;
  }) => Promise<unknown>;
  for (const body of [
    { prompt: '경주 야경', requestId: crypto.randomUUID() },
    { prompt: '경주 야경' }
  ]) {
    expect(await start(body)).toEqual({ id: 'saved' });
    expect(backend).toHaveBeenLastCalledWith(
      'http://hype.invalid/api/flows',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(body) })
    );
  }
});

it('keeps the saved project when a previous tab cannot load the new route bundle', async () => {
  push.mockRejectedValueOnce(
    new TypeError('Failed to fetch dynamically imported module')
  );
  const flow = composer({ id: 'saved-id' });
  expect(await flow.submit()).toBe(true);
  expect(flow.error.value).toBe('');
  expect(flow.savedHref.value).toBe('/flow/saved-id');
  expect(flow.pending.value).toBe(false);
  expect(flow.post).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledExactlyOnceWith('/flow/saved-id');
});

it('offers the existing link on cancelled navigation and clears it on normal navigation', async () => {
  push.mockResolvedValueOnce(new Error('cancelled'));
  const flow = composer({ id: 'saved-id' });
  expect(await flow.submit()).toBe(true);
  expect(flow.savedHref.value).toBe('/flow/saved-id');
  const other = composer({ id: 'another' });
  expect(await other.submit()).toBe(true);
  expect(other.savedHref.value).toBe('');
  expect(other.error.value).toBe('');
});

it('reports real save failures and does not navigate or discard the draft', async () => {
  for (const response of [
    {},
    { id: '' },
    { error: '주제를 확인해 주세요.' },
    null
  ]) {
    const flow = composer(response);
    expect(await flow.submit()).toBeFalsy();
    expect(flow.error.value).toBeTruthy();
    expect(flow.pending.value).toBe(false);
  }
  const offline = composer(null);
  offline.post.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  expect(await offline.submit()).toBeFalsy();
  expect(offline.error.value).toContain('주제를 저장하지 못했습니다');
  expect(push).not.toHaveBeenCalled();
});

it('keeps a refused topic on the form without a login prompt or navigation', async () => {
  const flow = composer({ error: destinationError });
  expect(await flow.submit()).toBeFalsy();
  expect(flow.error.value).toBe(destinationError);
  expect(flow.savedHref.value).toBe('');
  expect(push).not.toHaveBeenCalled();
});

it('blocks duplicate submissions until navigation has settled', async () => {
  const navigation = Promise.withResolvers<void>();
  push.mockReturnValueOnce(navigation.promise);
  const flow = composer({ id: 'saved-id' });
  const saved = flow.submit();
  await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(1));
  await flow.submit();
  navigation.resolve();
  expect(await saved).toBe(true);
  expect(flow.post).toHaveBeenCalledTimes(1);
});

it('offers an alternative without saving or submitting a second topic', async () => {
  const flow = composer({
    error: '맛집 추천은 지원하지 않아요.',
    suggestion: '서울 먹거리 골목'
  });
  expect(await flow.submit()).toBeFalsy();
  expect(flow.suggestion.value).toBe('서울 먹거리 골목');
  expect(flow.post).toHaveBeenCalledTimes(1);
  expect(push).not.toHaveBeenCalled();
});
