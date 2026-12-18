import type { RecentResult } from '#shared/types/recent';
export default defineEventHandler(async (event): Promise<RecentResult> => {
  const {
    public: { apiBaseUrl: apiUrl }
  } = useRuntimeConfig(event);
  const page = Number(getQuery(event).page) || 1;
  const query = getQuery(event);
  const params = new URLSearchParams({
    page: String(page),
    trash: String(query.trash === 'true'),
    q: String(query.q ?? '')
      .trim()
      .slice(0, 100)
  });
  const cookie = sessionHeader(event);
  if (!cookie) return { kind: 'login' };

  try {
    const response = await fetch(`${apiUrl}/api/flows?${params}`, {
      headers: { Cookie: cookie },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000)
    });
    if (response.status === 401) return { kind: 'login' };
    if (!response.ok) return { kind: 'error' };
    const data = await response.json();
    return { kind: 'ready', ...data };
  } catch {
    return { kind: 'error' };
  }
});
