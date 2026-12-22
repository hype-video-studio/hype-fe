<script setup lang="ts">
import { computed, nextTick, ref, shallowRef } from 'vue';
import { Music2, Plus, Trash2, Upload, X } from '@lucide/vue';
import { EDITOR_FPS as fps, audioMediaUrl } from '#shared/studio-audio';
import { visualThumbnail } from '#shared/studio-visual';
import { type CaptionCue } from '#shared/studio-timeline';
import {
  insertionAt,
  readCaptionFile,
  replaceCue,
  sameCue
} from '~/utils/editor/captionForm';
import { useEditorClock } from '~/composables/editor/useEditorClock';
import type { StudioTimeline } from '~/composables/editor/useStudioTimeline';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
import type { StudioVisuals } from '~/composables/editor/useStudioVisuals';

const props = defineProps<{
  timeline: StudioTimeline;
  playback: StudioPlayback;
  visuals: StudioVisuals;
  url: string;
}>();
const { frames } = useEditorClock();
const {
  audioEditor: audio,
  visualMedia: media,
  visualEndpoint,
  timelineBusy,
  pictureTimeline,
  historyTrack,
  selectedAudio
} = props.timeline;
const {
  captionError,
  captionForm,
  captionCues,
  captionVisible,
  captionsEnabled,
  applyCaption,
  updateCaptions
} = props.timeline.captions;
const { stopPlayback, audioFrame, seek } = props.playback;
const dialog = ref<HTMLDialogElement>();
const text = ref<HTMLTextAreaElement>();
const mode = shallowRef<'video' | 'music' | 'caption'>();
const listen = ref('');
const error = ref('');
const imported = shallowRef<CaptionCue[]>();
const split = computed(() => captionForm.value?.split);
const seconds = (frame: number) => Number((frame / fps).toFixed(3));
const at = computed(() => Math.min(frames.value - 1, audioFrame.value));
const editing = computed(() => !!captionForm.value?.source && !split.value);
const title = computed(() =>
  mode.value === 'video'
    ? '사진·영상 추가'
    : mode.value === 'music'
      ? '음악 추가'
      : editing.value
        ? '자막 편집'
        : '자막 추가'
);
const action =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-40';
const primary =
  action + ' bg-system-blue text-white font-semibold hover:bg-blue-500';
const field =
  'w-full rounded-lg border border-white/15 bg-black/20 p-2 text-sm text-white focus:outline-system-blue';

