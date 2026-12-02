import { getIdeaLyrics } from '../mocks/mock-production';
import Image from 'next/image';
import { useId, type CSSProperties, type PointerEvent } from 'react';
import { IDEA_KIND_META } from './idea-kind-meta';
import type { Idea } from '../model';

// Discovery always proposes three ideas, so face-down cards can hold their
// slots before the ideas arrive.
const CARD_COUNT = 3;
// Full range of the hover tilt, split evenly around the card's centre.
const TILT_DEG = 8;
const TILT_PROPERTIES = ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y'];

type CardState = 'idle' | 'picked' | 'passed';

type IdeaChooserProps = {
  prompt: string;
  /** Null while ideas are still being discovered. */
  ideas: Idea[] | null;
  picked: Idea | null;
  onPick: (idea: Idea) => void;
};

export function IdeaChooser({
  prompt,
  ideas,
  picked,
  onPick
}: IdeaChooserProps) {
  const headingId = useId();
  const guide = !ideas
    ? '아이디어를 준비하고 있어요'
    : picked
      ? '이 아이디어로 제작을 시작할게요'
      : '마음에 드는 아이디어를 선택하세요';

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={!ideas}
      className={`flex flex-col items-center pt-2 pb-8 transition-opacity duration-300 ease-in sm:pt-4 ${
        picked ? 'opacity-0 delay-350' : ''
      }`}
    >
      <h1
        id={headingId}
        className="line-clamp-3 max-w-2xl px-10 text-center text-[22px] leading-snug font-medium tracking-tight text-balance whitespace-pre-wrap break-keep wrap-anywhere text-slate-100 sm:text-[26px]"
      >
        {prompt}
      </h1>
      {/* The status element stays mounted so screen readers announce each
          change; only the inner text is swapped to fade it in. */}
      <output className="mt-3 block text-[15px] break-keep text-white/50">
        <span
          key={guide}
          className="inline-block transition-opacity duration-500 starting:opacity-0"
        >
          {guide}
        </span>
      </output>

      <ul
        inert={picked !== null}
        className="-mx-4 mt-6 flex w-[calc(100%+2rem)] snap-x snap-mandatory scroll-px-4 justify-center-safe gap-4 overflow-x-auto px-4 py-4 [scrollbar-width:none] sm:-mx-5 sm:mt-8 sm:w-[calc(100%+2.5rem)] sm:scroll-px-5 sm:px-5 md:overflow-visible"
      >
        {Array.from({ length: ideas?.length ?? CARD_COUNT }, (_, index) => {
          const idea = ideas?.[index];
          return (
            <IdeaCard
              // Slots never reorder, and the face-down card must stay mounted
              // so it can flip over once its idea arrives.
              key={index}
              idea={idea}
              index={index}
              state={
                !picked
                  ? 'idle'
                  : picked.kind === idea?.kind
                    ? 'picked'
                    : 'passed'
              }
              onPick={onPick}
            />
          );
        })}
      </ul>
    </section>
  );
}

function IdeaCard({
  idea,
  index,
  state,
  onPick
}: {
  idea: Idea | undefined;
  index: number;
  state: CardState;
  onPick: (idea: Idea) => void;
}) {
  return (
    <li
      className={`flex w-[min(72vw,264px)] shrink-0 snap-center perspective-distant transition-[opacity,translate,scale,filter] duration-300 ease-out md:w-auto md:max-w-[264px] md:min-w-0 md:flex-1 ${
        state === 'passed'
          ? 'opacity-0 blur-[2px] motion-safe:translate-y-4 motion-safe:scale-95'
          : state === 'picked'
            ? 'motion-safe:-translate-y-2 motion-safe:scale-[1.03]'
            : idea
              ? ''
              : 'starting:opacity-0 motion-safe:starting:translate-y-3'
      }`}
      style={{ transitionDelay: idea ? undefined : `${index * 80}ms` }}
    >
      <div
        className={`grid w-full grid-cols-1 transform-3d transition-transform duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${
          idea ? '' : 'rotate-y-180'
        }`}
        style={{ transitionDelay: `${index * 110}ms` }}
      >
        <CardBack index={index} />
        {idea ? (
          <CardFront idea={idea} picked={state === 'picked'} onPick={onPick} />
        ) : (
          <span aria-hidden className="aspect-[5/8] [grid-area:1/1]" />
        )}
      </div>
    </li>
  );
}

