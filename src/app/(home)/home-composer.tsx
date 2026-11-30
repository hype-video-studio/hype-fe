'use client';

import { useRouter } from 'next/navigation';
import { ChatComposer } from '@/features/ideation/components/chat-composer';

export function HomeComposer() {
  const router = useRouter();

  function startFlow(prompt: string) {
    router.push(`/flow?${new URLSearchParams({ prompt })}`);
  }

  return <ChatComposer busy={false} onSubmit={startFlow} />;
}
