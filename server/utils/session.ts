import { getCookie, type H3Event } from 'h3';
export function sessionHeader(event: H3Event) {
  const value = getCookie(event, 'HYPE_SESSION');
  return value ? 'HYPE_SESSION=' + encodeURIComponent(value) : null;
}

export async function sessionProfile(event: H3Event) {
  const {
    public: { apiBaseUrl: apiUrl }
  } = useRuntimeConfig(event);
  const cookie = sessionHeader(event);
  if (!cookie) return null;

  try {
    const response = await fetch(`${apiUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(3000)
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}
