'use client';

import { useEffect, useRef, useState } from 'react';
import { useStartFlow } from '@/features/ideation/use-start-flow';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { HypeCardLogo } from './hype-card-logo';

const examples = [
  ['h612', '경주 월정교에 밤이 내리면'],
  ['horizon', '강릉 안목해변, 파도 앞 커피 한 잔'],
  ['buro', '부산 흰여울길의 오후'],
  ['lumio', '제주 성산일출봉의 첫 햇살'],
  ['romer', '순천만 갈대밭에 부는 바람'],
  ['studio', '전주 한옥마을, 처마 아래 하룻밤'],
  ['auralis', '단양강 물길 따라 도담삼봉까지']
] as const;

export function InspirationCarousel() {
  const { startFlow, pending, error } = useStartFlow();
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const el = track.current!;
    function update() {
      setEdges({
        start: el.scrollLeft < 2,
        end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
      });
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, []);

  function slide(direction: number) {
    const el = track.current!;
    const cards = Array.from(
      el.children,
      (child) =>
        child.getBoundingClientRect().left - el.getBoundingClientRect().left
    );
    const offset =
      direction > 0 ? cards.find((x) => x > 2) : cards.findLast((x) => x < -2);
    if (offset !== undefined) el.scrollBy({ left: offset });
  }

  return (
    <section
      aria-labelledby="inspiration-title"
      className="mt-12 min-w-0 pb-6 sm:pl-7"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 id="inspiration-title" className="text-2xl font-normal">
          아이디어가 필요하신가요?
        </h2>
        <div className="flex gap-2">
          {(
            [
              [-1, ChevronLeft, '이전 예시', edges.start],
              [1, ChevronRight, '다음 예시', edges.end]
            ] as const
          ).map(([direction, Icon, label, disabled]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              disabled={disabled}
              onClick={() => slide(direction)}
              className="grid size-8 cursor-pointer place-items-center rounded-full hover:bg-white/10 disabled:cursor-default disabled:text-white/25 disabled:hover:bg-transparent"
            >
              <Icon size={18} />
            </button>
          ))}
        </div>
      </div>
      <div
        ref={track}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto motion-safe:scroll-smooth [scrollbar-width:none]"
      >
        {examples.map(([id, title]) => {
          const mobile = id === 'buro';
          return (
            <article
              key={id}
              className={
                'group relative isolate flex h-[360px] shrink-0 snap-start justify-center overflow-hidden rounded-2xl bg-black ' +
                (mobile
                  ? 'w-60 items-center p-6'
                  : 'w-80 max-w-[84vw] items-center p-6')
              }
            >
              <HypeCardLogo />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 grid size-11 -translate-1/2 place-items-center rounded-full border border-white/25 bg-black/50 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <Play className="size-4 translate-x-px fill-current" />
              </span>
              <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-linear-to-t from-black/60 via-black/30 to-transparent px-4 pt-6 pb-4">
                <h3 className="min-w-0 text-sm font-medium break-keep text-white">
                  {title}
                </h3>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    startFlow(
                      `「${title}」라는 제목으로 여행 홍보 영상을 만들어줘`
                    )
                  }
                  className="ml-auto shrink-0 rounded-full border border-white/25 bg-black/50 px-4 py-2 text-sm text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  따라하기
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}
