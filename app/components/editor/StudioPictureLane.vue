<script setup lang="ts">
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Redo2,
  Scissors,
  Undo2,
  X
} from '@lucide/vue';
import { computed, nextTick, shallowRef, useId, watch } from 'vue';
import type { PictureTimeline } from '~/composables/usePictureTimeline';
import { EDITOR_FPS, TOTAL_FRAMES } from '#shared/studio-audio';
import {
  MAX_PICTURE_CLIPS,
  MAX_TIMELINE_MARKERS,
  movePicture,
  pictureAt,
  rollPicture,
  splitPicture
} from '#shared/studio-timeline';

const props = defineProps<{
  timeline: PictureTimeline;
  frame: number;
  busy: boolean;
  thumbnail: (cutIndex: number) => string | undefined;
  exactFrame: (sourceFrame: number) => string;
}>();
const emit = defineEmits<{ seek: [frame: number] }>();
const selected = shallowRef<string | null>(null);
const dragged = shallowRef<string | null>(null);
const slot = shallowRef<number | null>(null);
const markerText = shallowRef<string | null>(null);
const markerFrame = shallowRef(0);
const markerInput = shallowRef<HTMLInputElement | null>(null);
const markerLabelId = useId();
const comparing = shallowRef(false);
const compareRight = shallowRef(false);
const compareError = shallowRef(false);
const action =
  'inline-flex min-h-7 items-center justify-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-(--edit-accent) disabled:opacity-40';
const disabled = computed(
  () =>
    props.busy ||
    props.timeline.saving ||
    props.timeline.loading ||
    props.timeline.conflict
);
const clips = computed(() => props.timeline.draft?.clips ?? []);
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
const canRoll = computed(() => {
  const first = clips.value[selectedIndex.value];
  const second = clips.value[selectedIndex.value + 1];
  return Boolean(
    first && second && first.sourceOutFrame === second.sourceInFrame
  );
});
watch(
  () => props.timeline.view,
  () => {
    selected.value = null;
    markerText.value = null;
  }
);

