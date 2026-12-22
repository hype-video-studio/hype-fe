<script setup lang="ts">
import { useEditorClock } from '~/composables/editor/useEditorClock';

import {
  Captions,
  ChevronRight,
  Music2,
  Film,
  Bookmark,
  Volume2,
  Image
} from '@lucide/vue';
import type { EditStep } from '~/utils/editor/assistant/plan';
import { seconds } from '~/utils/editor/assistant/context';

const { frames: trackFrames } = useEditorClock();
defineProps<{
  active: number;
  steps: EditStep[];
  selected: number[];
  disabled: boolean;
}>();
defineEmits<{ toggle: [index: number]; inspect: [frame: number] }>();
function icon({ action }: EditStep) {
  if (action.kind.includes('CAPTION')) return Captions;
  if (action.kind === 'VISUAL') return Image;
  if (action.kind === 'SONG') return Music2;
  if (action.kind === 'ORIGINAL') return Volume2;
  if (['VOLUME', 'MUTE', 'MUSIC_IN', 'MUSIC_OUT'].includes(action.kind))
    return Music2;
  return action.kind.includes('MARKER') ? Bookmark : Film;
}
function scope({ action: { start, end } }: EditStep) {
  if (start === 0 && end === trackFrames.value) return '영상 전체';
  return end === start + 1
    ? seconds(start)
    : seconds(start) + ' – ' + seconds(end);
}
</script>

<template>
  <ul
    class="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.035] px-3"
    aria-label="제안한 편집"
  >
    <li
      v-for="(step, i) in steps"
      :key="i"
      data-edit-step
      :aria-current="active === i ? 'step' : undefined"
      class="flex items-center gap-2 transition-opacity duration-200 motion-reduce:transition-none"
      :class="{ 'opacity-45': active >= 0 && active < i }"
    >
      <label
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-2.5"
      >
        <input
          type="checkbox"
          :aria-label="step.title + ' 적용'"
          class="size-4 shrink-0 cursor-pointer accent-system-blue"
          :disabled="disabled"
          :checked="selected.includes(i)"
          @change="$emit('toggle', i)"
        />
        <span
          class="min-w-0 flex-1 text-sm"
          :class="{ 'opacity-55': !selected.includes(i) }"
        >
          <span
            class="flex flex-wrap items-center gap-x-1.5 text-xs wrap-anywhere text-slate-300"
          >
            <component
              :is="icon(step)"
              :size="14"
              aria-hidden="true"
              class="text-system-blue-contrast"
            />
            {{ step.title }}
            <span class="text-zinc-400 tabular-nums">{{ scope(step) }}</span>
          </span>
          <span
            v-if="active >= 0 && active < i"
            class="mt-1 block text-xs text-zinc-400"
            >다음 편집</span
          >
          <span v-else class="mt-1 block wrap-anywhere whitespace-pre-line">
            <span
              v-if="step.before !== '없음'"
              class="me-1.5 font-normal text-zinc-400"
              >{{ step.before }} →</span
            >
            <strong class="font-medium text-zinc-50">{{ step.after }}</strong>
          </span>
        </span>
      </label>
      <button
        type="button"
        class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-zinc-300 hover:bg-white/10"
        :aria-label="step.title + ' 위치 보기'"
        :disabled="disabled"
        @click="$emit('inspect', step.frame)"
      >
        <ChevronRight :size="16" aria-hidden="true" />
      </button>
    </li>
  </ul>
</template>
