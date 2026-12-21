<script setup lang="ts">
import { Film } from '@lucide/vue';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import { EDITOR_FPS } from '#shared/studio-audio';
import {
  PICTURE_MEDIA_DRAG,
  type PictureMediaDrag
} from '#shared/studio-timeline';

const props = defineProps<{
  timeline: PictureTimeline;
  selected: string | null;
  thumbnail: (index: number) => string | undefined;
  scope: string;
  busy: boolean;
}>();
const emit = defineEmits<{ select: [id: string, frame: number] }>();

function dragClip(event: DragEvent, id: string) {
  if (!event.dataTransfer || props.busy) return;
  const payload: PictureMediaDrag = { scope: props.scope, id };
  event.dataTransfer.setData(PICTURE_MEDIA_DRAG, JSON.stringify(payload));
  event.dataTransfer.effectAllowed = 'move';
}
</script>

<template>
  <ul
    aria-label="편집 영상 컷"
    class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3"
  >
    <li
      v-for="({ clip, startFrame, endFrame }, index) in timeline.positions"
      :key="clip.id"
    >
      <button
        type="button"
        :aria-pressed="selected === clip.id"
        :draggable="!busy"
        class="flex min-h-12 w-full items-center gap-2 rounded-md border border-transparent p-1 text-left hover:bg-white/5 aria-pressed:border-(--edit-accent) focus-visible:outline-(--edit-accent)"
        @click="emit('select', clip.id, startFrame)"
        @dragstart="dragClip($event, clip.id)"
      >
        <span
          class="grid h-10 w-12 shrink-0 place-items-center overflow-hidden rounded bg-black/20 text-(--edit-secondary)"
        >
          <img
            v-if="thumbnail(clip.cutIndex)"
            :src="thumbnail(clip.cutIndex)"
            alt=""
            draggable="false"
            loading="lazy"
            class="size-full object-cover"
          />
          <Film v-else :size="14" aria-hidden="true" />
        </span>
        <span class="min-w-0 text-xs">
          <span class="block truncate">{{
            timeline.view?.sourceCuts[clip.cutIndex]?.title
          }}</span>
          <span class="tabular-nums text-[10px] text-(--edit-secondary)">
            {{ index + 1 }}번째 컷 ·
            {{ ((endFrame - startFrame) / EDITOR_FPS).toFixed(2) }}초
          </span>
        </span>
      </button>
    </li>
  </ul>
</template>