async function open(kind: NonNullable<typeof mode.value>, cue?: CaptionCue) {
  const resume = kind === 'caption' && !!captionForm.value;
  if (dialog.value?.open || timelineBusy.value || (!resume && !applyCaption()))
    return;
  stopPlayback();
  error.value = resume ? captionError.value : '';
  if (resume) captionVisible.value = true;
  if (kind === 'caption' && !resume) {
    const insert = insertionAt(captionCues.value, at.value, frames.value);
    if (!cue && !insert) {
      error.value = '빈 구간을 선택하거나 기존 자막을 눌러 수정해 주세요.';
    } else {
      const source = cue ?? (insert?.kind === 'split' ? insert.current : null);
      const start =
        cue?.startFrame ??
        (insert?.kind === 'split'
          ? insert.boundary
          : (insert?.start ?? at.value));
      const end =
        source?.endFrame ??
        (insert?.kind === 'add' ? insert.end : frames.value);
      captionForm.value = {
        source,
        split: !cue && !!source,
        start: seconds(start),
        end: seconds(end),
        text: cue?.text ?? ''
      };
      seek(start / fps);
      captionVisible.value = true;
    }
  }
  mode.value = kind;
  await nextTick();
  dialog.value?.showModal();
  text.value?.select();
}
function close() {
  if (mode.value === 'caption') captionForm.value = null;
  imported.value = undefined;
  listen.value = '';
  mode.value = undefined;
  dialog.value?.close();
}
async function importCaptions(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || timelineBusy.value) return;
  error.value = '';
  const form = captionForm.value;
  try {
    const cues = await readCaptionFile(file, frames.value);
    if (dialog.value?.open && captionForm.value === form) imported.value = cues;
  } catch (e) {
    error.value = (e as Error).message;
  }
}
function applyImport() {
  if (!imported.value || pictureTimeline.conflict || timelineBusy.value) return;
  historyTrack.value = 'picture';
  pictureTimeline.edit({ captions: imported.value, captionsEnabled: true });
  seek((imported.value[0]?.startFrame ?? 0) / fps);
  close();
}
function saveCaption(remove = false) {
  const form = captionForm.value;
  if (!form || pictureTimeline.conflict || timelineBusy.value) return;
  try {
    const cues = remove
      ? captionCues.value.filter((c) => !sameCue(c, form.source))
      : replaceCue(captionCues.value, form, frames.value);
    historyTrack.value = 'picture';
    if (!captionsEnabled.value && !remove)
      pictureTimeline.edit({ captions: cues, captionsEnabled: true });
    else updateCaptions(cues);
    if (!remove) seek(Number(form.start));
    close();
  } catch (e) {
    error.value = (e as Error).message;
  }
}
function place(id: string) {
  if (timelineBusy.value) return;
  if (mode.value === 'music') {
    const clip = audio.place(id, at.value);
    if (!clip) {
      error.value = audio.error;
      return;
    }
    historyTrack.value = 'audio';
    selectedAudio.value = clip;
  } else {
    props.visuals.placeVisualAsset(id, 'REPLACEMENT', at.value, false);
    if (props.visuals.visualError.value) {
      error.value = props.visuals.visualError.value;
      return;
    }
  }
  close();
}
async function upload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || timelineBusy.value) return;
  error.value = '';
  const kind = mode.value;
  const asset =
    kind === 'music'
      ? (await audio.upload([file]))?.[0]
      : await media.upload([file]);
  if (!dialog.value?.open || mode.value !== kind) return;
  if (asset) place(asset.id);
  else error.value = kind === 'music' ? audio.error : media.error;
}
defineExpose({ open });
</script>
<template>
  <dialog
    ref="dialog"
    data-timeline-edit
    :aria-label="title"
    closedby="any"
    class="fixed inset-0 m-auto w-[min(390px,92vw)] max-h-[80dvh] overflow-auto rounded-2xl border border-white/10 bg-[#262629] p-5 text-zinc-100 shadow-2xl backdrop:bg-black/40"
    @cancel.prevent="close"
  >
    <template v-if="mode">
      <header class="mb-4 flex items-center justify-between">
        <h3 class="text-base font-semibold">{{ title }}</h3>
        <button type="button" :class="action" aria-label="닫기" @click="close">
          <X :size="17" />
        </button>
      </header>
      <div v-if="imported" class="grid gap-3 text-sm">
        <p>
          {{
            captionCues.length
              ? '기존 자막을 파일의 자막 ' +
                imported.length +
                '개로 교체할까요?'
              : '파일에서 자막 ' + imported.length + '개를 가져올까요?'
          }}
        </p>
        <div class="flex justify-end gap-2">
          <button :class="action" @click="imported = undefined">취소</button>
          <button
            :class="primary"
            :disabled="timelineBusy"
            @click="applyImport"
          >
            가져오기
          </button>
        </div>
      </div>
      <form
        v-else-if="mode === 'caption' && captionForm"
        class="grid gap-3"
        @submit.prevent="saveCaption()"
      >
        <textarea
          ref="text"
          v-model="captionForm.text"
          :class="field"
          rows="2"
          maxlength="300"
          aria-label="자막 문구"
          placeholder="영상에 표시할 문구를 입력하세요"
          @keydown.enter.exact.prevent="!$event.isComposing && saveCaption()"
        />
        <div class="flex gap-3 text-xs text-zinc-300">
          <label class="grid flex-1 gap-1"
            >시작 (초)<input
              v-model.number="captionForm.start"
              :class="field"
              type="number"
              min="0"
              :max="seconds(frames)"
              step="any"
              required
          /></label>
          <label class="grid flex-1 gap-1"
            >끝 (초)<input
              v-model.number="captionForm.end"
              :class="field"
              type="number"
              min="0"
              :max="seconds(frames)"
              step="any"
              required
          /></label>
        </div>
        <p v-if="split" class="text-xs text-zinc-300">
          기존 자막을 나누고 뒤쪽 문구를 바꿔요.
        </p>
        <div class="mt-1 flex gap-1">
          <button
            v-if="editing"
            type="button"
            class="mr-auto text-rose-300"
            :class="action"
            @click="saveCaption(true)"
          >
            <Trash2 :size="14" />삭제
          </button>
          <button type="button" class="ml-auto" :class="action" @click="close">
            취소
          </button>
          <button
            :class="primary"
            :disabled="!captionForm.text.trim() || timelineBusy"
          >
            {{ editing ? '적용' : '추가' }}
          </button>
        </div>
      </form>
      <label
        v-if="mode === 'caption' && !editing && !imported"
        class="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg py-2 text-xs text-zinc-300 hover:bg-white/5 has-focus-visible:outline-2"
      >
        <Upload :size="14" />자막 파일 가져오기 · SRT, VTT
        <input
          class="sr-only"
          type="file"
          accept=".srt,.vtt"
          :disabled="timelineBusy"
          @change="importCaptions"
        />
      </label>
      <template v-if="mode !== 'caption'">
        <p class="mb-3 text-sm text-zinc-300">
          {{
            mode === 'music'
              ? seconds(at) + '초부터 음악을 재생해요.'
              : '현재 컷 위에 사진이나 영상을 배치해요.'
          }}
        </p>
        <label
          :class="action"
          class="w-full border border-dashed border-white/25 bg-white/5 py-4 has-focus-visible:outline-2"
          ><Upload :size="16" />{{
            timelineBusy
              ? '올리는 중…'
              : mode === 'music'
                ? '음악 파일 추가 · MP3, WAV'
                : '파일 추가 · JPG, PNG, MP4'
          }}
          <input
            class="sr-only"
            type="file"
            :accept="mode === 'music' ? '.mp3,.wav' : '.mp4,.jpg,.jpeg,.png'"
            :disabled="timelineBusy"
            @change="upload"
          />
        </label>
        <ul class="mt-2 divide-y divide-white/10">
          <li
            v-for="asset in mode === 'music' ? audio.media : media.assets"
            :key="asset.id"
            class="py-2"
          >
            <div class="flex items-center gap-2 text-sm">
              <button
                v-if="mode === 'music'"
                :class="action"
                :aria-label="asset.name + ' 미리 듣기'"
                @click="listen = listen === asset.id ? '' : asset.id"
              >
                <Music2 :size="16" />
              </button>
              <img
                v-else-if="visualEndpoint"
                class="size-10 rounded object-cover"
                :src="visualThumbnail(visualEndpoint, asset.id)"
                alt=""
              />
              <span class="min-w-0 flex-1 truncate">{{ asset.name }}</span>
              <button
                :class="action"
                class="text-system-blue-contrast"
                :disabled="timelineBusy"
                @click="place(asset.id)"
              >
                <Plus :size="14" />추가
              </button>
            </div>
            <audio
              v-if="listen === asset.id"
              controls
              autoplay
              crossorigin="use-credentials"
              class="mt-2 h-8 w-full"
              :src="audioMediaUrl(url, asset.id)"
            />
          </li>
        </ul>
      </template>
      <p v-if="error" role="alert" class="mt-3 text-sm text-rose-300">
        {{ error }}
      </p>
    </template>
  </dialog>
</template>
