<script setup lang="ts">
import { useEditorClock } from '~/composables/editor/useEditorClock';

import { hasVisualDrag, visualDropFrame } from '~/utils/editor/visualDrag';
import {
  useTimelineCutDrag,
  useTimelineDrag
} from '~/composables/editor/useTimelineDrag';
import { Bookmark, Scissors, SlidersHorizontal, X } from '@lucide/vue';
import {
  computed,
  nextTick,
  onBeforeUnmount,
  shallowRef,
  useId,
  watch
} from 'vue';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import {
  EDITOR_FPS,
  TOTAL_FRAMES as ORIGINAL_LENGTH
} from '#shared/studio-audio';
import {
  MAX_PICTURE_CLIPS,
  MAX_PICTURE_FADE_FRAMES,
  clipFrames,
  type PictureClip,
  MAX_TIMELINE_MARKERS,
  movePicture,
  movePictureRange,
  PICTURE_MEDIA_DRAG,
  type PictureMediaDrag,
  pictureAt,
  rollPicture,
  snapPictureFrame,
  splitPicture
} from '#shared/studio-timeline';

const { frames: trackFrames } = useEditorClock();
const props = defineProps<{
  timeline: PictureTimeline;
  production?: boolean;
  frame: number;
  busy: boolean;
  strip?: string;
  thumbnail: (cutIndex: number) => string | undefined;
  exactFrame: (sourceFrame: number) => string;
  sceneAnalysisUrl: string;
  loopingFrame: number | null;
  toolbarTarget: HTMLElement | null;
  scope: string;
}>();
const emit = defineEmits<{
  visualDrop: [event: DragEvent, frame: number];
  seek: [frame: number];
  reviewJoin: [frame: number];
}>();
const selected = defineModel<string | null>('selected', { required: true });

function backdrop(clip: PictureClip) {
  if (!props.strip) {
    const still = props.thumbnail(clip.cutIndex);
    return still ? { backgroundImage: `url(${still})` } : undefined;
  }
  // CSS positions are relative to the unused width of the sheet. Cropping by
  // source frames keeps thumbnails aligned after cuts, trims and reordering.
  const length = clip.sourceOutFrame - clip.sourceInFrame;
  const unused = ORIGINAL_LENGTH - length;
  return {
    backgroundImage: `url(${props.strip})`,
    backgroundSize: `${(ORIGINAL_LENGTH / length) * 100}% 100%`,
    backgroundPosition: `${unused > 0 ? (clip.sourceInFrame / unused) * 100 : 0}% 50%`,
    backgroundRepeat: 'no-repeat'
  };
}
const movementAnnouncement = shallowRef('');
const markerText = shallowRef<string | null>(null);
const markerFrame = shallowRef(0);
const markerInput = shallowRef<HTMLInputElement | null>(null);
const markerLabelId = useId();
const clipToolsId = useId();
const showClipTools = shallowRef(false);
const editingFade = shallowRef(false);
const comparing = shallowRef(false);
const compareRight = shallowRef(false);
const compareError = shallowRef(false);
const sceneChanges = shallowRef<number[] | null>(null);
const scanningScenes = shallowRef(false);
const scanError = shallowRef('');
let scanRequest: AbortController | null = null;

const action =
  'inline-flex min-h-7 items-center justify-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-system-blue disabled:opacity-40';
const toolbarButton =
  'inline-flex size-7 shrink-0 items-center justify-center gap-1.5 rounded text-(--edit-secondary) hover:bg-white/10 hover:text-[CanvasText] focus-visible:outline-2 focus-visible:outline-system-blue disabled:opacity-40 sm:h-8 sm:w-auto sm:px-2';
