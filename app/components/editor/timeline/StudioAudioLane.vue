<script setup lang="ts">
import { useEditorClock } from '~/composables/editor/useEditorClock';

import { useTimelineDrag } from '~/composables/editor/useTimelineDrag';
import { Music2, VolumeX, Volume2, Trash2, X } from '@lucide/vue';
import { computed, onMounted, shallowRef, watch } from 'vue';
import type { AudioEditor } from '~/composables/editor/useAudioEditor';
import {
  AUDIO_CLIP_DRAG,
  AUDIO_MEDIA_DRAG,
  AUDIO_TRACKS,
  audioMediaUrl,
  audioTrack,
  fitAudioFades,
  EDITOR_FPS,
  endFrame,
  type AudioClip,
  type AudioTrack
} from '#shared/studio-audio';

import { snapPictureFrame } from '#shared/studio-timeline';

const { frames: trackFrames } = useEditorClock();
const props = defineProps<{
  editor: AudioEditor;
  preview?: import('#shared/studio-audio').Arrangement;
  production?: boolean;
  quick?: boolean;
  volumeTools?: HTMLElement | null;
  url: string;
  frame: number;
  busy?: boolean;
  sharedToolbar?: boolean;
  mediaVisible: boolean;
  dragging: boolean;
  snap: boolean;
  snapTargets: number[];
  selected: string | null;
}>();
const emit = defineEmits<{
  add: [];
  select: [id: string | null];
  dragging: [active: boolean];
}>();
const smallButton =
  'inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-system-blue disabled:cursor-default disabled:opacity-40';
const gripOffset = 'application/x-hype-audio-offset';
const disabled = computed(
  () =>
    !!props.preview ||
    props.busy ||
    props.editor.conflict ||
    !props.editor.ready ||
    Boolean(props.editor.operation)
);
const active = computed(() =>
  props.editor.draft.clips.find((item) => item.id === props.selected)
);
const mediaById = computed(
  () => new Map(props.editor.media.map((media) => [media.id, media]))
);
const waveforms = shallowRef<Record<string, number[]>>({});
onMounted(() => {
  watch(
    () => props.url,
    (url, _previous, onCleanup) => {
      waveforms.value = {};
      const controller = new AbortController();
      const pending = new Set<string>();
      const stop = watch(
        () => props.editor.draft.clips,
        (clips) => {
          for (const id of new Set(clips.map((clip) => clip.mediaId))) {
            if (waveforms.value[id] || pending.has(id)) continue;
            pending.add(id);
            void fetch(audioMediaUrl(url, id) + '/waveform', {
              credentials: 'include',
              signal: controller.signal
            })
              .then(async (response) =>
                response.ok ? ((await response.json()) as number[]) : []
              )
              .then((peaks) => {
                if (!controller.signal.aborted)
                  waveforms.value = { ...waveforms.value, [id]: peaks };
              })
              .catch(() => {})
              .finally(() => pending.delete(id));
          }
        },
        { immediate: true }
      );
      onCleanup(() => {
        stop();
        controller.abort();
      });
    },
    { immediate: true }
  );
});

function waveformStyle(clip: AudioClip) {
  const original = props.editor.draft.clips.find(
    (c) =>
      c.mediaId === clip.mediaId &&
      audioTrack(c) === audioTrack(clip) &&
      c.startFrame <= clip.startFrame &&
      endFrame(c) > clip.startFrame
  );
  const scale = (volume: number) => Math.min(1.2, Math.sqrt(volume / 40));
  return {
    '--level': scale(clip.volume),
    '--previous-level': scale(original?.volume ?? clip.volume)
  };
}

