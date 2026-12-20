import { createApp } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { useStartFlow } from '~/composables/useStartFlow';
import { destinationError } from '#shared/prompt';

const push = vi.hoisted(() => vi.fn<(path: string) => Promise<unknown>>());
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('~/composables/useWorkspaceAccess', () => ({
  useWorkspaceAccess: () => ({
    offline: true,
    prepareSave: async () => 'ready'
  })
}));

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

function composer(response: unknown) {
  const post = vi.fn<() => Promise<unknown>>(async () => response);
  vi.stubGlobal('$fetch', post);
  vi.stubGlobal(
    'FormData',
    class {
      get() {
        return '비 오는 날 집에서 즐기는 따뜻한 차 한 잔';
      }
    }
  );
  const app = createApp({});
  app.provide('flow-form-result', null);
  const flow = app.runWithContext(() => useStartFlow('composer'));
  const submit = () => flow.submit(new Event('submit') as SubmitEvent);
  return { ...flow, submit, post };
}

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
  expect(flow.needsEntry.value).toBe(false);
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
  expect(flow.needsEntry.value).toBe(false);
  expect(push).not.toHaveBeenCalled();
});
