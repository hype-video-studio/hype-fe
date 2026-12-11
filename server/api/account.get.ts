export default defineEventHandler(async (event) => {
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
    const user = await response.json();
    return typeof user.email === 'string'
      ? user.email
      : user.email === null && typeof user.id === 'number'
        ? '게스트'
        : null;
  } catch {
    return null;
  }
});
