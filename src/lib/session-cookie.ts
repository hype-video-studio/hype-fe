import { cookies } from 'next/headers';

export async function getSessionCookieHeader() {
  const session = (await cookies()).get('HYPE_SESSION');
  return session?.value
    ? `HYPE_SESSION=${encodeURIComponent(session.value)}`
    : null;
}
