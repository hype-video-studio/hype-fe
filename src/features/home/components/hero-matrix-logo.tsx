'use client';

import { useState, type CSSProperties, type PointerEvent } from 'react';

const dotsClassName =
  "absolute inset-0 bg-[url('/images/brand/hype-header-logo.svg')] bg-contain bg-center bg-no-repeat [mask-image:radial-gradient(circle,#000_1.35px,transparent_1.75px)] mask-size-[5px_5px]";

type SpotlightStyle = CSSProperties & {
  '--spotlight-x': string;
  '--spotlight-y': string;
  '--rotate-x'?: string;
  '--rotate-y'?: string;
};

export function HeroMatrixLogo() {
  const [spotlight, setSpotlight] = useState<SpotlightStyle>();

  function moveSpotlight(event: PointerEvent<HTMLDivElement>) {
    const { left, top, width, height } =
      event.currentTarget.getBoundingClientRect();
    const x = event.clientX - left;
    const y = event.clientY - top;
    setSpotlight({
      '--spotlight-x': `${x}px`,
      '--spotlight-y': `${y}px`,
      '--rotate-x': `${(0.5 - y / height) * 9}deg`,
      '--rotate-y': `${(x / width - 0.5) * 12}deg`
    });
  }

  function clearSpotlight() {
    setSpotlight(
      (current) =>
        current && {
          '--spotlight-x': current['--spotlight-x'],
          '--spotlight-y': current['--spotlight-y']
        }
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-auto relative mb-6 aspect-[610/417] w-[min(100%,clamp(13rem,64vw,23rem),max(10rem,46dvh))] shrink-0 before:pointer-events-none before:absolute before:inset-[-12%] before:bg-[radial-gradient(ellipse,#9425e519,transparent_70%)]"
      onPointerMove={moveSpotlight}
      onPointerDown={moveSpotlight}
      onPointerLeave={clearSpotlight}
      onPointerCancel={clearSpotlight}
      onPointerUp={(event) => {
        if (event.pointerType !== 'mouse') clearSpotlight();
      }}
      style={spotlight}
    >
      <span className="pointer-events-none absolute inset-0 animate-hero-matrix-tilt [transform:perspective(720px)_rotateX(var(--rotate-x,0deg))_rotateY(var(--rotate-y,0deg))] transition-[transform] duration-200 ease-[ease-out] motion-reduce:animate-none motion-reduce:transform-none motion-reduce:transition-none">
        <span className={`${dotsClassName} opacity-80`} />
        <span className="absolute inset-0 animate-hero-matrix-sweep [mask-image:linear-gradient(118deg,transparent_39%,#000_49%,transparent_58%)] mask-size-[300%_100%] mask-no-repeat opacity-65 brightness-135 motion-reduce:hidden">
          <span className={dotsClassName} />
        </span>
        <span
          className={`absolute inset-0 [mask-image:radial-gradient(circle_100px_at_var(--spotlight-x,50%)_var(--spotlight-y,50%),#000_15%,transparent)] brightness-165 transition-opacity duration-[160ms] ease-[ease-out] motion-reduce:transition-none ${spotlight?.['--rotate-x'] ? 'opacity-100' : 'opacity-0'}`}
        >
          <span className={dotsClassName} />
        </span>
      </span>
    </div>
  );
}
