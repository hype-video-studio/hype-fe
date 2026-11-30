import { HomeComposer } from './home-composer';
import { HeroMatrixLogo } from './hero-matrix-logo';

export default function Home() {
  return (
    <section className="flex flex-1 flex-col items-center">
      <HeroMatrixLogo />
      <h1 className="mb-8 text-center text-[28px] font-medium tracking-tight break-keep text-slate-100">
        어떤 영상을 만들고 싶나요?
      </h1>
      <div className="w-full max-w-3xl">
        <HomeComposer />
      </div>
    </section>
  );
}
