<script setup lang="ts">
import { Captions, Film, Music2, Plus } from '@lucide/vue';
defineProps<{ kind: 'video' | 'caption' | 'music'; disabled: boolean }>();
const tracks = {
  video: {
    icon: Film,
    label: '영상',
    color: 'text-sky-300',
    title: '사진·영상 추가'
  },
  caption: {
    icon: Captions,
    label: '자막',
    color: 'text-violet-300',
    title: '자막 추가'
  },
  music: {
    icon: Music2,
    label: '음악',
    color: 'text-teal-300',
    title: '음악 추가'
  }
};
</script>
<template>
  <div
    class="sticky left-0 z-30 flex w-(--rail) shrink-0 items-center bg-(--edit-panel) pr-2 sm:pr-3"
  >
    <button
      type="button"
      :title="tracks[kind].title"
      :aria-label="tracks[kind].title"
      aria-haspopup="dialog"
      :disabled="disabled"
      class="flex h-8 w-full cursor-pointer items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-zinc-100 hover:bg-white/10 focus-visible:outline-system-blue disabled:opacity-40"
    >
      <component
        :is="tracks[kind].icon"
        :class="tracks[kind].color"
        class="hidden sm:block"
        :size="16"
        aria-hidden="true"
      />
      {{ tracks[kind].label
      }}<Plus :size="15" class="ml-auto text-zinc-300" aria-hidden="true" />
    </button>
  </div>
</template>
