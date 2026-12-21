type Access = 'ready' | 'signed-out' | 'unavailable';

export const connectionError =
  '로컬 작업실에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';

export async function checkLocalSession(apiBaseUrl: string): Promise<Access> {
  if (window.location.origin !== new URL(apiBaseUrl).origin)
    return 'unavailable';
  const get = (path: string) =>
    fetch(path, {
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(4000)
    });

  async function check(): Promise<Access> {
    const response = await get('/api/auth/me');
    if (response.status === 401) return 'signed-out';
    if (!response.ok) return 'unavailable';
    const account = await response.json();
    return typeof account?.email === 'string' && account.email
      ? 'ready'
      : 'unavailable';
  }

  try {
    const access = await check();
    if (access !== 'signed-out') return access;
    // The local launcher's normal landing page renews stale cookies, but
    // respects an explicit sign-out. Never force sign-in or replay a write.
    const home = await get('/');
    if (!home.ok) return 'unavailable';
    return await check();
  } catch {
    return 'unavailable';
  }
}