const disabled = computed(
  () =>
    props.busy ||
    props.timeline.saving ||
    props.timeline.loading ||
    props.timeline.conflict
);
const { slot, grab } = useTimelineCutDrag(
  () => props.scope,
  () => disabled.value,
  move
);
const clips = computed(() => props.timeline.draft?.clips ?? []);
const resize = useTimelineDrag();
const resizing = shallowRef<PictureClip[]>();
watch([disabled, clips], resize.cancel);
function canResize(index: number) {
  const left = clips.value[index],
    right = clips.value[index + 1];
  return (
    !!left &&
    !!right &&
    left.playFrames == null &&
    right.playFrames == null &&
    left.sourceOutFrame === right.sourceInFrame
  );
}
function resizeCut(event: PointerEvent, index: number) {
  if (disabled.value || !canResize(index)) return;
  const lane = (event.currentTarget as HTMLElement).closest('ol')!;
  const origin = event.clientX - lane.getBoundingClientRect().left;
  const original = clips.value;
  selected.value = original[index].id;
  resize.start(event, {
    move(x) {
      const box = lane.getBoundingClientRect();
      resizing.value = rollPicture(
        original,
        index,
        Math.round(((x - box.left - origin) * trackFrames.value) / box.width)
      );
    },
    drop() {
      if (!resizing.value || disabled.value || resizing.value === original)
        return;
      props.timeline.edit({ clips: resizing.value });
      emit('seek', props.timeline.positions[index].endFrame);
    },
    end() {
      resizing.value = undefined;
    }
  });
}
const markers = computed(() => props.timeline.draft?.markers ?? []);
const selectedIndex = computed(() =>
  clips.value.findIndex((clip) => clip.id === selected.value)
);
const selectedPosition = computed(
  () => props.timeline.positions[selectedIndex.value]
);
const comparison = computed(() => {
  const into = clips.value[selectedIndex.value + 1];
  const outOf = selectedPosition.value?.clip;
  if (!into || !outOf) return null;
  return [outOf.sourceOutFrame - 1, into.sourceInFrame];
});
watch(comparison, () => {
  compareRight.value = false;
  compareError.value = false;
});

const currentPosition = computed(() =>
  pictureAt(props.timeline.positions, props.frame)
);
const canSplit = computed(() =>
  Boolean(
    currentPosition.value &&
    props.frame > currentPosition.value.startFrame &&
    props.frame < currentPosition.value.endFrame &&
    clips.value.length < MAX_PICTURE_CLIPS
  )
);
const canRoll = computed(() => canResize(selectedIndex.value));
const sceneSuggestion = computed(() => {
  const left = selectedPosition.value?.clip;
  const right = clips.value[selectedIndex.value + 1];
  if (!canRoll.value || !left || !right || !sceneChanges.value) return null;
  const nearby = sceneChanges.value.filter(
    (frame) => frame > left.sourceInFrame && frame < right.sourceOutFrame
  );
  const closest = snapPictureFrame(left.sourceOutFrame, nearby, EDITOR_FPS / 2);
  return closest === left.sourceOutFrame ? null : closest - left.sourceOutFrame;
});
watch(
  () => props.sceneAnalysisUrl,
  () => {
    scanRequest?.abort();
    scanningScenes.value = false;
    sceneChanges.value = null;
    scanError.value = '';
  }
);
onBeforeUnmount(() => scanRequest?.abort());

async function scanScenes() {
  if (scanningScenes.value) return;
  const request = new AbortController();
  scanRequest = request;
  scanningScenes.value = true;
  scanError.value = '';
  try {
    const response = await fetch(props.sceneAnalysisUrl, {
      credentials: 'include',
      cache: 'no-store',
      signal: request.signal
    });
    if (response.status === 429)
      throw Error('다른 영상 처리가 끝나면 다시 시도해 주세요.');
    if (!response.ok) throw Error('장면 전환을 확인하지 못했어요.');
    const frames: number[] = await response.json();
    if (!request.signal.aborted) sceneChanges.value = frames;
  } catch (cause) {
    if (!request.signal.aborted)
      scanError.value =
        cause instanceof Error
          ? cause.message
          : '장면 전환을 확인하지 못했어요.';
  } finally {
    if (!request.signal.aborted) scanningScenes.value = false;
  }
}

watch(
  () => props.timeline.view,
  () => {
    selected.value = null;
    markerText.value = null;
    showClipTools.value = false;
  }
);

