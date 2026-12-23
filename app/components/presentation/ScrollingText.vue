<script setup lang="ts">
const props = defineProps<{ label: string; speed?: number }>();

const viewport = useTemplateRef('viewport');
const track = useTemplateRef('track');
const visible = ref(false);
let observer: IntersectionObserver | undefined;
let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  const content = track.value!;
  resizeObserver = new ResizeObserver(([entry]) => {
    // One loop travels the height of one of the two identical copies.
    const speed = props.speed ?? (window.innerWidth < 640 ? 24 : 36);
    content.style.animationDuration = `${entry.contentRect.height / 2 / speed}s`;
  });
  resizeObserver.observe(content);
  observer = new IntersectionObserver(([entry]) => {
    visible.value = entry.isIntersecting;
  });
  observer.observe(viewport.value!);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  resizeObserver?.disconnect();
});
</script>

<template>
  <div
    ref="viewport"
    tabindex="0"
    :aria-label="label"
    role="region"
    class="group relative w-full overflow-hidden rounded-lg outline-system-blue-contrast motion-safe:[mask-image:linear-gradient(transparent,#000_var(--fade),#000_calc(100%_-_var(--fade)),transparent)] motion-reduce:overflow-y-auto"
  >
    <div
      ref="track"
      class="absolute inset-x-0 top-0 group-focus-visible:[animation-play-state:paused] motion-safe:top-(--fade)"
      :class="{ 'motion-safe:animate-prompt-scroll': visible }"
    >
      <div
        v-for="copy in 2"
        :key="copy"
        :aria-hidden="copy === 2"
        :class="{ 'motion-reduce:hidden': copy === 2 }"
      >
        <slot />
      </div>
    </div>
  </div>
</template>
