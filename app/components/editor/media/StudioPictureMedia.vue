<script setup lang="ts">
import { useEditorClock } from '~/composables/editor/useEditorClock';

import { computed, shallowRef, watch } from 'vue';
import { Film, ChevronRight } from '@lucide/vue';
import { TOTAL_SECONDS as ORIGINAL_SECONDS, type Script } from '#shared/studio';
import { frameTimecode } from '~/utils/editor/frameTimecode';
import { EDITOR_FPS } from '#shared/studio-audio';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import {
  PICTURE_MEDIA_DRAG,
  type PictureMediaDrag
} from '#shared/studio-timeline';

const { frames: trackFrames, seconds: trackSeconds } = useEditorClock();
const props = defineProps<{
  timeline: PictureTimeline;
  script?: Script | null;
  frame?: number;
  selected: string | null;
  thumbnail: (index: number) => string | undefined;
  scope: string;
  busy: boolean;
}>();
function cutTime(frame: number) {
  return Number((frame / EDITOR_FPS).toFixed(2)) + '초';
}
// Use the matching second of the strip until the larger, frame-accurate still arrives.
function tile(start: number, end: number) {
  const second = Math.floor((start + end) / (2 * EDITOR_FPS));
  return {
    backgroundSize: ORIGINAL_SECONDS * 100 + '% 100%',
    backgroundPosition: (second / (ORIGINAL_SECONDS - 1)) * 100 + '% 50%'
  };
}
const list = shallowRef<HTMLElement>();
const current = computed(() =>
  props.timeline.positions.findIndex(
    (p) => Math.min(props.frame ?? 0, trackFrames.value - 1) < p.endFrame
  )
);
const scene = computed(() => {
  const clip = props.timeline.positions[current.value]?.clip;
  return clip && props.script?.cuts[clip.cutIndex];
});
// Keep the active shot visible during playback without scrolling the whole workspace.
watch(
  [list, current],
  ([el, index]) => {
    if (!props.script || !el?.clientHeight) return;
    const item = el.children[index]?.getBoundingClientRect();
    if (!item) return;
    const box = el.getBoundingClientRect();
    if (item.top < box.top) el.scrollTop += item.top - box.top;
    else if (item.bottom > box.bottom) el.scrollTop += item.bottom - box.bottom;
  },
  { flush: 'post' }
);
const emit = defineEmits<{ select: [id: string, frame: number] }>();

function dragClip(event: DragEvent, id: string) {
  if (!event.dataTransfer || props.busy) return;
  const payload: PictureMediaDrag = { scope: props.scope, id };
  event.dataTransfer.setData(PICTURE_MEDIA_DRAG, JSON.stringify(payload));
  event.dataTransfer.effectAllowed = 'move';
}
</script>

<template>
  <div
    v-if="script"
    class="flex items-center justify-between px-4 py-2.5 text-xs text-(--edit-secondary)"
  >
    <h2 class="text-sm font-semibold text-white">장면 목록</h2>
    <span
      >{{ timeline.positions.length }}컷 ·
      {{ Number(trackSeconds.toFixed(2)) }}초</span
    >
  </div>
  <ul
    ref="list"
    data-scene-list
    aria-label="편집 영상 컷"
    class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3"
  >
    <li
      v-for="({ clip, startFrame, endFrame }, index) in timeline.positions"
      :key="clip.id"
    >
      <button
        type="button"
        :aria-pressed="script ? current === index : selected === clip.id"
        :class="
          script
            ? '!gap-3 !rounded-lg !p-2 aria-pressed:bg-system-blue/15 aria-pressed:text-system-blue-contrast'
            : ''
        "
        :draggable="!busy"
        class="flex min-h-12 w-full items-center gap-2 rounded-md border border-transparent p-1 text-left hover:bg-white/5 aria-pressed:border-system-blue focus-visible:outline-system-blue"
        @click="emit('select', clip.id, startFrame)"
        @dragstart="dragClip($event, clip.id)"
      >
        <span
          data-shot-frame
          :style="
            script ? tile(clip.sourceInFrame, clip.sourceOutFrame) : undefined
          "
          :class="script ? 'relative !h-[72px] !w-[32%] !rounded-md' : ''"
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
          <span
            v-if="script"
            class="absolute top-1 left-1 rounded bg-black/65 px-1 text-[11px] font-semibold text-white tabular-nums"
            >{{ String(index + 1).padStart(2, '0') }}</span
          >
        </span>
        <span v-if="script" class="min-w-0 flex-1 space-y-1 text-[13px]">
          <span
            class="block truncate text-sm font-semibold"
            :title="timeline.view?.sourceCuts[clip.cutIndex]?.title"
            >{{ timeline.view?.sourceCuts[clip.cutIndex]?.title }}</span
          >
          <span
            v-if="script.cuts[clip.cutIndex]?.place"
            class="block truncate text-zinc-300"
            >{{ script.cuts[clip.cutIndex]?.place }}</span
          >
          <span
            :title="
              frameTimecode(startFrame / EDITOR_FPS) +
              ' – ' +
              frameTimecode(endFrame / EDITOR_FPS)
            "
            class="block truncate text-xs tabular-nums text-(--edit-secondary)"
            >{{ cutTime(startFrame) }} – {{ cutTime(endFrame) }}</span
          >
        </span>
        <ChevronRight
          v-if="script"
          :size="14"
          aria-hidden="true"
          class="shrink-0 text-zinc-400 max-xl:hidden"
        />
        <span v-else class="min-w-0 text-xs">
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
  <details
    v-if="scene?.scene"
    class="max-h-[35%] shrink-0 overflow-y-auto border-t border-white/10 px-4 text-[13px] leading-relaxed text-zinc-300"
  >
    <summary
      class="cursor-pointer py-2.5 text-xs font-semibold text-system-blue-contrast"
    >
      {{ current + 1 }}번 장면 연출
    </summary>
    <p class="pb-3 break-keep wrap-anywhere">{{ scene.scene }}</p>
  </details>
</template>
