<script setup lang="ts">
import { Music2, VolumeX } from '@lucide/vue';
import { computed } from 'vue';
import type { AudioEditor } from '~/composables/useAudioEditor';
import {
  AUDIO_CLIP_DRAG,
  AUDIO_MEDIA_DRAG,
  EDITOR_FPS,
  TOTAL_FRAMES,
  endFrame,
  type AudioClip
} from '#shared/studio-audio';

const props = defineProps<{
  editor: AudioEditor;
  frame: number;
  selected: string | null;
}>();
const emit = defineEmits<{ select: [id: string | null] }>();
const smallButton =
  'inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-(--edit-accent) disabled:cursor-default disabled:opacity-40';
const gripOffset = 'application/x-hype-audio-offset';
const disabled = computed(
  () => !props.editor.ready || Boolean(props.editor.operation)
);
const active = computed(() =>
  props.editor.draft.clips.find((item) => item.id === props.selected)
);
const mediaById = computed(
  () => new Map(props.editor.media.map((media) => [media.id, media]))
);
const clipRows = computed(() =>
  props.editor.draft.clips.map((clip) => ({
    clip,
    name: mediaById.value.get(clip.mediaId)?.name ?? '음악'
  }))
);
const fields = computed(() => {
  const clip = active.value;
  const asset = clip && mediaById.value.get(clip.mediaId);
  if (!clip || !asset) return [];
  return [
    {
      key: 'startFrame',
      label: '시작 프레임',
      min: 0,
      max: TOTAL_FRAMES - clip.durationFrames
    },
    {
      key: 'sourceInFrame',
      label: '음원 시작 프레임',
      min: 0,
      max: asset.durationFrames - clip.durationFrames
    },
    {
      key: 'durationFrames',
      label: '길이(프레임)',
      min: 1,
      max: Math.min(
        TOTAL_FRAMES - clip.startFrame,
        asset.durationFrames - clip.sourceInFrame
      )
    },
    { key: 'volume', label: '클립 음량(%)', min: 0, max: 100 }
  ] as const;
});
const canTrim = computed(
  () =>
    active.value &&
    props.frame > active.value.startFrame &&
    props.frame < endFrame(active.value)
);

function frameLabel(frame: number) {
  return `${String(Math.floor(frame / EDITOR_FPS)).padStart(2, '0')}:${String(frame % EDITOR_FPS).padStart(2, '0')}`;
}
function allowDrop(event: DragEvent) {
  const data = event.dataTransfer;
  if (
    disabled.value ||
    !data?.types.some(
      (type) => type === AUDIO_MEDIA_DRAG || type === AUDIO_CLIP_DRAG
    )
  )
    return;
  event.preventDefault();
  data.dropEffect = data.types.includes(AUDIO_CLIP_DRAG) ? 'move' : 'copy';
}
function drop(event: DragEvent) {
  const data = event.dataTransfer;
  if (
    !data?.types.some(
      (type) => type === AUDIO_MEDIA_DRAG || type === AUDIO_CLIP_DRAG
    )
  )
    return;
  event.preventDefault();
  if (disabled.value) return;
  const { left, width } = (
    event.currentTarget as HTMLElement
  ).getBoundingClientRect();
  if (width <= 0) return;
  const at = Math.max(
    0,
    Math.min(
      TOTAL_FRAMES,
      Math.round(((event.clientX - left) * TOTAL_FRAMES) / width)
    )
  );
  const moved = props.editor.draft.clips.find(
    (item) => item.id === data.getData(AUDIO_CLIP_DRAG)
  );
  if (moved) {
    const offset = Number(data.getData(gripOffset));
    if (props.editor.upsert({ ...moved, startFrame: at - offset }))
      emit('select', moved.id);
    return;
  }
  const id = props.editor.place(data.getData(AUDIO_MEDIA_DRAG), at);
  if (id) emit('select', id);
}
function startDrag(event: DragEvent, clip: AudioClip) {
  const data = event.dataTransfer;
  if (!data) return;
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const fraction = box.width ? (event.clientX - box.left) / box.width : 0;
  data.effectAllowed = 'move';
  data.setData(AUDIO_CLIP_DRAG, clip.id);
  data.setData(gripOffset, String(Math.round(fraction * clip.durationFrames)));
}
function nudge(event: KeyboardEvent, clip: AudioClip, direction: number) {
  if (disabled.value) return;
  const step = event.shiftKey ? EDITOR_FPS : 1;
  if (
    props.editor.upsert({
      ...clip,
      startFrame: clip.startFrame + direction * step
    })
  )
    emit('select', clip.id);
}
function changeField(
  event: Event,
  clip: AudioClip,
  key: 'startFrame' | 'sourceInFrame' | 'durationFrames' | 'volume'
) {
  const input = event.currentTarget as HTMLInputElement;
  const value = input.valueAsNumber;
  if (value === clip[key]) return;
  if (
    !input.validity.valid ||
    !Number.isInteger(value) ||
    !props.editor.upsert({ ...clip, [key]: value })
  )
    input.value = String(clip[key]);
}
function trim(clip: AudioClip, fromStart: boolean) {
  if (!canTrim.value) return;
  const elapsed = props.frame - clip.startFrame;
  const sliced = fromStart
    ? {
        startFrame: props.frame,
        sourceInFrame: clip.sourceInFrame + elapsed,
        durationFrames: endFrame(clip) - props.frame
      }
    : { durationFrames: elapsed };
  props.editor.upsert({ ...clip, ...sliced });
}
function remove(clip: AudioClip) {
  props.editor.edit({
    keepOriginal: props.editor.draft.keepOriginal,
    clips: props.editor.draft.clips.filter((item) => item.id !== clip.id)
  });
  emit('select', null);
}
</script>

