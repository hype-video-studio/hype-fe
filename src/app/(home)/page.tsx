import { HypeCardLogo } from '@/features/home/components/hype-card-logo';
import { InspirationCarousel } from '@/features/home/components/inspiration-carousel';
import { ChatComposer } from '@/features/flow/components/chat-composer';
import { HeroMatrixLogo } from '@/features/home/components/hero-matrix-logo';

export default function Home() {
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
        <div className="relative isolate flex h-[360px] w-80 max-w-full items-center justify-center overflow-hidden rounded-2xl bg-black p-6">
          <HypeCardLogo />
          <p className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 via-black/30 to-transparent px-4 pt-6 pb-4 text-sm font-medium text-white">
            아직 제작한 Hype가 없습니다.
          </p>
        </div>
      </section>
    </>
  );
}
