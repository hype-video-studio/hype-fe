<script setup lang="ts">
import DeviceSpeech from '~/components/device/DeviceSpeech.vue';
import type { SoundSource } from '~/utils/device/audio';
import DeviceWriter from '~/components/device/DeviceWriter.vue';
import { computed, ref, nextTick, watchPostEffect } from 'vue';
import { insertionAt, sameCue, type CaptionForm } from '~/utils/captionForm';
import { EDITOR_FPS } from '#shared/studio-audio';
import {
  CAPTION_MEDIA_DRAG,
  parseCaptionFile,
  type CaptionDrag,
  type CaptionCue
} from '#shared/studio-timeline';

const props = defineProps<{
  cues: CaptionCue[];
  custom: boolean;
  enabled: boolean;
  sources: SoundSource[];
  places: string[];
  frame: number;
  busy: boolean;
  scope: string;
  placementError: string;
  apply: () => boolean;
}>();
const emit = defineEmits<{
  toggle: [];
  change: [cues: CaptionCue[] | null];
  seek: [frame: number];
  pause: [];
}>();
const input = ref<HTMLInputElement | null>(null);
const draft = defineModel<CaptionForm | null>('draft', { required: true });
const stale = computed(
  () =>
    !!draft.value?.source &&
    !props.cues.some((c) => sameCue(c, draft.value?.source ?? null))
);
const error = ref('');
const showReset = ref(false);
const showImport = ref(false);
const button =
  'min-h-8 cursor-pointer rounded border border-(--edit-separator) px-2 text-xs hover:bg-white/10 focus-visible:outline-(--edit-accent) disabled:opacity-40';
const seconds = (frame: number) => Number((frame / EDITOR_FPS).toFixed(3));
const insertion = computed(() => insertionAt(props.cues, props.frame));
const alert = ref<HTMLParagraphElement>();
watchPostEffect(() => {
  if (props.placementError && draft.value) alert.value?.focus();
});
function edit(cue: CaptionCue) {
  if (draft.value?.source && sameCue(cue, draft.value.source)) {
    inputText.value?.focus();
    return;
  }
  if (!props.apply()) return;
  showImport.value = showReset.value = false;
  draft.value = {
    source: cue,
    start: seconds(cue.startFrame),
    end: seconds(cue.endFrame),
    text: cue.text
  };
  error.value = '';
  emit('seek', cue.startFrame);
  if (window.matchMedia('(max-width: 959px), (max-height: 539px)').matches)
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(
          '[data-mobile-tool=caption] [data-timeline-edit]'
        )
        ?.scrollIntoView({ block: 'nearest' })
    );
}
function startDrag(event: DragEvent, cue: CaptionCue) {
  if (props.busy || !event.dataTransfer) return;
  const payload: CaptionDrag = {
    startFrame: cue.startFrame,
    scope: props.scope
  };
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(CAPTION_MEDIA_DRAG, JSON.stringify(payload));
}
async function add() {
  if (!props.apply()) return;
  await nextTick();
  const change = insertion.value;
  if (!change) return;
  showImport.value = showReset.value = false;
  error.value = '';
  if (change.kind === 'split') {
    const { current, boundary } = change;
    const next = { ...current, startFrame: boundary };
    emit(
      'change',
      props.cues.flatMap((c) =>
        c === current ? [{ ...c, endFrame: boundary }, next] : [c]
      )
    );
    edit(next);
  } else {
    draft.value = {
      source: null,
      start: seconds(change.start),
      end: seconds(change.end),
      text: ''
    };
    emit('seek', change.start);
  }
  await nextTick();
  inputText.value?.select();
}
const inputText = ref<HTMLTextAreaElement>();
async function importFile(event: Event) {
  const control = event.currentTarget as HTMLInputElement;
  const file = control.files?.[0];
  control.value = '';
  if (!file || props.busy) return;
  error.value = '';
  try {
    if (!/\.(vtt|srt)$/i.test(file.name) || file.size > 128_000) {
      throw Error('128KB 이하의 SRT 또는 VTT 파일을 선택해 주세요.');
    }
    emit('change', parseCaptionFile(await file.text()));
    showImport.value = false;
  } catch (cause) {
    error.value = (cause as Error).message;
  }
}
</script>

