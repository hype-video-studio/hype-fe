<script setup lang="ts">
import { useEditorClock } from '~/composables/editor/useEditorClock';

import { computed, shallowRef, watch } from 'vue';
import { translucentPanelHeader } from '~/utils/editor/studioStyles';
import { Clapperboard, Film } from '@lucide/vue';
import { TOTAL_SECONDS as ORIGINAL_SECONDS, type Script } from '#shared/studio';
import { frameTimecode } from '~/utils/editor/frameTimecode';
import { EDITOR_FPS } from '#shared/studio-audio';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import {
  PICTURE_MEDIA_DRAG,
  type PictureMediaDrag
} from '#shared/studio-timeline';

const { frames: trackFrames } = useEditorClock();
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
// Keep the active shot visible during playback without scrolling the whole workspace.
watch(
  [list, current],
  ([el, index]) => {
    if (!props.script || !el?.clientHeight) return;
    const item = el.children[index]?.getBoundingClientRect();
    if (!item) return;
    const box = el.getBoundingClientRect();
    const top = box.top + parseFloat(getComputedStyle(el).paddingTop);
    if (item.top < top || item.height > box.bottom - top)
      el.scrollTop += item.top - top;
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
  <header v-if="script" :class="translucentPanelHeader">
    <h2
      class="flex flex-1 items-center gap-2 text-sm font-semibold whitespace-nowrap"
    >
      <Clapperboard :size="18" aria-hidden="true" />장면 목록
    </h2>
  </header>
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
            ? 'flex-wrap !gap-x-3 !rounded-lg !p-2 aria-pressed:bg-system-blue/15 aria-pressed:text-system-blue-contrast'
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
            :alt="
              script?.cuts[clip.cutIndex]?.place
                ? script.cuts[clip.cutIndex].place + ' 영상 장면'
                : ''
            "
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
          <span class="block text-sm font-semibold break-keep wrap-anywhere">{{
            script.cuts[clip.cutIndex]?.title ||
            timeline.view?.sourceCuts[clip.cutIndex]?.title
          }}</span>
          <span
            v-if="script.cuts[clip.cutIndex]?.place"
            class="block break-keep wrap-anywhere text-zinc-300"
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
        <span v-else class="min-w-0 text-xs">
          <span class="block truncate">{{
            timeline.view?.sourceCuts[clip.cutIndex]?.title
          }}</span>
          <span class="tabular-nums text-[10px] text-(--edit-secondary)">
            {{ index + 1 }}번째 컷 ·
            {{ ((endFrame - startFrame) / EDITOR_FPS).toFixed(2) }}초
          </span>
        </span>
        <span
          v-if="script?.cuts[clip.cutIndex]?.scene"
          class="basis-full text-[13px] leading-relaxed whitespace-pre-wrap break-keep wrap-anywhere text-zinc-300"
          >{{ script.cuts[clip.cutIndex].scene }}</span
        >
      </button>
      <details
        v-if="script?.cuts[clip.cutIndex]?.motion"
        class="px-2.5 pb-2 text-xs text-(--edit-secondary)"
      >
        <summary class="w-fit cursor-pointer py-1 hover:text-white">
          영상 생성 지시
        </summary>
        <p class="leading-relaxed whitespace-pre-wrap wrap-anywhere">
          {{ script.cuts[clip.cutIndex].motion }}
        </p>
      </details>
    </li>
  </ul>
</template>