function displayFrame(frame: number) {
  const seconds = String(Math.floor(frame / EDITOR_FPS)).padStart(2, '0');
  return seconds + ':' + String(frame % EDITOR_FPS).padStart(2, '0');
}
function move(id: string, targetSlot: number) {
  const next = movePicture(clips.value, id, targetSlot);
  if (next === clips.value) return;
  props.timeline.edit({ clips: next });
  selected.value = id;
  const position = props.timeline.positions.find((item) => item.clip.id === id);
  if (position) emit('seek', position.startFrame);
}
function locateSlot(event: DragEvent) {
  if (!dragged.value || disabled.value) return;
  event.preventDefault();
  const { left, width } = (
    event.currentTarget as HTMLElement
  ).getBoundingClientRect();
  const at = ((event.clientX - left) * TOTAL_FRAMES) / width;
  const before = props.timeline.positions.findIndex(
    ({ startFrame, endFrame }) => at < (startFrame + endFrame) / 2
  );
  slot.value = before === -1 ? clips.value.length : before;
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
}
function startDrag(event: DragEvent, id: string) {
  if (!event.dataTransfer || disabled.value) return;
  dragged.value = id;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('application/x-hype-picture-clip', id);
}
function endDrag() {
  dragged.value = null;
  slot.value = null;
}
function drop(event: DragEvent) {
  if (!event.dataTransfer || !dragged.value) return;
  event.preventDefault();
  locateSlot(event);
  const id = event.dataTransfer.getData('application/x-hype-picture-clip');
  if (id === dragged.value && slot.value !== null && !disabled.value)
    move(id, slot.value);
  endDrag();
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
  <section aria-label="영상 컷 편집">
    <div v-if="markers.length" class="relative h-5" aria-label="타임라인 마커">
      <button
        v-for="marker in markers"
        :key="marker.frame"
        type="button"
        :aria-label="`${displayFrame(marker.frame)} 마커 · ${marker.label}`"
        :title="marker.label"
        class="absolute top-0 grid h-5 -translate-x-1/2 place-items-center px-1 text-(--edit-accent) focus-visible:outline-(--edit-accent)"
        :style="{ left: `${(marker.frame / TOTAL_FRAMES) * 100}%` }"
        @click="emit('seek', marker.frame)"
      >
        <Bookmark :size="12" fill="currentColor" aria-hidden="true" />
      </button>
    </div>
    <ol
      class="relative mt-2 flex h-12 gap-0.5"
      aria-label="편집 가능한 영상 컷"
      @dragover="locateSlot"
      @drop="drop"
    >
      <li
        v-for="({ clip, startFrame, endFrame }, index) in timeline.positions"
        :key="clip.id"
        class="min-w-0 basis-0"
        :style="{ flexGrow: endFrame - startFrame }"
      >
        <button
          type="button"
          :draggable="!disabled"
          :aria-pressed="selected === clip.id"
          :aria-current="
            currentPosition?.clip.id === clip.id ? 'true' : undefined
          "
          :aria-label="`${index + 1}번째 컷 · ${timeline.view?.sourceCuts[clip.cutIndex]?.title ?? ''} · ${displayFrame(startFrame)}`"
          :title="timeline.view?.sourceCuts[clip.cutIndex]?.title"
          class="relative flex h-full w-full cursor-grab items-end overflow-hidden rounded-sm border border-(--edit-separator) bg-[#34343a] bg-cover bg-center text-left aria-current:border-(--edit-accent)/70 aria-pressed:border-(--edit-accent) aria-pressed:ring-1 aria-pressed:ring-(--edit-accent) focus-visible:outline-2 focus-visible:outline-(--edit-accent)"
          :style="
            thumbnail(clip.cutIndex)
              ? { backgroundImage: `url(${thumbnail(clip.cutIndex)})` }
              : undefined
          "
          @click="
            selected = clip.id;
            emit('seek', startFrame);
          "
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
      </li>
      <li
        v-if="slot !== null"
        aria-hidden="true"
        class="pointer-events-none absolute -inset-y-0.5 z-10 w-0.5 -translate-x-1/2 bg-(--edit-accent)"
        :style="{
          left: `${((timeline.positions[slot]?.startFrame ?? TOTAL_FRAMES) / TOTAL_FRAMES) * 100}%`
        }"
      />
    </ol>
    <div
      class="mt-1.5 flex flex-wrap items-center gap-1.5"
      aria-label="영상 컷 도구"
    >
      <button
        type="button"
        :class="action"
        :disabled="disabled || !canSplit"
        @click="split"
      >
        <Scissors :size="13" aria-hidden="true" /> 재생 위치에서 분할
      </button>
      <button
        type="button"
        :class="action"
        :disabled="disabled || selectedIndex <= 0"
        aria-label="선택한 컷 앞으로 이동"
        @click="selected && move(selected, selectedIndex - 1)"
      >
        <ArrowLeft :size="13" aria-hidden="true" />
      </button>
      <button
        type="button"
        :class="action"
        :disabled="
          disabled || selectedIndex < 0 || selectedIndex >= clips.length - 1
        "
        aria-label="선택한 컷 뒤로 이동"
        @click="selected && move(selected, selectedIndex + 2)"
      >
        <ArrowRight :size="13" aria-hidden="true" />
      </button>
      <button
        type="button"
        :class="action"
        :disabled="disabled"
        @click="beginMarker"
      >
        <Bookmark :size="13" aria-hidden="true" /> 마커
      </button>
      <label
        class="inline-flex items-center gap-1.5 text-xs text-(--edit-secondary)"
      >
        컷 선택
        <select
          :value="selected ?? ''"
          aria-label="편집할 영상 컷"
          class="min-h-7 max-w-40 rounded border border-(--edit-separator) bg-(--edit-panel) px-1.5 focus-visible:outline-(--edit-accent)"
          @change="
            (event) => {
              selected =
                (event.currentTarget as HTMLSelectElement).value || null;
              if (selectedPosition) emit('seek', selectedPosition.startFrame);
            }
          "
        >
          <option value="">선택</option>
          <option
            v-for="({ clip }, index) in timeline.positions"
            :key="clip.id"
            :value="clip.id"
          >
            {{ index + 1 }}.
            {{ timeline.view?.sourceCuts[clip.cutIndex]?.title }}
          </option>
        </select>
      </label>
      <button
        type="button"
        :class="action + ' ml-auto'"
        aria-label="영상 편집 실행 취소"
        :disabled="disabled || !timeline.canUndo"
        @click="timeline.undo()"
      >
        <Undo2 :size="13" aria-hidden="true" />
      </button>
      <button
        type="button"
        :class="action"
        aria-label="영상 편집 다시 실행"
        :disabled="disabled || !timeline.canRedo"
        @click="timeline.redo()"
      >
        <Redo2 :size="13" aria-hidden="true" />
      </button>
      <button
        type="button"
        :class="action"
        :disabled="disabled || !timeline.dirty"
        @click="timeline.persist()"
      >
        {{ timeline.saving ? '저장 중…' : '영상 편집 저장' }}
      </button>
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
    </div>
    <div
      v-if="comparing && comparison"
      class="mt-2 grid w-fit grid-cols-2 gap-2 text-[11px] text-(--edit-secondary)"
      aria-label="정확한 경계 프레임"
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
    <form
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
        class="min-h-7 rounded border border-(--edit-separator) bg-black/15 px-2 focus-visible:outline-(--edit-accent)"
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
    <p
      v-else-if="timeline.dirty"
      class="mt-1 text-[11px] text-(--edit-secondary)"
    >
      저장하지 않은 영상 편집
    </p>
  </section>
</template>