function waveformBars(clip: AudioClip) {
  const peaks = waveforms.value[clip.mediaId];
  const duration = mediaById.value.get(clip.mediaId)?.durationFrames;
  if (!peaks?.length || !duration) return [];
  const bars = Math.min(
    props.production
      ? Math.ceil((peaks.length * clip.durationFrames) / duration)
      : 32,
    clip.durationFrames
  );
  return Array.from({ length: bars }, (_, index) => {
    const inFrame = clip.sourceInFrame + (index * clip.durationFrames) / bars;
    const bucket = Math.min(
      peaks.length - 1,
      Math.floor((inFrame / duration) * peaks.length)
    );
    return peaks[bucket];
  });
}
const drag = useTimelineDrag();
const moving = shallowRef<AudioClip>();
watch([disabled, () => props.url], drag.cancel);
function grab(event: PointerEvent, clip: AudioClip) {
  if (!props.quick || disabled.value) return;
  const lane = (event.currentTarget as HTMLElement).parentElement!;
  const asset = mediaById.value.get(clip.mediaId);
  if (!asset) return;
  const edge = (event.target as HTMLElement).dataset.edge;
  const origin = event.clientX - lane.getBoundingClientRect().left;
  const others = props.editor.draft.clips.filter(
    (c) => c.id !== clip.id && audioTrack(c) === audioTrack(clip)
  );
  const left = Math.max(
    0,
    ...others.filter((c) => endFrame(c) <= clip.startFrame).map(endFrame)
  );
  const right = Math.min(
    trackFrames.value,
    ...others
      .filter((c) => c.startFrame >= endFrame(clip))
      .map((c) => c.startFrame)
  );
  const clamp = (n: number, min: number, max: number) =>
    Math.max(min, Math.min(max, n));
  drag.start(event, {
    threshold: 4,
    move(x) {
      const bounds = lane.getBoundingClientRect();
      const delta = Math.round(
        ((x - bounds.left - origin) * trackFrames.value) / bounds.width
      );
      const start = clip.startFrame;
      const end = endFrame(clip);
      const snap = (frame: number) =>
        props.snap && !event.altKey
          ? snapPictureFrame(
              frame,
              props.snapTargets,
              Math.ceil((5 * trackFrames.value) / bounds.width)
            )
          : frame;
      if (edge === 'start') {
        const next = clamp(
          snap(start + delta),
          Math.max(left, start - clip.sourceInFrame),
          end - 1
        );
        moving.value = fitAudioFades({
          ...clip,
          startFrame: next,
          sourceInFrame: clip.sourceInFrame + next - start,
          durationFrames: end - next
        });
      } else if (edge === 'end') {
        const next = clamp(
          snap(end + delta),
          start + 1,
          Math.min(right, start + asset.durationFrames - clip.sourceInFrame)
        );
        moving.value = fitAudioFades({ ...clip, durationFrames: next - start });
      } else
        moving.value = {
          ...clip,
          startFrame: clamp(
            snap(start + delta),
            left,
            right - clip.durationFrames
          )
        };
    },
    drop() {
      if (moving.value && !disabled.value && props.editor.upsert(moving.value))
        emit('select', clip.id);
    },
    end() {
      moving.value = undefined;
    }
  });
}
const clipRows = computed(() =>
  (props.preview ?? props.editor.draft).clips
    .map((c) => (moving.value?.id === c.id ? moving.value : c))
    .map((clip) => ({
      clip,
      name:
        mediaById.value.get(clip.mediaId)?.name ??
        (clip.mediaId.startsWith('voice-preview-') ? '내레이션' : '음악'),
      waveform: waveformBars(clip)
    }))
);
const rowsForTrack = computed(() => {
  const rows = AUDIO_TRACKS.map((track) => ({
    track,
    clips: clipRows.value.filter(({ clip }) => audioTrack(clip) === track)
  }));
  const hasClips = clipRows.value.length > 0;
  const showDropTarget =
    !disabled.value &&
    (props.dragging ||
      (!hasClips && props.mediaVisible && props.editor.media.length > 0));
  const empty =
    (props.quick && !hasClips) || showDropTarget
      ? rows.find((row) => !row.clips.length)
      : undefined;
  return rows.filter((row) => row.clips.length || row === empty);
});
const showFades = shallowRef(false);
const showClipOptions = shallowRef(false);
watch(
  () => props.selected,
  (id) => {
    if (
      id &&
      window.matchMedia('(max-width: 959px), (max-height: 539px)').matches
    )
      showClipOptions.value = true;
  }
);
const volume = shallowRef<number | null>(null);
const frameMode = shallowRef(false);
function displayValue(value: number, key: string) {
  return frameMode.value || key === 'volume'
    ? value
    : Number((value / EDITOR_FPS).toFixed(3));
}
function timeLabel(label: string, key: string) {
  return frameMode.value || key === 'volume'
    ? label
    : label.replace(/ ?\(?프레임\)?$/, '(초)');
}
const fields = computed(() => {
  const clip = active.value;
  const asset = clip && mediaById.value.get(clip.mediaId);
  if (!clip || !asset) return [];
  return [
    {
      key: 'startFrame',
      label: '시작 프레임',
      min: 0,
      max: trackFrames.value - clip.durationFrames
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
        trackFrames.value - clip.startFrame,
        asset.durationFrames - clip.sourceInFrame
      )
    },
    { key: 'volume', label: '클립 음량(%)', min: 0, max: 100 },
    {
      key: 'fadeInFrames',
      label: '페이드 인(프레임)',
      min: 0,
      max: clip.durationFrames - (clip.fadeOutFrames ?? 0)
    },
    {
      key: 'fadeOutFrames',
      label: '페이드 아웃(프레임)',
      min: 0,
      max: clip.durationFrames - (clip.fadeInFrames ?? 0)
    }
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
function drop(event: DragEvent, track: AudioTrack) {
  const data = event.dataTransfer;
  if (
    !data?.types.some(
      (type) => type === AUDIO_MEDIA_DRAG || type === AUDIO_CLIP_DRAG
    )
  )
    return;
  event.preventDefault();
  emit('dragging', false);
  if (disabled.value) return;
  const { left, width } = (
    event.currentTarget as HTMLElement
  ).getBoundingClientRect();
  if (width <= 0) return;
  const at = Math.max(
    0,
    Math.min(Math.round(((event.clientX - left) * trackFrames.value) / width))
  );
  const moved = props.editor.draft.clips.find(
    (item) => item.id === data.getData(AUDIO_CLIP_DRAG)
  );
  const mediaId = data.getData(AUDIO_MEDIA_DRAG);
  const start = moved ? at - Number(data.getData(gripOffset)) : at;
  const duration =
    moved?.durationFrames ?? mediaById.value.get(mediaId)?.durationFrames ?? 0;
  const boundaries = [
    ...props.snapTargets,
    ...props.editor.draft.clips.flatMap((clip) =>
      clip.id !== moved?.id && audioTrack(clip) === track
        ? [clip.startFrame, endFrame(clip)]
        : []
    )
  ];
  const candidates = boundaries
    .flatMap((boundary) => [boundary, boundary - duration])
    .filter(
      (candidate) => candidate >= 0 && candidate + duration <= trackFrames.value
    );
  const snapped =
    props.snap && !event.altKey
      ? snapPictureFrame(
          start,
          candidates,
          Math.ceil((7 * trackFrames.value) / width)
        )
      : start;
  if (moved) {
    if (props.editor.upsert({ ...moved, startFrame: snapped, track }))
      emit('select', moved.id);
    return;
  }
  const id = props.editor.place(mediaId, snapped, track);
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
  emit('dragging', true);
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
  key:
    | 'startFrame'
    | 'sourceInFrame'
    | 'durationFrames'
    | 'volume'
    | 'fadeInFrames'
    | 'fadeOutFrames'
) {
  const input = event.currentTarget as HTMLInputElement;
  const value =
    key === 'volume' || frameMode.value
      ? input.valueAsNumber
      : Math.round(input.valueAsNumber * EDITOR_FPS);
  if (value === (clip[key] ?? 0)) return;
  const next = { ...clip, [key]: value };
  if (
    !input.validity.valid ||
    !Number.isInteger(value) ||
    !props.editor.upsert(key === 'durationFrames' ? fitAudioFades(next) : next)
  ) {
    input.value = String(displayValue(clip[key] ?? 0, key));
  }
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
  props.editor.upsert(fitAudioFades({ ...clip, ...sliced }));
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
  <section :class="quick ? '' : 'mt-2'" aria-label="음악 트랙">
    <div
      v-if="!quick"
      data-sound-tools
      class="mb-1 flex flex-wrap items-center gap-1.5 text-xs"
    >
      <span
        class="mr-1 inline-flex items-center gap-1.5 font-medium text-(--edit-secondary)"
      >
        <Music2 :size="13" aria-hidden="true" /> 음악
      </span>
      <button
        v-if="active"
        type="button"
        :class="smallButton"
        :aria-expanded="showClipOptions"
        @click="showClipOptions = !showClipOptions"
      >
        클립 편집
      </button>
      <template v-if="!sharedToolbar">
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
      </template>
    </div>
    <div
      v-for="{ track, clips: laneClips } in rowsForTrack"
      :key="track"
      :data-audio-track="laneClips.length ? track : undefined"
      :data-audio-drop-track="laneClips.length ? undefined : track"
      :aria-label="track === 0 ? '오디오 클립 놓기' : '오디오 2 클립 놓기'"
      class="relative mb-1 h-9 rounded border border-dashed border-(--edit-separator) bg-black/10"
      :class="
        !laneClips.length && dragging
          ? 'border-system-blue/70 bg-system-blue/10'
          : undefined
      "
      @dragover="allowDrop"
      @drop="drop($event, track)"
    >
      <button
        v-if="quick && !laneClips.length && !dragging"
        type="button"
        :disabled="disabled"
        class="size-full cursor-pointer rounded-lg bg-teal-300/5 text-xs text-teal-200 hover:bg-teal-300/10"
        @click="emit('add')"
      >
        ＋ 여기에 음악 넣기
      </button>
      <span
        v-else-if="!laneClips.length"
        class="pointer-events-none absolute left-2 top-2.5 text-[10px] text-(--edit-secondary)"
        >{{
          dragging
            ? '놓으면 음악 트랙이 생겨요.'
            : '미디어에서 음악을 끌어다 놓으세요.'
        }}</span
      >
      <button
        v-for="{ clip, name, waveform } in laneClips"
        :key="clip.id"
        :data-audio-clip="clip.id"
        type="button"
        :aria-label="`${name} · ${frameLabel(clip.startFrame)}부터`"
        :title="name"
        :aria-pressed="selected === clip.id"
        :draggable="!quick && !disabled"
        @pointerdown="grab($event, clip)"
        :class="{
          'group touch-none select-none rounded-lg! px-3! text-xs!': quick
        }"
        @dragstart="startDrag($event, clip)"
        @dragend="emit('dragging', false)"
        @click="emit('select', clip.id)"
        @keydown.delete.exact.prevent="
          !disabled &&
          !editor.conflict &&
          selected === clip.id &&
          !$event.repeat &&
          !$event.isComposing &&
          remove(clip)
        "
        @keydown.left.prevent="nudge($event, clip, -1)"
        @keydown.right.prevent="nudge($event, clip, 1)"
        class="absolute inset-y-0.5 flex min-w-px cursor-grab items-center gap-1 overflow-hidden rounded border border-system-blue/50 bg-system-blue/20 px-1 text-left text-[10px] aria-pressed:border-system-blue aria-pressed:bg-system-blue/35 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-system-blue"
        :style="{
          left: (clip.startFrame / trackFrames) * 100 + '%',
          width: (clip.durationFrames / trackFrames) * 100 + '%'
        }"
      >
        <span v-if="quick" data-edge="start" class="timeline-grip left-0" />
        <span v-if="quick" data-edge="end" class="timeline-grip right-0" />
        <span
          v-if="waveform.length"
          aria-hidden="true"
          :style="waveformStyle(clip)"
          class="guide-waveform pointer-events-none absolute inset-x-0.5 inset-y-0 flex items-center justify-between gap-px opacity-30"
          :class="
            production
              ? clip.muted
                ? 'opacity-10!'
                : 'opacity-80! text-[#55d9c6]'
              : ''
          "
        >
          <span
            v-for="(peak, index) in waveform"
            :key="index"
            class="min-w-0 flex-1 bg-current"
            :style="{
              height: Math.max(8, Math.sqrt(peak) * (production ? 15 : 9)) + '%'
            }"
          />
        </span>
        <VolumeX
          v-if="clip.muted"
          :size="10"
          class="shrink-0"
          aria-hidden="true"
        />
        <span
          class="relative truncate"
          :class="
            production ? 'rounded-sm bg-[#103536]/90 px-1.5 text-[11px]' : ''
          "
          >{{ name
          }}<template v-if="production">
            · {{ clip.muted ? '음소거' : clip.volume + '%' }}</template
          ></span
        >
      </button>
    </div>
    <Teleport
      v-if="quick && active && !preview"
      :to="volumeTools ?? 'body'"
      :disabled="!volumeTools"
    >
      <div
        class="sticky left-0 flex w-fit max-w-full items-center gap-2 rounded-lg bg-teal-300/10 px-2 text-xs text-teal-100"
        aria-label="음악 조절"
      >
        <button
          type="button"
          class="grid size-7 shrink-0 cursor-pointer place-items-center hover:text-white"
          :aria-label="active.muted ? '음악 켜기' : '음악 음소거'"
          :disabled="disabled"
          @click="editor.upsert({ ...active, muted: !active.muted })"
        >
          <VolumeX v-if="active.muted" :size="15" /><Volume2
            v-else
            :size="15"
          />
        </button>
        <span class="hidden text-xs sm:inline">음악</span>
        <input
          aria-label="음악 음량"
          class="min-w-0 w-28 cursor-pointer accent-teal-300"
          type="range"
          min="0"
          max="100"
          :value="active.volume"
          :disabled="disabled"
          @input="volume = ($event.target as HTMLInputElement).valueAsNumber"
          @change="
            changeField($event, active, 'volume');
            volume = null;
          "
        />
        <span class="w-9 tabular-nums">{{ volume ?? active.volume }}%</span>
        <button
          type="button"
          class="grid size-7 shrink-0 cursor-pointer place-items-center text-rose-300"
          aria-label="음악 삭제"
          :disabled="disabled"
          @click="remove(active)"
        >
          <Trash2 :size="15" />
        </button>
        <button
          type="button"
          class="grid size-7 shrink-0 cursor-pointer place-items-center"
          aria-label="음악 조절 닫기"
          @click="emit('select', null)"
        >
          <X :size="15" />
        </button>
      </div>
    </Teleport>
    <div
      v-if="!quick && showClipOptions && active && fields.length"
      class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-(--edit-secondary)"
      aria-label="선택한 음악 클립 편집"
    >
      <button
        type="button"
        :class="smallButton"
        :aria-pressed="frameMode"
        @click="frameMode = !frameMode"
      >
        {{ frameMode ? '초로 보기' : '프레임으로 보기' }}
      </button>
      <label
        v-for="{ key, label, min, max } in fields.filter(
          ({ key }) => showFades || !key.startsWith('fade')
        )"
        :key="active.id + key"
        class="flex items-center gap-1"
      >
        {{ timeLabel(label, key) }}
        <input
          :key="active[key] ?? 0"
          :aria-label="timeLabel(label, key)"
          type="number"
          :min="displayValue(min, key)"
          :max="displayValue(max, key)"
          :step="frameMode || key === 'volume' ? '1' : 'any'"
          :value="displayValue(active[key] ?? 0, key)"
          :disabled="disabled"
          class="w-14 rounded border border-(--edit-separator) bg-black/15 px-1 py-0.5 tabular-nums focus-visible:outline-system-blue"
          @keydown.enter.prevent="
            ($event.currentTarget as HTMLInputElement).blur()
          "
          @blur="changeField($event, active, key)"
        />
      </label>
      <label class="flex items-center gap-1">
        트랙
        <select
          aria-label="음악 클립 트랙"
          :value="audioTrack(active)"
          :disabled="disabled"
          class="min-h-7 rounded border border-(--edit-separator) bg-(--edit-panel) px-1.5"
          @change="
            (event) => {
              const track = Number(
                (event.currentTarget as HTMLSelectElement).value
              ) as AudioTrack;
              if (!editor.upsert({ ...active!, track }))
                (event.currentTarget as HTMLSelectElement).value = String(
                  audioTrack(active!)
                );
            }
          "
        >
          <option :value="0">오디오 1</option>
          <option :value="1">오디오 2</option>
        </select>
      </label>
      <button
        type="button"
        :class="smallButton"
        :aria-expanded="showFades"
        @click="showFades = !showFades"
      >
        페이드
      </button>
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
      v-if="!sharedToolbar && editor.dirty && !editor.error"
      class="mt-1 text-[11px] text-(--edit-secondary)"
    >
      저장하지 않은 음악 편집
    </p>
  </section>
</template>