function displayFrame(frame: number) {
  const seconds = String(Math.floor(frame / EDITOR_FPS)).padStart(2, '0');
  return '00:' + seconds + ':' + String(frame % EDITOR_FPS).padStart(2, '0');
}
function move(id: string, targetSlot: number) {
  if (disabled.value) return;
  const next = movePicture(clips.value, id, targetSlot);
  applyMove(next, id);
}
function applyMove(next: PictureClip[], id: string) {
  if (next === clips.value) return;
  props.timeline.edit({ clips: next });
  selected.value = id;
  const position = props.timeline.positions.find((item) => item.clip.id === id);
  if (position) {
    emit('seek', position.startFrame);
    const index = props.timeline.positions.indexOf(position);
    const title =
      props.timeline.view?.sourceCuts[position.clip.cutIndex]?.title;
    movementAnnouncement.value = `${title ?? '컷'}, ${index + 1}번째 위치`;
  }
}
function locateSlot(event: DragEvent) {
  if (!event.dataTransfer?.types.includes(PICTURE_MEDIA_DRAG) || disabled.value)
    return;
  event.preventDefault();
  const { left, width } = (
    event.currentTarget as HTMLElement
  ).getBoundingClientRect();
  if (width <= 0) return;
  const at = ((event.clientX - left) * trackFrames.value) / width;
  const before = props.timeline.positions.findIndex(
    ({ startFrame, endFrame }) => at < (startFrame + endFrame) / 2
  );
  slot.value = before === -1 ? clips.value.length : before;
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
}
function allowVisualDrop(event: DragEvent) {
  if (!disabled.value && hasVisualDrag(event)) event.preventDefault();
}
function dropVisual(event: DragEvent) {
  if (disabled.value || !hasVisualDrag(event)) return;
  const frame = visualDropFrame(event, trackFrames.value);
  if (frame === null) return;
  event.preventDefault();
  emit('visualDrop', event, frame);
}
function startDrag(event: DragEvent, id: string) {
  if (!event.dataTransfer || disabled.value) return;
  const payload: PictureMediaDrag = { scope: props.scope, id };
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(PICTURE_MEDIA_DRAG, JSON.stringify(payload));
}
function endDrag() {
  slot.value = null;
}
function leaveTrack(event: DragEvent) {
  const target = event.relatedTarget;
  if (
    !(target instanceof Node) ||
    !(event.currentTarget as HTMLElement).contains(target)
  )
    endDrag();
}
function drop(event: DragEvent) {
  if (!event.dataTransfer?.types.includes(PICTURE_MEDIA_DRAG) || disabled.value)
    return;
  locateSlot(event);
  try {
    const payload: PictureMediaDrag = JSON.parse(
      event.dataTransfer.getData(PICTURE_MEDIA_DRAG)
    );
    if (payload?.scope !== props.scope || slot.value === null) return;
    if ('id' in payload && typeof payload.id === 'string') {
      move(payload.id, slot.value);
    } else if (
      'sourceRange' in payload &&
      Array.isArray(payload.sourceRange) &&
      payload.sourceRange.length === 2
    ) {
      const next = movePictureRange(
        clips.value,
        payload.sourceRange,
        slot.value,
        () => crypto.randomUUID()
      );
      const first = next.find(
        (clip) =>
          clip.sourceInFrame >= payload.sourceRange[0] &&
          clip.sourceOutFrame <= payload.sourceRange[1]
      );
      if (first) applyMove(next, first.id);
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  } finally {
    endDrag();
  }
}
function split() {
  if (disabled.value || !canSplit.value) return;
  const id = crypto.randomUUID();
  props.timeline.edit({ clips: splitPicture(clips.value, props.frame, id) });
  selected.value = id;
}
function roll(frames: number) {
  if (disabled.value || !canRoll.value) return;
  const next = rollPicture(clips.value, selectedIndex.value, frames);
  if (next === clips.value) return;
  props.timeline.edit({ clips: next });
  const position = selectedPosition.value;
  if (position) emit('seek', position.endFrame);
}
function fadeCapacity(
  clip: PictureClip,
  direction: 'fadeInFrames' | 'fadeOutFrames'
) {
  const opposite =
    direction === 'fadeInFrames' ? clip.fadeOutFrames : clip.fadeInFrames;
  return Math.min(
    MAX_PICTURE_FADE_FRAMES,
    clipFrames(clip) - 1 - (opposite ?? 0)
  );
}
function changeFade(
  event: Event,
  clip: PictureClip,
  key: 'fadeInFrames' | 'fadeOutFrames'
) {
  const input = event.currentTarget as HTMLInputElement;
  const value = input.valueAsNumber;
  if (!input.validity.valid || !Number.isInteger(value)) {
    input.value = String(clip[key] ?? 0);
    return;
  }
  if (value === (clip[key] ?? 0)) return;
  props.timeline.edit({
    clips: clips.value.map((item) =>
      item.id === clip.id ? { ...item, [key]: value } : item
    )
  });
}
const dipFrames = computed(() => {
  const left = selectedPosition.value?.clip;
  const right = clips.value[selectedIndex.value + 1];
  return left && right
    ? Math.min(
        6,
        fadeCapacity(left, 'fadeOutFrames'),
        fadeCapacity(right, 'fadeInFrames')
      )
    : 0;
});
function dipToBlack() {
  const left = selectedPosition.value?.clip;
  const right = clips.value[selectedIndex.value + 1];
  const length = dipFrames.value;
  if (!left || !right || length <= 0) return;
  props.timeline.edit({
    clips: clips.value.map((clip) => {
      if (clip.id === left.id) return { ...clip, fadeOutFrames: length };
      if (clip.id === right.id) return { ...clip, fadeInFrames: length };
      return clip;
    })
  });
}
function shortcuts(event: KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    disabled.value ||
    event.altKey ||
    (event.target instanceof Element &&
      event.target.closest('input, textarea, select, [contenteditable="true"]'))
  )
    return;
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (event.shiftKey || key === 'y') props.timeline.redo();
      else props.timeline.undo();
    }
  } else if (key === 's' && canSplit.value) {
    event.preventDefault();
    split();
  }
}
async function beginMarker() {
  markerFrame.value = props.frame;
  markerText.value =
    markers.value.find((marker) => marker.frame === props.frame)?.label ?? '';
  await nextTick();
  markerInput.value?.focus();
}
function saveMarker() {
  const label = markerText.value?.trim();
  if (!label) return;
  const updated = markers.value.filter(
    (marker) => marker.frame !== markerFrame.value
  );
  if (updated.length >= MAX_TIMELINE_MARKERS) return;
  props.timeline.edit({
    markers: [...updated, { frame: markerFrame.value, label }].sort(
      (a, b) => a.frame - b.frame
    )
  });
  markerText.value = null;
}
function removeMarker() {
  props.timeline.edit({
    markers: markers.value.filter(
      (marker) => marker.frame !== markerFrame.value
    )
  });
  markerText.value = null;
}
</script>

