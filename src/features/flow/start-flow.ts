'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { apiUrl } from '@/lib/api-url';
import { getSessionCookieHeader } from '@/lib/session-cookie';

export async function startFlow(_previousError: string, formData: FormData) {
  const value = formData.get('prompt');
  const prompt = typeof value === 'string' ? value.trim() : '';
  if (!prompt) return '영상 주제를 입력해 주세요.';

  const cookie = await getSessionCookieHeader();
  const loginError = '로그인 후 주제를 저장할 수 있습니다.';
  if (!cookie) return loginError;

  let id: string;
  try {
    const response = await fetch(`${apiUrl}/api/flows`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    });
    if (response.status === 401) return loginError;
    if (!response.ok) throw new Error();

    const result = await response.json();
    if (typeof result?.id !== 'string' || !result.id) throw new Error();
    id = result.id;
  } catch {
    return '주제를 저장하지 못했습니다. 다시 시도해 주세요.';
  }

  revalidatePath('/');
  redirect(`/flow/${encodeURIComponent(id)}`);
}