<template>
  <section
    class="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3 text-xs"
    aria-label="자막 편집"
  >
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-semibold">자막 설정</h3>
      <button
        type="button"
        role="switch"
        aria-label="영상에 자막 사용"
        :aria-checked="enabled"
        :disabled="busy"
        class="group inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-sm text-[13px] text-zinc-200 disabled:opacity-50"
        @click="emit('toggle')"
      >
        {{ enabled ? '켜짐' : '꺼짐' }}
        <span
          aria-hidden="true"
          class="flex w-8 rounded-full bg-zinc-500 p-0.5 group-aria-checked:justify-end group-aria-checked:bg-(--edit-accent)"
        >
          <span class="size-3.5 rounded-full bg-white" />
        </span>
      </button>
    </div>
    <p class="text-[13px] leading-relaxed break-keep text-(--edit-secondary)">
      <template v-if="!enabled"
        >미리보기와 저장할 영상에서 자막을 숨겼어요. 문구는 그대로
        남아요.</template
      >
      <template v-else
        >목록에서 자막을 누르면 문구와 시간을 바꿀 수 있어요. 영상 다운로드에서
        자막을 입히거나 따로 저장하세요.</template
      >
    </p>
    <div class="flex flex-wrap gap-1">
      <button
        type="button"
        :class="button"
        :disabled="busy || !insertion"
        @click="add"
      >
        {{
          insertion?.kind === 'split'
            ? seconds(insertion.boundary) + '초에서 나누기'
            : '자막 추가'
        }}
      </button>
      <button
        type="button"
        :class="button"
        title="SRT·VTT 불러오기"
        :disabled="busy || !!draft"
        @click="showImport = !showImport"
      >
        <span class="hidden sm:inline">SRT·VTT 불러오기</span>
        <span class="sm:hidden">자막 가져오기</span>
      </button>
      <DeviceSpeech
        :cues="cues"
        :sources="sources"
        :places="places"
        :disabled="busy || !!draft"
        @pause="emit('pause')"
        @accept="
          (next) => {
            showImport = false;
            showReset = false;
            error = '';
            emit('change', next);
            emit('seek', next[0].startFrame);
          }
        "
      />
      <button
        v-if="custom"
        type="button"
        :class="button"
        :disabled="busy || !!draft"
        @click="showReset = !showReset"
      >
        자동 자막 복원
      </button>
    </div>
    <div
      v-if="showImport"
      class="space-y-1 rounded border border-(--edit-separator) p-2"
    >
      <p>불러온 파일이 현재 자막을 교체합니다.</p>
      <button
        type="button"
        :class="button"
        :disabled="busy"
        @click="input?.click()"
      >
        파일 선택
      </button>
    </div>
    <input
      ref="input"
      aria-label="자막 파일"
      type="file"
      accept=".srt,.vtt,text/vtt"
      class="sr-only"
      tabindex="-1"
      @change="importFile"
    />
    <div
      v-if="showReset"
      class="space-y-1 rounded border border-(--edit-separator) p-2"
    >
      <p>편집한 자막을 지우고 컷 순서에 맞춰 자동 자막을 배치합니다.</p>
      <button
        type="button"
        :class="button"
        :disabled="busy"
        @click="
          emit('change', null);
          showReset = false;
        "
      >
        복원
      </button>
      <button type="button" class="ml-2 underline" @click="showReset = false">
        닫기
      </button>
    </div>
    <form
      data-timeline-edit
      v-if="draft"
      class="space-y-2 rounded border border-(--edit-separator) p-2"
      @submit.prevent="apply()"
    >
      <div class="flex flex-wrap gap-2">
        <label class="grid gap-0.5"
          >시작(초)
          <input
            v-model.number="draft.start"
            type="number"
            min="0"
            max="30"
            step="any"
            required
            class="w-20 rounded border border-(--edit-separator) bg-black/20 p-1"
        /></label>
        <label class="grid gap-0.5"
          >끝(초)
          <input
            v-model.number="draft.end"
            type="number"
            min="0"
            max="30"
            step="any"
            required
            class="w-20 rounded border border-(--edit-separator) bg-black/20 p-1"
        /></label>
      </div>
      <label class="block"
        >문구<textarea
          ref="inputText"
          v-model="draft.text"
          required
          maxlength="300"
          rows="3"
          class="mt-1 w-full rounded border border-(--edit-separator) bg-black/20 p-1"
        />
      </label>
      <DeviceWriter
        kind="caption"
        :source="draft.text"
        :disabled="busy || stale"
        @accept="draft && (draft.text = $event)"
      />
      <div data-caption-actions class="flex gap-1">
        <button
          v-if="stale"
          type="button"
          :class="button"
          @click="draft.source = null"
        >
          새 자막으로 전환
        </button>
        <button type="submit" :class="button" :disabled="busy">적용</button>
        <button
          type="button"
          :class="button"
          @click="
            draft = null;
            error = '';
          "
        >
          취소
        </button>
        <button
          v-if="draft.source && !stale"
          type="button"
          :class="button"
          :disabled="busy"
          @click="
            emit(
              'change',
              cues.filter((cue) => !sameCue(cue, draft?.source ?? null))
            );
            draft = null;
          "
        >
          자막 삭제
        </button>
      </div>
    </form>
    <p
      ref="alert"
      v-if="error || placementError"
      tabindex="-1"
      role="alert"
      class="text-red-300"
    >
      {{ error || placementError }}
    </p>
    <ol
      v-if="cues.length"
      class="divide-y divide-(--edit-separator)"
      aria-label="자막 목록"
    >
      <li v-for="cue in cues" :key="cue.startFrame">
        <button
          type="button"
          :disabled="busy"
          :draggable="!busy && !draft"
          class="block w-full cursor-grab py-2 text-left hover:bg-white/5 focus-visible:outline-(--edit-accent)"
          @click="edit(cue)"
          @dragstart="startDrag($event, cue)"
        >
          <span class="block tabular-nums text-(--edit-secondary)"
            >{{ seconds(cue.startFrame) }}–{{ seconds(cue.endFrame) }}초</span
          >
          <span class="block whitespace-pre-line">{{ cue.text }}</span>
        </button>
      </li>
    </ol>
  </section>
</template>
