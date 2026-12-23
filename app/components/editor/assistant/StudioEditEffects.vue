<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { MousePointer2, Music2, Captions, Film, Check } from '@lucide/vue';
import type { EditStep } from '~/utils/editor/assistant/plan';

const props = defineProps<{
  cursor: { x: number; y: number; label: string; flip: boolean };
  highlight: {
    left: string;
    top: string;
    width: string;
    height: string;
  } | null;
  desktop: boolean;
  scene: number;
  locating: boolean;
  step: EditStep;
  index: number;
  count: number;
  changed: boolean;
  meter: number | null;
}>();
const mode = computed(() =>
  props.locating
    ? 'scene'
    : props.step.action.kind.includes('CAPTION')
      ? 'caption'
      : /^(?:VOLUME|MUSIC_IN|MUSIC_OUT|MUTE|SONG|ORIGINAL|MIX)$/.test(
            props.step.action.kind
          )
        ? 'sound'
        : 'picture'
);
const title = computed(() => {
  if (props.locating) return props.scene + '번 장면';
  if (props.step.action.kind === 'CAPTION') return '자막 입력';
  if (props.meter !== null) return '음량';
  return props.step.title.split(' · ')[0];
});
const level = ref<number | null>(null);
const typing = computed(
  () => props.changed && props.step.action.kind === 'CAPTION'
);
// Let the animated handle follow only the proposed value, never the real pointer.
watch(
  () => props.meter,
  (next, previous, cleanup) => {
    if (next == null || previous == null || next === previous) {
      level.value = next;
      return;
    }
    const begin = performance.now(),
      from = previous,
      delta = next - from;
    let raf = 0;
    function draw(now: number) {
      const t = Math.min(
        1,
        Math.max(0, (now - begin) / (props.count > 4 ? 430 : 740))
      );
      level.value = Math.round(from + delta * (1 - (1 - t) ** 3));
      if (t < 1) raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    cleanup(() => cancelAnimationFrame(raf));
  },
  { immediate: true }
);
</script>
<template>
  <div
    aria-hidden="true"
    data-edit-guide
    :data-guide-mode="mode"
    :data-typing="typing || undefined"
    class="pointer-events-none absolute inset-0 z-50 overflow-hidden select-none"
  >
    <div v-if="highlight" class="guide-highlight" :style="highlight">
      <div class="guide-shine" :key="index + mode" />
    </div>
    <div
      class="guide-pointer"
      :style="{
        transform: 'translate3d(' + cursor.x + 'px,' + cursor.y + 'px,0)'
      }"
    >
      <MousePointer2
        class="guide-arrow"
        :class="{ 'guide-press': changed }"
        :size="desktop ? 29 : 23"
        :stroke-width="1.6"
      />
      <div
        v-if="desktop && cursor.label"
        class="guide-callout"
        :class="{ 'guide-flip': cursor.flip, 'guide-below': cursor.y < 78 }"
      >
        <span :key="index + mode" class="guide-label">
          <Music2 v-if="mode === 'sound'" :size="16" />
          <Captions v-else-if="mode === 'caption'" :size="17" />
          <Film v-else :size="15" />
          {{ title }}
          <template v-if="level !== null">
            <span class="guide-fader" data-edit-level
              ><span :style="{ width: level + '%' }"><i /></span
            ></span>
            <span class="w-[3.4ch] text-right tabular-nums">{{ level }}%</span>
          </template>
          <Check
            v-else-if="changed"
            :size="15"
            :stroke-width="2.6"
            class="guide-confirm"
          />
        </span>
      </div>
    </div>
  </div>
</template>
