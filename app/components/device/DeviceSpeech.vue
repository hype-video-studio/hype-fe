<script setup lang="ts">
import { computed, ref, onBeforeUnmount } from 'vue';
import { AudioLines, Trash2, Play } from '@lucide/vue';
import { useDeviceTask } from '~/composables/device/useDeviceAI';
import { useEditorClock } from '~/composables/editor/useEditorClock';
import {
  SPEECH_RATE,
  decodeSpeech,
  waveFile,
  type SoundSource
} from '~/utils/device/audio';
import {
  timedCaptions,
  voiceWindow,
  placeCorrections
} from '~/utils/device/transcript';
import type { Language } from '~/utils/device/contract';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import {
  normalizeCaptionTrack,
  type CaptionCue
} from '#shared/studio-timeline';
import DeviceRun from './DeviceRun.vue';
import DeviceDialog from './DeviceDialog.vue';

const { frames: trackFrames, seconds: trackSeconds } = useEditorClock();
const props = defineProps<{
  sources: SoundSource[];
  places: string[];
  cues: CaptionCue[];
  disabled: boolean;
}>();
const emit = defineEmits<{ accept: [cues: CaptionCue[]]; pause: [] }>();
const job = useDeviceTask('transcribe');
const { ai, active, result, message } = job;
const { enabled } = ai;
const dialog = ref<InstanceType<typeof DeviceDialog>>();
const source = ref('');
const language = ref<Language>('korean');
const file = ref<File>();
const fileInput = ref<HTMLInputElement>();
const player = ref<HTMLAudioElement>();
const listen = ref('');
const before = ref('');
const rows = ref<
  { id: number; start: number | string; end: number | string; text: string }[]
>([]);
const chosen = computed(() =>
  source.value
    ? props.sources.find((item) => item.url === source.value)
    : file.value
);
const stamp = computed(() =>
  JSON.stringify([props.cues, props.sources, trackFrames.value])
);
const seconds = (frame: number) => Number((frame / fps).toFixed(3));
const frame = (s: number | string) =>
  s === '' ? NaN : Math.round(Number(s) * fps);
const validation = computed(() => {
  if (!rows.value.length) return { error: '', cues: [] };
  if (stamp.value !== before.value)
    return {
      error: '작업 내용이 바뀌었어요. 창을 닫고 다시 시작해 주세요.',
      cues: []
    };
  try {
    const cues = normalizeCaptionTrack(
      rows.value.map((row) => ({
        startFrame: frame(row.start),
        endFrame: frame(row.end),
        text: row.text
      })),
      trackFrames.value
    );
    return { error: '', cues };
  } catch (e) {
    return { error: (e as Error).message, cues: [] };
  }
});
function discard() {
  player.value?.pause();
  if (listen.value) URL.revokeObjectURL(listen.value);
  listen.value = '';
  rows.value = [];
  result.value = undefined;
  message.value = '';
}
function close() {
  job.clear();
  discard();
  file.value = undefined;
  if (fileInput.value) fileInput.value.value = '';
  before.value = '';
}
function open() {
  emit('pause');
  close();
  source.value = props.sources[0]?.url ?? '';
  dialog.value?.open();
  void ai.check();
}
onBeforeUnmount(close);
function pick() {
  file.value = fileInput.value?.files?.[0];
  discard();
}
async function recognize() {
  const selected = chosen.value;
  if (!selected || props.disabled || active.value) return;
  discard();
  before.value = stamp.value;
  let offset = 0,
    duration = 0;
  const data = await job.run(async (signal) => {
    const samples = await decodeSpeech(selected, signal, trackFrames.value);
    if (signal.aborted) throw signal.reason;
    const speech = voiceWindow(samples);
    offset = speech.offset;
    duration = speech.audio.length / SPEECH_RATE;
    listen.value = URL.createObjectURL(waveFile(samples, SPEECH_RATE));
    return { kind: 'speech', audio: speech.audio, language: language.value };
  });
  if (data?.kind !== 'speech') return;
  try {
    rows.value = timedCaptions(data, offset, duration, trackFrames.value).map(
      (cue, id) => ({
        id,
        text: cue.text,
        start: seconds(cue.startFrame),
        end: seconds(cue.endFrame)
      })
    );
  } catch (cause) {
    message.value = (cause as Error).message;
  }
}
async function audition(time: number | string) {
  const audio = player.value;
  if (!audio || !Number.isFinite(Number(time))) return;
  audio.currentTime = Math.max(0, Math.min(trackSeconds.value, Number(time)));
  try {
    await audio.play();
  } catch {
    message.value = '아래 재생 막대에서 직접 재생해 주세요.';
  }
}
function apply() {
  if (props.disabled || !validation.value.cues.length || active.value) return;
  emit('accept', validation.value.cues);
  dialog.value?.close();
}
const box =
  'min-h-10 min-w-0 max-w-full rounded-lg border border-white/20 bg-black/20 px-2 py-1.5 text-sm text-zinc-100';
</script>