<template>
  <section aria-label="영상 컷 편집" @keydown="shortcuts">
    <p aria-live="polite" class="sr-only">{{ movementAnnouncement }}</p>
    <div v-if="markers.length" class="relative h-5" aria-label="타임라인 마커">
      <button
        v-for="marker in markers"
        :key="marker.frame"
        type="button"
        :aria-label="`${displayFrame(marker.frame)} 마커 · ${marker.label}`"
        :title="marker.label"
        class="absolute top-0 grid h-5 -translate-x-1/2 place-items-center px-1 text-system-blue-contrast focus-visible:outline-system-blue"
        :style="{ left: `${(marker.frame / trackFrames) * 100}%` }"
        @click="emit('seek', marker.frame)"
      >
        <Bookmark :size="12" fill="currentColor" aria-hidden="true" />
      </button>
    </div>
    <div class="relative mt-2" @dragover="allowVisualDrop" @drop="dropVisual">
      <ol
        class="relative flex h-12 gap-0.5"
        aria-label="편집 가능한 영상 컷"
        @dragover="locateSlot"
        @dragleave="leaveTrack"
        @drop="drop"
      >
        <li
          v-for="({ clip, startFrame, endFrame }, index) in timeline.positions"
          :key="clip.id"
          class="relative min-w-0 basis-0"
          :style="{
            flexGrow: resizing
              ? clipFrames(resizing[index])
              : endFrame - startFrame
          }"
        >
          <button
            type="button"
            :draggable="!disabled"
            :data-picture-clip="production ? clip.id : undefined"
            :aria-pressed="selected === clip.id"
            :aria-current="
              currentPosition?.clip.id === clip.id ? 'true' : undefined
            "
            :aria-label="`${index + 1}번째 컷 · ${timeline.view?.sourceCuts[clip.cutIndex]?.title ?? ''} · ${displayFrame(startFrame)}`"
            :title="`${timeline.view?.sourceCuts[clip.cutIndex]?.title ?? '컷'} · 끌어서 순서 변경 (Alt + ←/→)`"
            aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
            class="relative flex h-full w-full cursor-grab touch-pan-y select-none items-end overflow-hidden rounded-sm border border-(--edit-separator) bg-[#34343a] bg-cover bg-center text-left aria-current:border-system-blue/70 aria-pressed:border-system-blue aria-pressed:ring-1 aria-pressed:ring-system-blue focus-visible:outline-2 focus-visible:outline-system-blue"
            :style="backdrop(clip)"
            @click="
              selected = clip.id;
              emit('seek', startFrame);
            "
            @pointerdown="grab($event, clip.id)"
            @dragstart="startDrag($event, clip.id)"
            @dragend="endDrag"
            @keydown.alt.left.prevent="move(clip.id, index - 1)"
            @keydown.alt.right.prevent="move(clip.id, index + 2)"
          >
            <span
              class="w-full truncate bg-black/65 px-1.5 py-0.5 text-[10px] text-white"
            >
              {{ timeline.view?.sourceCuts[clip.cutIndex]?.title }}
            </span>
          </button>
          <span
            v-if="canResize(index)"
            role="separator"
            aria-orientation="vertical"
            :aria-label="index + 1 + '번째 컷 길이 조절'"
            tabindex="0"
            :aria-valuenow="endFrame"
            :aria-valuemax="trackFrames"
            class="absolute inset-y-0 -right-1.5 z-10 grid w-3 cursor-ew-resize touch-none place-items-center rounded hover:bg-white/25 focus-visible:outline-system-blue"
            @pointerdown.stop="resizeCut($event, index)"
            @keydown.left.prevent.stop="
              selected = clip.id;
              roll(-1);
            "
            @keydown.right.prevent.stop="
              selected = clip.id;
              roll(1);
            "
          >
            <span class="h-5 w-1 rounded-full bg-white/90 shadow-md" />
          </span>
        </li>
        <li
          v-if="slot !== null"
          aria-hidden="true"
          class="pointer-events-none absolute -inset-y-0.5 z-10 w-0.5 -translate-x-1/2 bg-system-blue"
          :style="{
            left: `${((timeline.positions[slot]?.startFrame ?? trackFrames) / trackFrames) * 100}%`
          }"
        />
      </ol>
      <slot name="visuals" />
    </div>
    <Teleport v-if="toolbarTarget" :to="toolbarTarget">
      <div
        role="group"
        aria-label="영상 컷 도구"
        class="flex items-center"
        @keydown="shortcuts"
      >
        <button
          type="button"
          :class="toolbarButton"
          aria-label="재생 위치에서 분할"
          title="재생 위치에서 분할"
          :disabled="disabled || !canSplit"
          @click="split"
        >
          <Scissors :size="14" aria-hidden="true" />
          <span class="hidden sm:inline">분할</span>
        </button>
        <button
          type="button"
          :class="toolbarButton"
          v-if="!production"
          aria-label="마커"
          title="마커"
          :disabled="disabled"
          @click="beginMarker"
        >
          <Bookmark :size="14" aria-hidden="true" />
          <span class="hidden sm:inline">마커</span>
        </button>
        <button
          type="button"
          :class="toolbarButton + ' aria-expanded:text-system-blue-contrast'"
          v-if="!production"
          aria-label="컷 도구"
          title="컷 도구"
          :aria-expanded="showClipTools"
          :aria-controls="clipToolsId"
          @click="showClipTools = !showClipTools"
        >
          <SlidersHorizontal :size="14" aria-hidden="true" />
          <span class="hidden sm:inline">컷 도구</span>
        </button>
      </div>
    </Teleport>
    <div
      :id="clipToolsId"
      v-show="showClipTools"
      class="my-2 rounded border border-(--edit-separator) bg-black/10 px-2 py-1.5"
    >
      <div class="flex flex-wrap items-center gap-1.5">
        <select
          :value="selected ?? ''"
          aria-label="편집할 영상 컷"
          class="min-h-7 max-w-40 rounded border border-(--edit-separator) bg-(--edit-panel) px-1.5 text-xs focus-visible:outline-system-blue"
          @change="
            (event) => {
              selected =
                (event.currentTarget as HTMLSelectElement).value || null;
              if (selectedPosition) emit('seek', selectedPosition.startFrame);
            }
          "
        >
          <option value="">컷 선택</option>
          <option
            v-for="({ clip }, index) in timeline.positions"
            :key="clip.id"
            :value="clip.id"
          >
            {{ index + 1 }}.
            {{ timeline.view?.sourceCuts[clip.cutIndex]?.title }}
          </option>
        </select>
      </div>
      <div
        v-if="selectedPosition"
        class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-(--edit-secondary)"
      >
        <span class="tabular-nums"
          >{{ displayFrame(selectedPosition.startFrame) }}–{{
            displayFrame(selectedPosition.endFrame)
          }}</span
        >
        <button
          type="button"
          :class="action"
          :disabled="disabled || !canRoll"
          aria-label="선택한 컷의 끝 경계를 한 프레임 앞당기기"
          @click="roll(-1)"
        >
          경계 −1
        </button>
        <button
          type="button"
          :class="action"
          :disabled="disabled || !canRoll"
          aria-label="선택한 컷의 끝 경계를 한 프레임 늦추기"
          @click="roll(1)"
        >
          경계 +1
        </button>
        <button
          type="button"
          :class="action"
          :disabled="disabled || !canRoll"
          @click="roll(frame - selectedPosition.endFrame)"
        >
          재생 위치로 경계 이동
        </button>
        <button
          v-if="comparison"
          type="button"
          :class="action"
          :aria-expanded="comparing"
          @click="
            comparing = !comparing;
            compareRight = false;
            compareError = false;
          "
        >
          경계 비교
        </button>
        <button
          v-if="comparison"
          type="button"
          :class="action"
          :aria-pressed="loopingFrame === selectedPosition.endFrame"
          @click="emit('reviewJoin', selectedPosition.endFrame)"
        >
          {{
            loopingFrame === selectedPosition.endFrame
              ? '경계 반복 끄기'
              : '경계 반복 재생'
          }}
        </button>
      </div>
      <div
        v-if="canRoll"
        class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-(--edit-secondary)"
      >
        <button
          v-if="sceneChanges === null"
          type="button"
          :class="action"
          :disabled="disabled || scanningScenes"
          @click="scanScenes"
        >
          {{ scanningScenes ? '장면 전환 확인 중…' : '장면 전환 찾기' }}
        </button>
        <button
          v-else-if="sceneSuggestion !== null"
          type="button"
          :class="action"
          :disabled="disabled"
          @click="roll(sceneSuggestion)"
        >
          경계 {{ sceneSuggestion > 0 ? '+' : '' }}{{ sceneSuggestion }}프레임
          적용
        </button>
        <span v-else>앞뒤 12프레임 안에 이동할 경계가 없어요.</span>
        <p v-if="scanError" role="alert" class="text-red-300">
          {{ scanError }}
        </p>
      </div>
      <div
        v-if="selectedPosition"
        class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-(--edit-secondary)"
      >
        <button
          type="button"
          :class="action"
          :aria-expanded="editingFade"
          @click="editingFade = !editingFade"
        >
          영상 페이드
        </button>
        <template v-if="editingFade">
          <label
            v-for="field in [
              { key: 'fadeInFrames', name: '영상 페이드 인(프레임)' },
              { key: 'fadeOutFrames', name: '영상 페이드 아웃(프레임)' }
            ] as const"
            :key="selectedPosition.clip.id + field.key"
            class="flex items-center gap-1"
          >
            {{ field.name }}
            <input
              :key="selectedPosition.clip[field.key] ?? 0"
              type="number"
              min="0"
              step="1"
              :max="fadeCapacity(selectedPosition.clip, field.key)"
              :value="selectedPosition.clip[field.key] ?? 0"
              :disabled="
                disabled || !fadeCapacity(selectedPosition.clip, field.key)
              "
              class="w-14 rounded border border-(--edit-separator) bg-black/15 px-1 py-0.5 tabular-nums"
              @keydown.enter.prevent="
                ($event.currentTarget as HTMLInputElement).blur()
              "
              @blur="changeFade($event, selectedPosition.clip, field.key)"
            />
          </label>
          <button
            v-if="comparison"
            type="button"
            :class="action"
            :disabled="disabled || dipFrames === 0"
            @click="dipToBlack"
          >
            검정으로 전환
          </button>
        </template>
      </div>
      <div
        v-if="comparing && comparison"
        class="mt-2 grid w-fit grid-cols-2 gap-2 text-[11px] text-(--edit-secondary)"
        aria-label="원본 경계 프레임"
      >
        <figure>
          <figcaption>이전 컷 마지막</figcaption>
          <img
            :key="comparison[0]"
            :src="exactFrame(comparison[0])"
            alt="이전 컷 마지막 프레임"
            class="mt-0.5 aspect-[9/16] w-16 rounded bg-black object-cover"
            @load="compareRight = true"
            @error="
              compareError = true;
              compareRight = true;
            "
          />
        </figure>
        <figure>
          <figcaption>다음 컷 처음</figcaption>
          <img
            v-if="compareRight"
            :key="comparison[1]"
            :src="exactFrame(comparison[1])"
            alt="다음 컷 첫 프레임"
            class="mt-0.5 aspect-[9/16] w-16 rounded bg-black object-cover"
            @error="compareError = true"
          />
          <div v-else class="mt-0.5 aspect-[9/16] w-16 rounded bg-black/30" />
        </figure>
        <p v-if="compareError" role="alert" class="col-span-2 text-red-300">
          경계 프레임을 불러오지 못했어요.
        </p>
      </div>
    </div>
    <form
      data-timeline-edit
      v-if="markerText !== null"
      class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs"
      @submit.prevent="saveMarker"
    >
      <label :for="markerLabelId" class="tabular-nums text-(--edit-secondary)"
        >{{ displayFrame(markerFrame) }} 마커</label
      >
      <input
        :id="markerLabelId"
        ref="markerInput"
        v-model="markerText"
        maxlength="50"
        required
        class="min-h-7 rounded border border-(--edit-separator) bg-black/15 px-2 focus-visible:outline-system-blue"
      />
      <button type="submit" :class="action" :disabled="disabled">저장</button>
      <button
        v-if="markers.some((marker) => marker.frame === markerFrame)"
        type="button"
        :class="action"
        :disabled="disabled"
        @click="removeMarker"
      >
        삭제
      </button>
      <button
        type="button"
        :class="action"
        aria-label="마커 편집 취소"
        @click="markerText = null"
      >
        <X :size="13" aria-hidden="true" />
      </button>
    </form>
    <p v-if="timeline.error" role="alert" class="mt-1 text-xs text-red-300">
      {{ timeline.error }}
    </p>
    <button
      v-if="timeline.conflict"
      type="button"
      :class="action + ' mt-1'"
      @click="timeline.reload()"
    >
      저장된 영상 편집 다시 불러오기
    </button>
  </section>
</template>
