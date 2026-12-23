<script setup lang="ts">
import { picturePositions, timelineCaptions } from '#shared/studio-timeline';
import { useEditorClock } from '~/composables/editor/useEditorClock';

import { nextTick, shallowRef, computed, watch } from 'vue';
import { ListVideo, Redo2, Undo2 } from '@lucide/vue';
import { type MobileTool } from '~/components/editor/MobileStudioNav.vue';
import TrackAction from './TrackAction.vue';
import TimelineQuickEdit from './TimelineQuickEdit.vue';
import QuickCaptionLane from './QuickCaptionLane.vue';
import StudioPictureLane from './StudioPictureLane.vue';
import StudioVisualLane from './StudioVisualLane.vue';
import {
  timelineFrameAt,
  useTimelineDrag
} from '~/composables/editor/useTimelineDrag';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
import type { StudioTimeline } from '~/composables/editor/useStudioTimeline';
import type { StudioVisuals } from '~/composables/editor/useStudioVisuals';
import { frameTimecode } from '~/utils/editor/frameTimecode';
import { tool } from '~/utils/editor/studioStyles';
import type { VideoPlan } from '#shared/studio';
const { frames: trackFrames, seconds: trackSeconds } = useEditorClock();
const rulerMarks = computed(() =>
  Array.from({ length: 7 }, (_, i) => {
    const at = Math.floor((trackSeconds.value * i) / 6);
    return (
      String(Math.floor(at / 60)).padStart(2, '0') +
      ':' +
      String(at % 60).padStart(2, '0')
    );
  })
);
const props = defineProps<{
  timeline: StudioTimeline;
  visuals: StudioVisuals;
  playback: StudioPlayback;
  versions: StudioVersions;
  scrub: ReturnType<typeof useTimelineDrag>;
  url: string;
  desktop: boolean;
  localMode?: boolean;
  reviewing?: boolean;
  preview?: import('~/utils/editor/assistant/plan').EditPlan | null;
  production?: boolean;
  videoPlan?: VideoPlan | null;
  draggingTimelineMedia: boolean;
  storyboardScope: string;
  mobileTool: MobileTool;
  strip?: string;
  timelineThumbnail: (index: number) => string | undefined;
  snapTargets: number[];
}>();
const emit = defineEmits<{ clearSelection: [] }>();
const { timelineEndpoint, versionQuery, complete } = props.versions;
const {
  timelineHistory,
  historyTrack,
  timelineBusy,
  pictureTimeline: sourceTimeline,
  savingTimeline,
  canSavePicture,
  canSaveAudio,
  saveTimeline,
  selectedPicture,
  draggingAudio,
  timelineViewport
} = props.timeline;
const {
  captionChanged,
  captionTrack: baseCaptions,
  captionsEnabled: baseEnabled,
  toggleCaptions,
  allowCaptionDrop,
  dropCaption
} = props.timeline.captions;
const pictureTimeline = computed(() =>
  props.preview
    ? {
        ...sourceTimeline,
        draft: props.preview.picture,
        positions: picturePositions(props.preview.picture.clips)
      }
    : sourceTimeline
);
const simple = computed(() => !!pictureTimeline.value.view);
const quick = shallowRef<InstanceType<typeof TimelineQuickEdit>>();
const locked = computed(
  () => !!props.reviewing || timelineBusy.value || sourceTimeline.conflict
);
const captionTrack = computed(() => {
  const draft = props.preview?.picture;
  return draft
    ? (draft.captions ??
        timelineCaptions(draft.clips, sourceTimeline.view?.sourceCuts ?? []))
    : baseCaptions.value;
});
const captionsEnabled = computed(() =>
  props.preview
    ? props.preview.picture.captionsEnabled !== false
    : baseEnabled.value
);
const { audioFrame, time, playing, stopPlayback, seek, reviewJoin, joinLoop } =
  props.playback;
