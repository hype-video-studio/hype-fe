<script setup lang="ts">
import { shallowRef, type CSSProperties } from 'vue';
const dotsClassName =
  "absolute inset-0 bg-[url('/images/brand/hype-header-logo.svg')] bg-contain bg-center bg-no-repeat [mask-image:radial-gradient(circle,#000_1.35px,transparent_1.75px)] mask-size-[5px_5px]";
type SpotlightStyle = CSSProperties & {
  '--spotlight-x': string;
  '--spotlight-y': string;
  '--rotate-x'?: string;
  '--rotate-y'?: string;
};
const spotlight = shallowRef<SpotlightStyle>();
function moveSpotlight(event: PointerEvent) {
  const { left, top, width, height } = (
    event.currentTarget as HTMLElement
  ).getBoundingClientRect();
  const x = event.clientX - left;
  const y = event.clientY - top;
  spotlight.value = {
    '--spotlight-x': `${x}px`,
    '--spotlight-y': `${y}px`,
    '--rotate-x': `${(0.5 - y / height) * 9}deg`,
    '--rotate-y': `${(x / width - 0.5) * 12}deg`
  };
}
function clearSpotlight() {
  spotlight.value = spotlight.value && {
    '--spotlight-x': spotlight.value['--spotlight-x'],
    '--spotlight-y': spotlight.value['--spotlight-y']
  };
}
</script>
<template>
  <div
    aria-hidden="true"
    class="pointer-events-auto relative mb-6 aspect-[610/417] w-[min(100%,clamp(13rem,64vw,23rem),max(10rem,46dvh))] shrink-0 before:pointer-events-none before:absolute before:inset-[-12%] before:bg-[radial-gradient(ellipse,#9425e519,transparent_70%)]"
    @pointermove="moveSpotlight"
    @pointerdown="moveSpotlight"
    @pointerleave="clearSpotlight"
    @pointercancel="clearSpotlight"
    @pointerup="
      (event) => {
        if (event.pointerType !== 'mouse') clearSpotlight();
      }
    "
    :style="spotlight"
  >
    <span
      class="pointer-events-none absolute inset-0 animate-hero-matrix-tilt [transform:perspective(720px)_rotateX(var(--rotate-x,0deg))_rotateY(var(--rotate-y,0deg))] transition-[transform] duration-200 ease-[ease-out] motion-reduce:animate-none motion-reduce:transform-none motion-reduce:transition-none"
      ><span :class="`${dotsClassName} opacity-80`" /><span
        class="absolute inset-0 animate-hero-matrix-sweep [mask-image:linear-gradient(118deg,transparent_39%,#000_49%,transparent_58%)] mask-size-[300%_100%] mask-no-repeat opacity-65 brightness-135 motion-reduce:hidden"
        ><span :class="dotsClassName" /></span
      ><span
        :class="`absolute inset-0 [mask-image:radial-gradient(circle_100px_at_var(--spotlight-x,50%)_var(--spotlight-y,50%),#000_15%,transparent)] brightness-165 transition-opacity duration-[160ms] ease-[ease-out] motion-reduce:transition-none ${spotlight?.['--rotate-x'] ? 'opacity-100' : 'opacity-0'}`"
        ><span :class="dotsClassName" /></span
    ></span>
  </div>
</template>
