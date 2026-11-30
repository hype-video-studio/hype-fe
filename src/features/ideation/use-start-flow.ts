'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export function useStartFlow() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');

  function startFlow(prompt: string) {
    setError('');
    startTransition(async () => {
      try {
        const response = await fetch(`${apiUrl}/api/flows`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt })
        });
        if (response.status === 401) {
          setError('로그인 후 주제를 저장할 수 있습니다.');
          return;
        }
        if (!response.ok) throw new Error();
        const { id } = await response.json();
        startTransition(() => router.push(`/flow/${id}`));
      } catch {
        setError('주제를 저장하지 못했습니다. 다시 시도해 주세요.');
      }
    });
  }

  return { startFlow, pending, error };
}