const {
  draggingVisual,
  visualSelection,
  visualTitles,
  overlays,
  replacements,
  dropVisual,
  selectVisual,
  removeVisual
} = props.visuals;
const undoLabel = computed(() =>
  props.timeline.pairedHistory('undo')
    ? '영상과 음악 편집 실행 취소'
    : historyTrack.value === 'audio'
      ? '음악 편집 실행 취소'
      : '영상 편집 실행 취소'
);
const redoLabel = computed(() =>
  props.timeline.pairedHistory('redo')
    ? '영상과 음악 편집 다시 실행'
    : historyTrack.value === 'audio'
      ? '음악 편집 다시 실행'
      : '영상 편집 다시 실행'
);
const zoom = shallowRef(1);
const timelineRuler = shallowRef<HTMLInputElement | null>(null);
const {
  dragging: pointerScrub,
  start: startScrub,
  cancel: cancelScrub
} = props.scrub;
watch(
  [() => props.storyboardScope, timelineEndpoint, () => props.mobileTool, zoom],
  cancelScrub
);
const volumeTools = shallowRef<HTMLElement | null>(null);
const timelineToolbar = shallowRef<HTMLDivElement | null>(null);
const snap = shallowRef(true);
async function setTimelineZoom(step: number) {
  zoom.value = Math.max(1, Math.min(4, zoom.value + step));
  await nextTick();
  const viewport = timelineViewport.value;
  if (!viewport) return;
  viewport.scrollLeft = Math.max(
    0,
    (audioFrame.value / trackFrames.value) * viewport.scrollWidth -
      viewport.clientWidth / 2
  );
}
defineExpose({
  openTrack(kind: 'music' | 'caption') {
    if (locked.value) return;
    const cue =
      kind === 'caption'
        ? captionTrack.value.find(
            (c) =>
              c.startFrame <= audioFrame.value && audioFrame.value < c.endFrame
          )
        : undefined;
    return quick.value?.open(kind, cue);
  },
  setTimelineZoom,
  setSnap(enabled: boolean) {
    snap.value = enabled;
  }
});
function seekRuler(event: Event) {
  // Native range keyboard events must advance one frame even near a snap point.
  if (pointerScrub.value) return;
  stopPlayback();
  seek(
    Math.round((event.currentTarget as HTMLInputElement).valueAsNumber * fps) /
      fps
  );
}

function grabPlayhead(event: PointerEvent, handle: boolean) {
  const ruler = timelineRuler.value;
  if (!ruler) return;
  const bounds = ruler.getBoundingClientRect();
  const offset = handle
    ? event.clientX -
      bounds.left -
      (time.value / trackSeconds.value) * bounds.width
    : 0;
  const move = (x: number) => {
    const frame = timelineFrameAt(
      x - offset,
      ruler.getBoundingClientRect(),
      snap.value ? props.snapTargets : [],
      trackFrames.value
    );
    if (frame !== null && frame / fps !== time.value) seek(frame / fps);
  };
  if (!startScrub(event, { move })) return;
  stopPlayback();
  ruler.focus({ preventScroll: true });
  if (!handle) move(event.clientX);
}

watch(
  audioFrame,
  (frame, previous) => {
    const viewport = timelineViewport.value;
    const track = timelineRuler.value;
    if (
      !viewport ||
      !track ||
      viewport.scrollWidth <= viewport.clientWidth ||
      pointerScrub.value ||
      draggingAudio.value ||
      draggingVisual.value
    )
      return;
    const bounds = viewport.getBoundingClientRect();
    const rail =
      viewport.querySelector<HTMLElement>('[data-track-action]')?.offsetWidth ??
      0;
    const lane = track.getBoundingClientRect();
    const x = lane.left + lane.width * (frame / trackFrames.value);
    if (x >= bounds.left + rail + 8 && x <= bounds.right - 8) return;
    // Let users inspect another section by scrolling away during playback.
    const from = lane.left + lane.width * (previous / trackFrames.value);
    if (
      playing.value &&
      Math.abs(frame - previous) < fps / 2 &&
      (from < bounds.left || from > bounds.right)
    )
      return;
    viewport.scrollLeft +=
      x - bounds.left - rail - (viewport.clientWidth - rail) * 0.3;
  },
  { flush: 'post' }
);

