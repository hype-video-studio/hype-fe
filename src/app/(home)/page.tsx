import { Suspense } from 'react';
import { InspirationCarousel } from '@/features/home/components/inspiration-carousel';
import { ChatComposer } from '@/features/flow/components/chat-composer';
import { HeroMatrixLogo } from '@/features/home/components/hero-matrix-logo';
import { RecentHype } from '@/features/home/components/recent-hype';

export default function Home({ searchParams }: PageProps<'/'>) {
  return (
    <>
      <section className="flex flex-col items-center">
        <HeroMatrixLogo />
        <h1 className="mb-8 text-center text-[28px] font-medium tracking-tight break-keep text-slate-100">
          어떤 영상을 만들고 싶나요?
        </h1>
        <div className="w-full max-w-3xl">
          <ChatComposer busy={false} />
        </div>
      </section>
      <InspirationCarousel />
      <section
        aria-labelledby="recent-hype-title"
        className="mt-12 min-w-0 pb-6 sm:pl-7"
      >
        <h2 id="recent-hype-title" className="mb-4 text-2xl font-normal">
          최근 제작한 Hype
        </h2>
        <Suspense fallback={<output className="text-sm text-white/65">최근 작업을 불러오고 있어요.</output>}>
          <RecentHype searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}
