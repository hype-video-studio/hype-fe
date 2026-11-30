'use client';

import { useRouter } from 'next/navigation';
import { ChatComposer } from '@/features/ideation/components/chat-composer';
import { HeroMatrixLogo } from './hero-matrix-logo';

export default function Home() {
  const router = useRouter();

  function startFlow(prompt: string) {
    router.push(`/flow?${new URLSearchParams({ prompt })}`);
  }

  return (
    <section className="flex flex-1 flex-col items-center justify-center">
      <HeroMatrixLogo />
      <h1 className="mb-8 text-center text-[28px] font-medium tracking-tight break-keep text-slate-100">
        어떤 영상을 만들고 싶나요?
      </h1>
      <div className="w-full max-w-3xl">
        <ChatComposer busy={false} onSubmit={startFlow} />
      </div>
    </section>
  );
}