<template>
  <section class="mt-2" aria-label="음악 트랙">
    <div class="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span class="inline-flex items-center gap-1.5"
        ><Music2 :size="13" aria-hidden="true" />음악</span
      >
      <label
        class="inline-flex cursor-pointer items-center gap-1.5 text-(--edit-secondary)"
      >
        <input
          type="checkbox"
          class="accent-(--edit-accent)"
          :disabled="disabled"
          :checked="editor.draft.keepOriginal"
          @change="
            editor.edit({
              clips: editor.draft.clips,
              keepOriginal: ($event.currentTarget as HTMLInputElement).checked
            })
          "
        />
        원본 소리 유지
      </label>
      <span v-if="!editor.draft.keepOriginal" class="text-(--edit-secondary)"
        >영상에 들어 있는 목소리와 배경음도 꺼져요.</span
      >
      <button
        type="button"
        :class="smallButton + ' ml-auto'"
        :disabled="!editor.canUndo || disabled"
        @click="editor.undo()"
      >
        실행 취소
      </button>
      <button
        type="button"
        :class="smallButton"
        :disabled="!editor.dirty || disabled"
        @click="editor.commit()"
      >
        {{ editor.operation === 'save' ? '저장 중…' : '음악 편집 저장' }}
      </button>
    </div>
    <div
      aria-label="오디오 클립 놓기"
      class="relative h-9 rounded border border-dashed border-(--edit-separator) bg-black/10"
      @dragover="allowDrop"
      @drop="drop"
    >
      <span
        v-if="!clipRows.length"
        class="pointer-events-none absolute left-2 top-2.5 text-[10px] text-(--edit-secondary)"
        >미디어에서 음악을 끌어다 놓으세요.</span
      >
      <button
        v-for="{ clip, name } in clipRows"
        :key="clip.id"
        type="button"
        :aria-label="`${name} · ${frameLabel(clip.startFrame)}부터`"
        :title="name"
        :aria-pressed="selected === clip.id"
        :draggable="!disabled"
        @dragstart="startDrag($event, clip)"
        @click="emit('select', clip.id)"
        @keydown.left.prevent="nudge($event, clip, -1)"
        @keydown.right.prevent="nudge($event, clip, 1)"
        class="absolute inset-y-0.5 flex min-w-px cursor-grab items-center gap-1 overflow-hidden rounded border border-(--edit-accent)/50 bg-(--edit-accent)/20 px-1 text-left text-[10px] aria-pressed:border-(--edit-accent) aria-pressed:bg-(--edit-accent)/35 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-(--edit-accent)"
        :style="{
          left: (clip.startFrame / TOTAL_FRAMES) * 100 + '%',
          width: (clip.durationFrames / TOTAL_FRAMES) * 100 + '%'
        }"
      >
        <VolumeX
          v-if="clip.muted"
          :size="10"
          class="shrink-0"
          aria-hidden="true"
        />
        <span class="truncate">{{ name }}</span>
      </button>
    </div>
    <div
      v-if="active && fields.length"
      class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-(--edit-secondary)"
      aria-label="선택한 음악 클립 편집"
    >
      <label
        v-for="{ key, label, min, max } in fields"
        :key="active.id + key"
        class="flex items-center gap-1"
      >
        {{ label }}
        <input
          :key="active[key]"
          :aria-label="label"
          type="number"
          :min="min"
          :max="max"
          step="1"
          :value="active[key]"
          :disabled="disabled"
          class="w-14 rounded border border-(--edit-separator) bg-black/15 px-1 py-0.5 tabular-nums focus-visible:outline-(--edit-accent)"
          @keydown.enter.prevent="
            ($event.currentTarget as HTMLInputElement).blur()
          "
          @blur="changeField($event, active, key)"
        />
      </label>
      <button
        type="button"
        :class="smallButton"
        :disabled="disabled || !canTrim"
        @click="trim(active, true)"
      >
        재생 위치 앞 자르기
      </button>
      <button
        type="button"
        :class="smallButton"
        :disabled="disabled || !canTrim"
        @click="trim(active, false)"
      >
        재생 위치 뒤 자르기
      </button>
      <button
        type="button"
        :class="smallButton"
        :disabled="disabled"
        :aria-pressed="active.muted"
        @click="editor.upsert({ ...active, muted: !active.muted })"
      >
        {{ active.muted ? '음소거 해제' : '클립 음소거' }}
      </button>
      <button
        type="button"
        :class="smallButton"
        :disabled="disabled"
        @click="remove(active)"
      >
        타임라인에서 제거
      </button>
    </div>
    <p v-if="editor.error" role="alert" class="mt-1 text-xs text-red-300">
      {{ editor.error }}
    </p>
    <button
      v-if="editor.conflict || (!editor.ready && editor.error)"
      type="button"
      :class="smallButton + ' mt-1'"
      :disabled="Boolean(editor.operation)"
      @click="editor.reload()"
    >
      저장된 음악 편집 다시 불러오기
    </button>
    <p
      v-if="editor.dirty && !editor.error"
      class="mt-1 text-[11px] text-(--edit-secondary)"
    >
      저장하지 않은 음악 편집
    </p>
  </section>
</template>
