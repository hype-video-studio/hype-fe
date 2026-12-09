import { getSessionCookieHeader } from '@/lib/session-cookie';
import { notFound, redirect } from 'next/navigation';
import { studioUrl, type StudioView } from './studio';

export async function loadStudio(id: string): Promise<StudioView> {
  const cookie = await getSessionCookieHeader();
  if (!cookie) redirect('/');
  const response = await fetch(studioUrl(id), {
    headers: { Cookie: cookie },
    cache: 'no-store'
  });
  if (response.status === 401) redirect('/');
  if (response.status === 400 || response.status === 404) notFound();
  if (!response.ok) throw new Error('저장된 주제를 불러오지 못했습니다.');
  return response.json();
}