function timelineFrame(frame: number) {
  return props.url + '/timeline/frames/' + frame + versionQuery.value;
}
</script>
<template>
  <TimelineQuickEdit
    v-if="simple"
    :key="timelineEndpoint ?? ''"
    ref="quick"
    :timeline="timeline"
    :playback="playback"
    :visuals="visuals"
    :url="url"
  />
  <header
    class="flex min-h-11 shrink-0 flex-wrap items-center gap-x-1 px-2 text-xs sm:gap-x-2 sm:px-4"
  >
    <h2
      class="flex shrink-0 items-center gap-1.5 whitespace-nowrap font-semibold"
    >
      <ListVideo :size="16" aria-hidden="true" /> 타임라인
    </h2>
    <span
      v-if="pictureTimeline.view"
      class="flex shrink-0 items-center gap-0.5"
    >
      <button
        type="button"
        :class="tool + ' max-sm:size-6'"
        aria-label="타임라인 축소"
        :disabled="zoom <= 1"
        @click="setTimelineZoom(-1)"
      >
        −
      </button>
      <button
        type="button"
        :class="tool + ' max-sm:size-6'"
        aria-label="타임라인 확대"
        :disabled="zoom >= 4"
        @click="setTimelineZoom(1)"
      >
        +
      </button>
      <button
        type="button"
        class="rounded border border-(--edit-separator) px-1.5 py-0.5 text-[11px] aria-pressed:text-system-blue-contrast"
        v-if="!production"
        :aria-pressed="snap"
        @click="snap = !snap"
      >
        스냅
      </button>
    </span>
    <div
      v-if="simple"
      ref="volumeTools"
      class="ml-2 flex empty:hidden"
      @focusin="historyTrack = 'audio'"
    />
    <span class="ml-auto hidden font-normal text-(--edit-secondary) sm:block"
      ><span
        v-if="videoPlan && !complete && !localMode"
        class="mr-3 hidden sm:inline"
        :title="
          videoPlan.maximumSeconds && videoPlan.maximumReferences
            ? `요청당 최대 ${videoPlan.maximumSeconds}초 · 사진 ${videoPlan.maximumReferences}장`
            : undefined
        "
        >생성 예정 {{ videoPlan.segments.length }}건</span
      ><span v-if="simple" class="hidden tabular-nums lg:inline"
        ><span class="text-zinc-100">{{
          frameTimecode(time).slice(3, 8)
        }}</span>
        / {{ frameTimecode(trackSeconds).slice(3, 8) }}</span
      ><span v-else class="hidden sm:inline">{{
        frameTimecode(trackSeconds)
      }}</span></span
    >
    <div
      v-if="pictureTimeline.view"
      class="ml-auto flex shrink-0 items-center sm:ml-0"
    >
      <div
        ref="timelineToolbar"
        class="flex shrink-0 empty:hidden"
        @focusin="historyTrack = 'picture'"
      />
      <div
        class="flex shrink-0 items-center gap-0.5 border-l border-(--edit-separator) pl-1"
        role="group"
        aria-label="타임라인 편집 기록"
      >
        <button
          type="button"
          :class="tool + ' max-sm:size-6'"
          :disabled="timelineBusy || !timelineHistory.canUndo"
          :aria-label="undoLabel"
          :title="undoLabel"
          @click="timelineHistory.undo()"
        >
          <Undo2 :size="15" aria-hidden="true" />
        </button>
        <button
          type="button"
          :class="tool + ' max-sm:size-6'"
          :disabled="timelineBusy || !timelineHistory.canRedo"
          :aria-label="redoLabel"
          :title="redoLabel"
          @click="timelineHistory.redo()"
        >
          <Redo2 :size="15" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="min-h-8 cursor-pointer rounded-lg bg-system-blue px-2 text-xs font-semibold text-white hover:brightness-110 focus-visible:outline-system-blue disabled:cursor-default disabled:bg-transparent disabled:text-(--edit-secondary) sm:px-3"
          title="타임라인 편집 저장"
          aria-live="polite"
          :disabled="
            reviewing || timelineBusy || (!canSavePicture && !canSaveAudio)
          "
          @click="saveTimeline"
        >
          {{
            savingTimeline
              ? '저장 중…'
              : captionChanged || canSavePicture || canSaveAudio
                ? '변경 저장'
                : '저장됨'
          }}
        </button>
      </div>
    </div>
  </header>
  <div
    data-timeline-viewport
    ref="timelineViewport"
    class="min-h-0 flex-1 overflow-auto px-4 pb-3"
  >
    <div
      :style="{
        width: zoom * 100 + '%',
        minWidth: desktop ? zoom * 360 + 'px' : undefined
      }"
    >
      <div
        class="relative"
        :class="simple ? '[--rail:4.25rem] sm:[--rail:6.5rem]' : '[--rail:0px]'"
        :data-simple-tracks="simple || undefined"
      >
        <div class="ml-(--rail)">
          <div
            data-time-scale
            class="relative flex h-7 justify-between border-b border-(--edit-separator) text-[10px] text-(--edit-secondary)"
          >
            <span v-for="(s, i) in rulerMarks" :key="i" class="first:pl-2">{{
              s
            }}</span><input
              ref="timelineRuler"
              aria-label="타임라인 재생 위치"
              :aria-valuetext="frameTimecode(time)"
              type="range"
              :min="0"
              :max="trackSeconds"
              :step="1 / fps"
              :value="Math.min(time, trackSeconds)"
              @pointerdown="grabPlayhead($event, false)"
              @input="seekRuler"
              class="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0 focus-visible:opacity-100"
            />
          </div>
          <StudioVisualLane
            v-if="pictureTimeline.view && (overlays.length || draggingVisual)"
            :clips="overlays"
            :titles="visualTitles"
            :scope="timelineEndpoint ?? ''"
            :selected="visualSelection"
            :busy="timelineBusy || pictureTimeline.conflict"
            @select="selectVisual"
            @remove="removeVisual"
            @place="(event, frame) => dropVisual(event, 'OVERLAY', frame)"
            @dragging="draggingVisual = $event"
          />
        </div>
        <div :class="simple ? 'flex' : 'contents'">
          <TrackAction
            v-if="simple"
            data-track-action
            kind="video"
            :disabled="locked || timeline.visualMedia.loading"
            @click="quick?.open('video')"
          />
          <StudioPictureLane
            class="min-w-0 flex-1"
            v-if="pictureTimeline.view"
            :timeline="pictureTimeline"
            :production="production"
            v-model:selected="selectedPicture"
            :busy="!!reviewing || !!preview || timelineBusy"
            :frame="audioFrame"
            :strip="strip"
            :thumbnail="timelineThumbnail"
            :exact-frame="timelineFrame"
            :scene-analysis-url="url + '/timeline/scene-changes' + versionQuery"
            :looping-frame="joinLoop?.frame ?? null"
            :toolbar-target="timelineToolbar"
            :scope="timelineEndpoint ?? ''"
            @review-join="reviewJoin"
            @focusin="historyTrack = 'picture'"
            @seek="
              (frame) => {
                emit('clearSelection');
                seek(frame / fps);
              }
            "
            @visual-drop="
              (event, frame) => dropVisual(event, 'REPLACEMENT', frame)
            "
          >
            <template #visuals>
              <StudioVisualLane
                v-if="replacements.length"
                embedded
                :clips="replacements"
                :titles="visualTitles"
                :scope="timelineEndpoint ?? ''"
                :selected="visualSelection"
                :busy="timelineBusy || pictureTimeline.conflict"
                @select="selectVisual"
                @remove="removeVisual"
                @dragging="draggingVisual = $event"
              />
            </template>
          </StudioPictureLane>
          <p
            v-else-if="pictureTimeline.error"
            role="alert"
            class="mt-1 text-xs text-red-300"
          >
            {{ pictureTimeline.error }}
          </p>
        </div>
        <section
          v-if="simple"
          aria-label="자막 트랙"
          class="mt-1.5 flex items-center"
        >
          <TrackAction
            kind="caption"
            :disabled="locked"
            @click="quick?.open('caption')"
          />
          <QuickCaptionLane
            @dragover="allowCaptionDrop"
            @drop="dropCaption"
            :cues="captionTrack"
            :frame="audioFrame"
            :enabled="captionsEnabled"
            :disabled="locked"
            @pause="stopPlayback"
            @open="quick?.open('caption', $event)"
            @change="timeline.captions.updateCaptions"
            @enable="toggleCaptions"
            @seek="seek($event / fps)"
          />
        </section>
        <slot />
        <div
          v-if="simple && timeline.audioEditor.available"
          class="mt-1.5 flex items-start"
        >
          <TrackAction
            kind="music"
            :disabled="
              !!reviewing ||
              timelineBusy ||
              !timeline.audioEditor.ready ||
              timeline.audioEditor.conflict
            "
            @click="quick?.open('music')"
          />
          <div class="min-w-0 flex-1">
            <slot
              :volume-tools="desktop ? volumeTools : null"
              name="audio"
              :snap="snap"
              :targets="snapTargets"
              :add="() => quick?.open('music')"
            />
          </div>
        </div>
        <div
          data-timeline-playhead
          aria-hidden="true"
          title="끌어서 재생 위치 이동"
          class="absolute top-0 z-20 flex w-4 max-h-full -translate-x-1/2 cursor-ew-resize touch-none justify-center text-white select-none hover:text-system-blue-contrast pointer-coarse:w-5"
          :class="{
            'pointer-events-none':
              draggingTimelineMedia || (simple && !!production),
            'text-system-blue-contrast': pointerScrub
          }"
          :style="{
            left: `calc(var(--rail) + (100% - var(--rail)) * ${Math.min(time, trackSeconds) / trackSeconds})`,
            height:
              simple && production
                ? '100%'
                : 84 +
                  (pictureTimeline.draft?.markers.length ? 20 : 0) +
                  (pictureTimeline.view && (overlays.length || draggingVisual)
                    ? 32
                    : 0) +
                  'px'
          }"
          @pointerdown="grabPlayhead($event, true)"
        >
          <div
            class="pointer-events-none h-full w-px bg-current shadow-[0_0_2px_black]"
          />
          <div
            :class="{ 'pointer-events-auto': simple && !draggingTimelineMedia }"
            class="absolute top-0 h-3.5 w-3 rounded-t-sm bg-current [clip-path:polygon(0_0,100%_0,100%_60%,50%_100%,0_60%)]"
          />
        </div>
      </div>
      <slot
        v-if="!simple"
        :volume-tools="volumeTools"
        name="audio"
        :snap="snap"
        :targets="snapTargets"
        :add="() => quick?.open('music')"
      />
    </div>
    <slot name="source" />
  </div>
</template>