function CardFront({
  idea,
  picked,
  onPick
}: {
  idea: Idea;
  picked: boolean;
  onPick: (idea: Idea) => void;
}) {
  const lyrics = getIdeaLyrics(idea);
  const lyricsId = useId();
  const kindId = useId();
  const titleId = useId();
  const hookId = useId();
  const actionId = useId();
  const { Icon, stroke, chipClass } = IDEA_KIND_META[idea.kind];

  // The tilt follows a mouse only; touch keeps the card flat.
  function tilt(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== 'mouse') return;
    const card = event.currentTarget;
    const { left, top, width, height } = card.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - left) / width));
    const y = Math.min(1, Math.max(0, (event.clientY - top) / height));
    card.style.setProperty('--tilt-x', `${(0.5 - y) * TILT_DEG}deg`);
    card.style.setProperty('--tilt-y', `${(x - 0.5) * TILT_DEG}deg`);
    card.style.setProperty('--glare-x', `${x * 100}%`);
    card.style.setProperty('--glare-y', `${y * 100}%`);
  }

  function resetTilt(card: HTMLElement) {
    for (const property of TILT_PROPERTIES) {
      card.style.removeProperty(property);
    }
  }

  return (
    <button
      type="button"
      aria-labelledby={`${actionId} ${kindId} ${titleId}`}
      aria-describedby={`${hookId} ${lyricsId}`}
      onClick={(event) => {
        // The row turns inert once a card is picked, so no pointerleave
        // would arrive to level the card.
        resetTilt(event.currentTarget);
        onPick(idea);
      }}
      onPointerMove={tilt}
      onPointerLeave={(event) => resetTilt(event.currentTarget)}
      style={{ '--kind': stroke } as CSSProperties}
      className="group/card relative flex cursor-pointer flex-col rounded-[22px] text-center perspective-distant backface-hidden [grid-area:1/1] self-stretch focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--kind)"
    >
      {/* Keep the button's hit area fixed while the card face moves. */}
      <span
        className={`pointer-events-none relative flex flex-1 flex-col overflow-clip rounded-[22px] bg-[#1c1c1e] p-2.5 ring-1 transition-[box-shadow,transform,translate,scale] duration-300 ease-out motion-safe:group-active/card:scale-[0.98] motion-safe:[transform:rotateX(var(--tilt-x,0deg))_rotateY(var(--tilt-y,0deg))] ${
          picked
            ? 'shadow-[0_28px_80px_-28px_var(--kind)] ring-(--kind)/80'
            : 'ring-white/[0.08] group-hover/card:shadow-[0_24px_64px_-32px_var(--kind)] group-hover/card:ring-(--kind)/45 motion-safe:group-hover/card:-translate-y-1.5'
        }`}
      >
        {/* Light catching the card where the pointer is. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_var(--glare-x,50%)_var(--glare-y,0%),rgb(255_255_255/0.09),transparent_60%)] opacity-0 transition-opacity duration-300 motion-safe:group-hover/card:opacity-100"
        />

        <span className="flex flex-1 flex-col px-2 pt-4 pb-1.5">
          <span
            id={kindId}
            className={`inline-flex w-fit self-center items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${chipClass}`}
          >
            <Icon aria-hidden className="size-3" />
            {idea.topic ?? idea.title}
          </span>
          <span
            id={titleId}
            className="mt-3 text-[17px] leading-snug font-semibold text-pretty break-keep text-white"
          >
            {idea.title}
          </span>
          <span
            id={hookId}
            className="mt-2 text-[13px] leading-relaxed text-pretty break-keep text-white/55"
          >
            {idea.hook}
          </span>
          <span
            id={lyricsId}
            className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-3 text-left"
          >
            <span className="text-xs font-semibold text-white/60">
              30초 가사 · {lyrics.title}
            </span>
            {lyrics.lines.map((line, index) => (
              <span
                key={index}
                className="text-[13px] leading-relaxed whitespace-pre-line break-keep wrap-anywhere text-white/85"
              >
                {line}
              </span>
            ))}
          </span>
          <span className="-mx-4.5 mt-auto flex justify-center pt-5">
            <span
              id={actionId}
              className="pointer-events-auto inline-flex min-h-11 w-1/2 items-center justify-center rounded-full bg-[#0091ff] px-2 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-[#269fff] group-active/card:bg-[#007edb]"
            >
              {picked ? '선택했어요' : '선택하기'}
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}

function CardBack({ index }: { index: number }) {
  return (
    <span
      aria-hidden
      className="relative min-h-full aspect-[5/8] w-full overflow-hidden rounded-[22px] bg-[#1c1c1e] ring-1 ring-white/[0.08] backface-hidden rotate-y-180 [grid-area:1/1]"
    >
      <span className="absolute inset-2.5 rounded-[14px] bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] bg-size-[14px_14px] ring-1 ring-white/[0.05] ring-inset" />
      <span className="absolute inset-0 flex items-center justify-center">
        <Image
          src="/images/brand/hype-header-logo.svg"
          alt=""
          width={610}
          height={417}
          className="h-auto w-16 opacity-40"
        />
      </span>
      <span
        className="absolute inset-0 bg-linear-to-r from-transparent via-white/[0.06] to-transparent motion-safe:animate-card-shimmer motion-reduce:hidden"
        style={{ animationDelay: `${index * 160}ms` }}
      />
    </span>
  );
}
