'use server';

import { revalidatePath } from 'next/cache';
import { apiUrl } from '@/lib/api-url';
import { getSessionCookieHeader } from '@/lib/session-cookie';

export async function deleteFlow(id: string): Promise<string | null> {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return '작업을 찾을 수 없어요.';
  }

  const cookie = await getSessionCookieHeader();
  if (!cookie) return '로그인 후 작업을 삭제할 수 있어요.';

  try {
    const response = await fetch(`${apiUrl}/api/flows/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000)
    });
    if (response.status === 401) return '다시 로그인한 뒤 시도해 주세요.';
    if (response.status === 404) return '작업을 찾을 수 없어요.';
    if (!response.ok) return '작업을 삭제하지 못했어요. 다시 시도해 주세요.';
  } catch {
    return '작업을 삭제하지 못했어요. 다시 시도해 주세요.';
  }

  revalidatePath('/');
  revalidatePath(`/flow/${id}`);
  revalidatePath('/edit');
  return null;
}
