<script setup lang="ts">
import { useEditorClock } from '~/composables/editor/useEditorClock';

import { hasVisualDrag, visualDropFrame } from '~/utils/editor/visualDrag';
import {
  VISUAL_CLIP_DRAG,
  type VisualClip,
  type VisualDrag
} from '#shared/studio-visual';

const { frames: trackFrames } = useEditorClock();
const props = defineProps<{
  clips: VisualClip[];
  titles: Record<string, string>;
  scope: string;
  selected: string | null;
  busy: boolean;
  embedded?: boolean;
}>();
const emit = defineEmits<{
  select: [clip: VisualClip];
  remove: [id: string];
  place: [event: DragEvent, frame: number];
  dragging: [active: boolean];
}>();
function allowDrop(event: DragEvent) {
  if (!props.busy && hasVisualDrag(event)) event.preventDefault();
}
function drop(event: DragEvent) {
  if (props.embedded || props.busy || !hasVisualDrag(event)) return;
  const frame = visualDropFrame(event, trackFrames.value);
  if (frame === null) return;
  event.preventDefault();
  emit('place', event, frame);
}
function start(event: DragEvent, id: string) {
  if (!event.dataTransfer || props.busy) return;
  const payload: VisualDrag = { id, scope: props.scope };
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(VISUAL_CLIP_DRAG, JSON.stringify(payload));
  emit('dragging', true);
}
</script>

<template>
  <ol
    :aria-label="embedded ? '컷 위 미디어' : '겹친 미디어 트랙'"
    :class="
      embedded
        ? 'pointer-events-none absolute inset-x-0 top-0 z-10 h-5'
        : 'relative mb-1 h-7 rounded border border-dashed border-(--edit-separator)'
    "
    @dragover="!embedded && allowDrop($event)"
    @drop="drop"
  >
    <li
      v-if="!clips.length && !embedded"
      class="pointer-events-none px-1.5 leading-6 text-[10px] text-(--edit-secondary)"
    >
      겹칠 미디어 놓기
    </li>
    <li
      v-for="clip in clips"
      :key="clip.id"
      class="pointer-events-auto absolute inset-y-0"
      :style="{
        left: (clip.startFrame / trackFrames) * 100 + '%',
        width: (clip.durationFrames / trackFrames) * 100 + '%'
      }"
    >
      <button
        type="button"
        :title="titles[clip.assetId]"
        :aria-pressed="selected === clip.id"
        :draggable="!busy"
        class="size-full cursor-grab truncate rounded border border-white/20 bg-[#3a3650] px-1 text-left text-[10px] text-white aria-pressed:border-system-blue focus-visible:outline-system-blue"
        @click.stop="emit('select', clip)"
        @keydown.delete.exact.prevent="
          !busy &&
          selected === clip.id &&
          !$event.repeat &&
          !$event.isComposing &&
          emit('remove', clip.id)
        "
        @dragstart.stop="start($event, clip.id)"
        @dragend="emit('dragging', false)"
      >
        {{ titles[clip.assetId] }}
      </button>
    </li>
  </ol>
</template>
