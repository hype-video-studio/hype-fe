<script setup lang="ts">
import { ref, watch } from 'vue';
import { type CaptionCue } from '#shared/studio-timeline';
import { useEditorClock } from '~/composables/editor/useEditorClock';
import { useTimelineDrag } from '~/composables/editor/useTimelineDrag';
import { EDITOR_FPS } from '#shared/studio-audio';
const { frames } = useEditorClock();
const props = defineProps<{
  cues: CaptionCue[];
  disabled: boolean;
  enabled: boolean;
  frame: number;
}>();
const emit = defineEmits<{
  open: [cue?: CaptionCue];
  change: [cues: CaptionCue[]];
  enable: [];
  pause: [];
  seek: [frame: number];
}>();
const drag = useTimelineDrag();
const preview = ref<CaptionCue[]>();
watch([() => props.cues, () => props.disabled], drag.cancel);
let moved = false;
function grab(event: PointerEvent, index: number) {
  moved = false;
  if (props.disabled) return;
  const lane = (event.currentTarget as HTMLElement).closest('ol')!;
  const list = props.cues;
  const cue = list[index];
  const left = list[index - 1]?.endFrame ?? 0;
  const right = list[index + 1]?.startFrame ?? frames.value;
  const edge = (event.target as HTMLElement).dataset.edge;
  const origin = event.clientX - lane.getBoundingClientRect().left;
  const clamp = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, v));
  const length = cue.endFrame - cue.startFrame;
  drag.start(event, {
    threshold: 4,
    move(x) {
      if (!moved) emit('pause');
      moved = true;
      const rect = lane.getBoundingClientRect();
      const delta = Math.round(
        ((x - rect.left - origin) * frames.value) / rect.width
      );
      const startFrame =
        edge === 'end'
          ? cue.startFrame
          : clamp(
              cue.startFrame + delta,
              left,
              edge === 'start' ? cue.endFrame - 1 : right - length
            );
      const endFrame =
        edge === 'end'
          ? clamp(cue.endFrame + delta, startFrame + 1, right)
          : edge === 'start'
            ? cue.endFrame
            : startFrame + length;
      preview.value = list.with(index, { ...cue, startFrame, endFrame });
    },
    drop() {
      if (!preview.value || props.disabled) return;
      const next = preview.value[index];
      if (
        next.startFrame !== cue.startFrame ||
        next.endFrame !== cue.endFrame
      ) {
        emit('change', preview.value);
        emit('seek', next.startFrame);
      }
    },
    end() {
      preview.value = undefined;
    }
  });
}
</script>
<template>
  <ol
    data-caption-lane
    class="relative h-9 min-w-0 flex-1 rounded-lg bg-violet-400/5"
    @dblclick.self="!disabled && emit('open')"
  >
    <li v-if="!enabled || !cues.length" class="size-full">
      <button
        type="button"
        :disabled="disabled"
        class="size-full cursor-pointer rounded-lg border border-dashed border-violet-300/25 bg-violet-400/5 text-xs text-violet-200 hover:bg-violet-400/15"
        @click="enabled ? emit('open') : emit('enable')"
      >
        {{ enabled ? '＋ 여기에 자막 넣기' : '자막 다시 켜기' }}
      </button>
    </li>
    <li
      v-for="(cue, i) in preview ?? cues"
      :key="i"
      class="absolute inset-y-0"
      :style="{
        left: (cue.startFrame / frames) * 100 + '%',
        width: ((cue.endFrame - cue.startFrame) / frames) * 100 + '%'
      }"
    >
      <button
        type="button"
        :disabled="disabled"
        :title="cue.text + ' · 클릭하여 수정, 끌어서 이동'"
        class="group relative size-full cursor-grab touch-none truncate rounded-lg border border-violet-300/25 bg-[#493b68] px-2.5 text-left text-xs text-violet-50 hover:border-violet-200 aria-current:border-violet-300 focus-visible:outline-system-blue"
        :aria-current="frame >= cue.startFrame && frame < cue.endFrame"
        @pointerdown="grab($event, i)"
        @click="(!$event.detail || !moved) && emit('open', cues[i])"
      >
        <span data-edge="start" class="timeline-grip left-0" />{{ cue.text
        }}<span data-edge="end" class="timeline-grip right-0" />
      </button>
      <output
        v-if="
          preview &&
          cue !== cues[i] &&
          (cue.startFrame !== cues[i].startFrame ||
            cue.endFrame !== cues[i].endFrame)
        "
        class="pointer-events-none absolute bottom-full left-0 z-30 whitespace-nowrap rounded bg-zinc-950 px-2 text-xs text-white"
        >{{ (cue.startFrame / EDITOR_FPS).toFixed(1) }} –
        {{ (cue.endFrame / EDITOR_FPS).toFixed(1) }}초</output
      >
    </li>
  </ol>
</template>
