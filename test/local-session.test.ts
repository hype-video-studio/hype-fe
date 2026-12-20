import { afterEach, expect, it, vi } from 'vitest';
import { checkLocalSession } from '~/utils/localSession';
import { useWorkspaceAccess } from '~/composables/useWorkspaceAccess';

afterEach(() => vi.unstubAllGlobals());

const signedIn = () => Response.json({ email: 'studio@example.test' });
const expired = () => new Response(null, { status: 401 });

function mockRequests(...responses: Response[]) {
  const request = vi.fn<typeof fetch>(async () => {
    const response = responses.shift();
    if (!response) throw new TypeError('offline');
    return response;
  });
  vi.stubGlobal('fetch', request);
  return request;
}

it('checks a working session without visiting the home page', async () => {
  const request = mockRequests(signedIn());
  expect(await checkLocalSession()).toBe('ready');
  expect(request).toHaveBeenCalledTimes(1);
});

it('lets the local landing page renew an expired session before writing', async () => {
  const request = mockRequests(expired(), new Response(), signedIn());
  expect(await checkLocalSession()).toBe('ready');
  const options = expect.objectContaining({
    mode: 'same-origin',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store'
  });
  expect(request.mock.calls).toEqual([
    ['/api/auth/me', options],
    ['/', options],
    ['/api/auth/me', options]
  ]);
});

it('does not force sign-in when the launcher keeps the user signed out', async () => {
  const request = mockRequests(expired(), new Response(), expired());
  expect(await checkLocalSession()).toBe('signed-out');
  expect(request).toHaveBeenCalledTimes(3);
});

it('distinguishes an outage or unexpected response from an expired session', async () => {
  for (const response of [
    new Response(null, { status: 503 }),
    new Response('<html>'),
    Response.json(null)
  ]) {
    const request = mockRequests(response);
    expect(await checkLocalSession()).toBe('unavailable');
    expect(request).toHaveBeenCalledTimes(1);
  }
  const request = mockRequests(expired(), new Response(null, { status: 503 }));
  expect(await checkLocalSession()).toBe('unavailable');
  expect(request).toHaveBeenCalledTimes(2);
  const disconnected = mockRequests();
  expect(await checkLocalSession()).toBe('unavailable');
  expect(disconnected).toHaveBeenCalledTimes(1);
});

it('leaves regular sign-in alone and does not contact another origin', async () => {
  const request = mockRequests();
  const config = (appUrl: string) =>
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: { appUrl, apiBaseUrl: appUrl }
    }));
  config('https://example.test');
  expect(await useWorkspaceAccess().prepareSave()).toBe('ready');
  config('http://127.0.0.1:13043');
  vi.stubGlobal('useState', () => ({ value: true }));
  vi.stubGlobal('window', { location: { origin: 'http://127.0.0.1:13046' } });
  expect(await useWorkspaceAccess().prepareSave()).toBe('unavailable');
  expect(request).not.toHaveBeenCalled();
});
