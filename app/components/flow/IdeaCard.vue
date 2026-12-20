<script setup lang="ts">
import type { Idea } from '#shared/types/idea';
import CardFront from './CardFront.vue';
import CardBack from './CardBack.vue';
type CardState = 'idle' | 'picked' | 'passed';
defineProps<{
  idea: Idea | undefined;
  index: number;
  numbered?: boolean;
  disabled?: boolean;
  state: CardState;
}>();
const emit = defineEmits<{ pick: [idea: Idea] }>();
</script>
<template>
  <li
    :class="`flex min-w-0 perspective-distant transition-[opacity,translate,scale,filter] duration-300 ease-out ${numbered ? 'w-(--tile) min-h-[clamp(335px,44dvh,510px)]' : 'w-[min(72vw,264px)] shrink-0 snap-center md:w-auto md:max-w-[264px] md:flex-1'} ${
      state === 'passed'
        ? 'opacity-0 blur-[2px] motion-safe:translate-y-4 motion-safe:scale-95'
        : state === 'picked'
          ? 'motion-safe:-translate-y-2 motion-safe:scale-[1.03]'
          : idea
            ? ''
            : 'starting:opacity-0 motion-safe:starting:translate-y-3'
    }`"
    :style="{ transitionDelay: idea ? undefined : `${index * 80}ms` }"
  >
    <div
      :class="`grid w-full grid-cols-1 transform-3d transition-transform duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${
        idea ? '' : 'rotate-y-180'
      }`"
      :style="{ transitionDelay: `${Math.min(index, 2) * 110}ms` }"
    >
      <CardBack
        :index="index"
        :class="{ 'aspect-auto!': numbered }"
      /><CardFront
        v-if="idea"
        :idea="idea"
        :number="numbered ? index + 1 : undefined"
        :picked="state === 'picked'"
        :disabled="disabled"
        @pick="emit('pick', $event)"
      />
    </div>
  </li>
</template>
