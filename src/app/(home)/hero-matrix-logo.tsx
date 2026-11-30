'use client';

import type { PointerEvent } from 'react';
import './hero-matrix-logo.css';

export function HeroMatrixLogo() {
  function moveSpotlight(event: PointerEvent<HTMLDivElement>) {
    const logo = event.currentTarget;
    const { left, top, width, height } = logo.getBoundingClientRect();
    const x = event.clientX - left;
    const y = event.clientY - top;
    logo.style.setProperty('--spotlight-x', `${x}px`);
    logo.style.setProperty('--spotlight-y', `${y}px`);
    logo.style.setProperty('--rotate-x', `${(0.5 - y / height) * 9}deg`);
    logo.style.setProperty('--rotate-y', `${(x / width - 0.5) * 12}deg`);
    logo.style.setProperty('--spotlight-opacity', '1');
  }

  function clearSpotlight(event: PointerEvent<HTMLDivElement>) {
    const { style } = event.currentTarget;
    style.removeProperty('--spotlight-opacity');
    style.removeProperty('--rotate-x');
    style.removeProperty('--rotate-y');
  }

  return (
    <div
      aria-hidden="true"
      className="hero-matrix-logo pointer-events-auto mb-6 shrink-0"
      onPointerMove={moveSpotlight}
      onPointerDown={moveSpotlight}
      onPointerLeave={clearSpotlight}
      onPointerCancel={clearSpotlight}
      onPointerUp={(event) => {
        if (event.pointerType !== 'mouse') clearSpotlight(event);
      }}
    >
      <span className="hero-matrix-logo-artwork">
        <span className="hero-matrix-logo-dots hero-matrix-logo-base" />
        <span className="hero-matrix-logo-sweep">
          <span className="hero-matrix-logo-dots" />
        </span>
        <span className="hero-matrix-logo-spotlight">
          <span className="hero-matrix-logo-dots" />
        </span>
      </span>
    </div>
  );
}
