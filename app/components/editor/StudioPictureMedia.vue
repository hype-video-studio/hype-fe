<script setup lang="ts">
import { computed } from 'vue';
import { Film, ChevronRight } from '@lucide/vue';
import { timecode, type Script } from '#shared/studio';
import { frameTimecode } from '~/utils/editor/frameTimecode';
import { TOTAL_FRAMES } from '#shared/studio-audio';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import { EDITOR_FPS } from '#shared/studio-audio';
import {
  PICTURE_MEDIA_DRAG,
  type PictureMediaDrag
} from '#shared/studio-timeline';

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
  const seconds = frame / EDITOR_FPS;
  return frame % EDITOR_FPS
    ? frameTimecode(seconds).slice(3)
    : timecode(seconds);
}
const current = computed(() =>
  props.timeline.positions.findIndex(
    (p) => Math.min(props.frame ?? 0, TOTAL_FRAMES - 1) < p.endFrame
  )
);
const scene = computed(() => {
  const clip = props.timeline.positions[current.value]?.clip;
  return clip && props.script?.cuts[clip.cutIndex];
});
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
    <span>{{ timeline.positions.length }}컷 · 30초</span>
  </div>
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
        :aria-pressed="script ? current === index : selected === clip.id"
        :class="
          script
            ? '!gap-3 !rounded-lg !p-2 aria-pressed:bg-[#1c334a] aria-pressed:text-[#9ed2ff]'
            : ''
        "
        :draggable="!busy"
        class="flex min-h-12 w-full items-center gap-2 rounded-md border border-transparent p-1 text-left hover:bg-white/5 aria-pressed:border-(--edit-accent) focus-visible:outline-(--edit-accent)"
        @click="emit('select', clip.id, startFrame)"
        @dragstart="dragClip($event, clip.id)"
      >
        <span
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
    <li
      v-if="scene?.scene"
      class="mx-1 mt-4 border-t border-white/10 pt-4 text-[13px] leading-relaxed text-zinc-300"
    >
      <p class="mb-2 text-xs font-semibold text-[#9fcfff]">
        {{ current + 1 }}번 장면 연출
      </p>
      <p class="line-clamp-5 break-keep wrap-anywhere">{{ scene.scene }}</p>
    </li>
  </ul>
</template>
