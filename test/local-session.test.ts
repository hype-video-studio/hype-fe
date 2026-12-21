import { afterEach, expect, it, vi } from 'vitest';
import { checkLocalSession } from '~/utils/localSession';
const origin = 'http://127.0.0.1:13046';

afterEach(() => vi.unstubAllGlobals());

const signedIn = () => Response.json({ email: 'studio@example.test' });
const expired = () => new Response(null, { status: 401 });

function mockRequests(...responses: Response[]) {
  vi.stubGlobal('window', { location: { origin } });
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
  expect(await checkLocalSession(origin)).toBe('ready');
  expect(request).toHaveBeenCalledTimes(1);
});

it('lets the local landing page renew an expired session before writing', async () => {
  const request = mockRequests(expired(), new Response(), signedIn());
  expect(await checkLocalSession(origin)).toBe('ready');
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
  expect(await checkLocalSession(origin)).toBe('signed-out');
  expect(request).toHaveBeenCalledTimes(3);
});

it('distinguishes an outage or unexpected response from an expired session', async () => {
  for (const response of [
    new Response(null, { status: 503 }),
    new Response('<html>'),
    Response.json(null)
  ]) {
    const request = mockRequests(response);
    expect(await checkLocalSession(origin)).toBe('unavailable');
    expect(request).toHaveBeenCalledTimes(1);
  }
  const request = mockRequests(expired(), new Response(null, { status: 503 }));
  expect(await checkLocalSession(origin)).toBe('unavailable');
  expect(request).toHaveBeenCalledTimes(2);
  const disconnected = mockRequests();
  expect(await checkLocalSession(origin)).toBe('unavailable');
  expect(disconnected).toHaveBeenCalledTimes(1);
});

it('does not contact another origin', async () => {
  const request = mockRequests();
  expect(await checkLocalSession('http://127.0.0.1:13043')).toBe('unavailable');
  expect(request).not.toHaveBeenCalled();
});