<template>
  <button
    v-if="enabled"
    type="button"
    class="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs text-system-blue-contrast hover:bg-white/10 disabled:opacity-40"
    :disabled="disabled"
    :title="
      disabled ? '편집 중인 자막을 먼저 완료해 주세요.' : '음성에서 자막 만들기'
    "
    @click="open"
  >
    <AudioLines :size="14" aria-hidden="true" />음성 자막
  </button>
  <DeviceDialog
    v-if="enabled"
    ref="dialog"
    title="음성에서 자막 만들기"
    @closed="close"
  >
    <template v-if="!rows.length">
      <p class="leading-relaxed text-zinc-300">
        편집한 영상 길이에 맞춰 말소리로 자막을 만들어요. 선택한 파일은 이
        기기에서만 읽고 영상에 추가하지 않아요.
      </p>
      <label v-if="sources.length" class="grid min-w-0 gap-1.5 text-zinc-300"
        >소리 선택
        <select
          v-model="source"
          :disabled="active"
          :class="box"
          @change="discard"
        >
          <option v-for="item in sources" :key="item.url" :value="item.url">
            {{ item.label }}
          </option>
          <option value="">내 파일에서 선택</option>
        </select>
      </label>
      <label v-show="!source" class="grid min-w-0 gap-2 text-zinc-300">
        음성 또는 영상 파일
        <input
          ref="fileInput"
          type="file"
          :disabled="active"
          class="min-w-0 max-w-full cursor-pointer rounded-lg text-[13px] file:mr-2 file:min-h-10 file:cursor-pointer file:rounded-lg file:bg-white/10 file:px-3 file:text-zinc-100"
          accept=".wav,.mp3,.m4a,.mp4,.webm,.ogg,.aac"
          @change="pick"
        />
        <span class="text-xs leading-5"
          >MP3, WAV, M4A, MP4 등 · 96MB, 5분 이하 · 최대
          {{ seconds(trackFrames) }}초 사용</span
        >
      </label>
      <label class="flex items-center justify-between gap-2 text-zinc-300"
        >음성 언어
        <select v-model="language" :class="box" :disabled="active">
          <option value="korean">한국어</option>
          <option value="english">영어</option>
          <option value="auto">자동 감지</option>
        </select>
      </label>
    </template>
    <DeviceRun :job="job">
      <div v-if="!rows.length" class="mt-2 flex justify-end">
        <button
          type="button"
          class="hype-primary"
          :disabled="!chosen || disabled"
          @click="recognize"
        >
          자막 만들기
        </button>
      </div>
    </DeviceRun>
    <template v-if="rows.length">
      <p class="leading-relaxed text-zinc-300">
        재생하며 지명과 시간을 확인해 주세요. 자막을 적용한 뒤에도 편집기에서
        실행 취소할 수 있어요.
      </p>
      <audio
        ref="player"
        aria-label="인식한 소리 미리 듣기"
        controls
        :src="listen"
        class="h-10 w-full min-w-0"
      />
      <ol aria-label="인식한 자막" class="grid gap-2">
        <li
          v-for="(row, i) in rows"
          :key="row.id"
          class="grid min-w-0 gap-2 rounded-xl bg-black/20 p-3"
        >
          <div class="flex flex-wrap items-end gap-2">
            <button
              type="button"
              class="grid size-10 cursor-pointer place-items-center rounded-lg text-system-blue-contrast hover:bg-white/10"
              :aria-label="i + 1 + '번부터 듣기'"
              @click="audition(row.start)"
            >
              <Play :size="15" aria-hidden="true" />
            </button>
            <label class="grid min-w-0 flex-1 gap-1 text-xs text-zinc-300"
              >시작(초)
              <input
                v-model="row.start"
                type="number"
                step="any"
                min="0"
                :max="trackSeconds"
                :class="box"
                :aria-label="i + 1 + '번 시작(초)'"
              />
            </label>
            <label class="grid min-w-0 flex-1 gap-1 text-xs text-zinc-300"
              >끝(초)
              <input
                v-model="row.end"
                type="number"
                step="any"
                min="0"
                :max="trackSeconds"
                :class="box"
                :aria-label="i + 1 + '번 끝(초)'"
              />
            </label>
            <button
              type="button"
              class="grid size-10 cursor-pointer place-items-center rounded-lg text-zinc-300 hover:bg-white/10 disabled:opacity-30"
              :disabled="rows.length < 2"
              :aria-label="i + 1 + '번 제외'"
              @click="rows.splice(i, 1)"
            >
              <Trash2 :size="15" aria-hidden="true" />
            </button>
          </div>
          <textarea
            v-model="row.text"
            rows="2"
            :aria-label="i + 1 + '번 인식 문구'"
            :class="box"
            class="resize-y leading-6"
            maxlength="300"
          />
          <button
            v-for="fix in placeCorrections(row.text, places)"
            :key="fix.heard"
            type="button"
            class="min-h-8 w-fit cursor-pointer rounded-lg bg-system-blue/10 px-2 text-xs font-medium text-system-blue-contrast"
            @click="row.text = row.text.replaceAll(fix.heard, fix.place)"
          >
            장소명 교정 · {{ fix.heard }} → {{ fix.place }}
          </button>
        </li>
      </ol>
      <div class="sticky -bottom-1 grid gap-2 bg-[#202027] pt-2 pb-1">
        <p v-if="validation.error" role="alert" class="text-sm text-amber-200">
          {{ validation.error }}
        </p>
        <p v-else class="text-xs text-zinc-300">
          현재 자막 {{ cues.length }}개를 새 자막 {{ rows.length }}개로
          교체해요.
        </p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="hype-secondary" @click="discard">
            다시 선택
          </button>
          <button
            type="button"
            class="hype-primary"
            :disabled="disabled || !validation.cues.length"
            @click="apply"
          >
            자막 적용
          </button>
        </div>
      </div>
    </template>
  </DeviceDialog>
</template>
