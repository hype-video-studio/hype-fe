<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { Music2, Download } from '@lucide/vue';
import { useDeviceTask } from '~/composables/useDeviceAI';
import type { AudioEditor } from '~/composables/useAudioEditor';
import { scores, type ScoreConfig } from '~/utils/device/presets';
import { matchedThemes } from '~/utils/device/writing';
import { audioTrack, AUDIO_TRACKS } from '#shared/studio-audio';
import DeviceDialog from './DeviceDialog.vue';
import DeviceRun from './DeviceRun.vue';

const props = defineProps<{
  topic: string;
  editor: AudioEditor;
  originalLabel: string | null;
  disabled: boolean;
}>();
const emit = defineEmits<{ pause: []; placed: [id: string] }>();
const modal = ref<InstanceType<typeof DeviceDialog>>();
const job = useDeviceTask('music');
const { ai, active, model, message } = job;
const { enabled } = ai;
const style = ref(-1);
const prompt = ref('');
const percussion = ref(true);
const keep = ref(true);
const rendering = ref(false);
const saving = ref(false);
const error = ref('');
const player = ref<HTMLAudioElement>();
const preview = shallowRef<{
  url: string;
  file: File;
  style: number;
  drums: boolean;
}>();
let worker: Worker | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const room = computed(
  () =>
    props.editor.draft.clips.length < 12 &&
    AUDIO_TRACKS.some(
      (track) =>
        !props.editor.draft.clips.some((clip) => audioTrack(clip) === track)
    )
);
const applying = computed(
  () =>
    saving.value ||
    props.disabled ||
    !props.editor.ready ||
    props.editor.conflict
);
function stop() {
  worker?.terminate();
  worker = undefined;
  clearTimeout(timer);
  rendering.value = false;
}
function clearPreview() {
  stop();
  player.value?.pause();
  if (preview.value) URL.revokeObjectURL(preview.value.url);
  preview.value = undefined;
  error.value = '';
}
function close() {
  clearPreview();
  job.clear();
}
onBeforeUnmount(close);
function open() {
  emit('pause');
  close();
  prompt.value = props.topic.trim().slice(0, 240);
  style.value = -1;
  percussion.value = true;
  keep.value =
    props.originalLabel !== '원본 배경음악' && props.editor.draft.keepOriginal;
  modal.value?.open();
  void ai.check();
}
function render(index: number) {
  clearPreview();
  const config: ScoreConfig = {
    index,
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
    percussion: percussion.value
  };
  const fail = () => {
    stop();
    error.value =
      '이 브라우저에서 연주를 만들지 못했어요. 음악 파일을 직접 올릴 수 있어요.';
  };
  try {
    const task = new Worker(
      new URL('../../workers/score.worker.ts', import.meta.url),
      { type: 'module', name: 'hype-score' }
    );
    worker = task;
    rendering.value = true;
    timer = setTimeout(fail, 18000);
    task.onmessage = ({ data }: MessageEvent<Blob>) => {
      if (worker !== task) return;
      stop();
      const name =
        'Hype ' +
        scores[index].name +
        ' ' +
        String(config.seed % 10000).padStart(4, '0') +
        '.wav';
      preview.value = {
        style: index,
        drums: config.percussion,
        url: URL.createObjectURL(data),
        file: new File([data], name, { type: 'audio/wav' })
      };
    };
    task.onerror = (event) => {
      event.preventDefault();
      if (worker === task) fail();
    };
    task.postMessage(config);
  } catch {
    fail();
  }
}
async function make() {
  if (rendering.value || active.value || saving.value) return;
  clearPreview();
  if (style.value >= 0) {
    render(style.value);
    return;
  }
  if (!prompt.value.trim()) return;
  const input = prompt.value.trim();
  const result = await job.run(() => ({ kind: 'match', text: input }));
  if (result?.kind === 'match') render(matchedThemes(input, result.scores)[0]);
}
async function add() {
  const current = preview.value;
  if (!current || applying.value || props.editor.media.length >= 12) return;
  player.value?.pause();
  saving.value = true;
  try {
    const added = await props.editor.upload([current.file]);
    const asset = added?.[0];
    if (!asset) {
      error.value =
        props.editor.error || '음악을 추가하지 못했어요. 다시 시도해 주세요.';
      return;
    }
    if (room.value) {
      const original = props.originalLabel
        ? keep.value
        : props.editor.draft.keepOriginal;
      const id = props.editor.place(asset.id, 0, 0, {
        keepOriginal: original,
        volume:
          (original && props.originalLabel) || props.editor.draft.clips.length
            ? 38
            : 70
      });
      if (id) emit('placed', id);
    }
    modal.value?.close();
  } catch {
    error.value = '음악 보관함을 확인해 주세요.';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <button
    v-if="enabled"
    type="button"
    class="mb-2 inline-flex min-h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs text-[#8bc7ff] hover:bg-white/10 disabled:opacity-40"
    :disabled="disabled || !editor.ready"
    @click="open"
  >
    <Music2 :size="14" aria-hidden="true" />배경음악 만들기
  </button>
  <DeviceDialog
    ref="modal"
    title="30초 배경음악"
    :locked="saving"
    @closed="close"
  >
    <p class="leading-relaxed text-zinc-300">
      AI가 주제에 어울리는 스타일을 고르면 브라우저가 악기 소리를 합성해요.
      원하는 스타일을 직접 골라도 돼요.
    </p>
    <label v-if="style === -1" class="grid gap-1.5 text-zinc-300"
      >영상 주제와 분위기
      <textarea
        v-model="prompt"
        rows="2"
        maxlength="240"
        :disabled="active || rendering || saving"
        placeholder="예) 여름 바다를 걷는 기분, 시원하고 밝게"
        class="w-full resize-y rounded-xl border border-white/20 bg-black/20 p-3 text-base leading-6 break-keep text-zinc-100 sm:text-sm"
        @input="
          clearPreview();
          job.clear();
        "
      />
    </label>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <label class="inline-flex items-center gap-2 text-zinc-300"
        >스타일
        <select
          v-model="style"
          class="min-h-10 rounded-lg border border-white/20 bg-black/20 px-2 text-zinc-100"
          :disabled="active || rendering || saving"
          @change="
            clearPreview();
            job.clear();
          "
        >
          <option :value="-1">AI 추천</option>
          <option v-for="(score, i) in scores" :key="score.name" :value="i">
            {{ score.name }} · {{ score.bpm }} BPM
          </option>
        </select>
      </label>
      <label class="inline-flex min-h-10 cursor-pointer items-center gap-2">
        <input
          v-model="percussion"
          type="checkbox"
          class="size-4 accent-[#3182f6]"
          :disabled="active || rendering || saving"
          @change="clearPreview()"
        />드럼 넣기
      </label>
    </div>
    <DeviceRun v-if="style === -1" :job="job" />
    <p v-if="rendering" role="status" class="text-zinc-300">
      30초 연주를 만들고 있어요.
    </p>
    <p v-if="style !== -1" class="text-xs text-zinc-300">
      직접 고른 스타일은 모델을 불러오지 않고 바로 연주해요.
    </p>
    <p v-if="error" role="alert" class="text-amber-200">{{ error }}</p>
    <div v-if="preview" class="grid gap-3">
      <div class="grid gap-2 rounded-xl bg-black/20 p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-semibold">{{ scores[preview.style].name }}</h3>
            <p class="text-xs text-zinc-300">
              {{ scores[preview.style].bpm }} BPM · 스테레오
              {{ preview.drums ? '· 드럼 포함' : '' }}
            </p>
          </div>
          <a
            :href="preview.url"
            :download="preview.file.name"
            class="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs text-[#8bc7ff] hover:bg-white/5"
            ><Download :size="14" aria-hidden="true" />WAV 저장</a
          >
        </div>
        <audio
          ref="player"
          aria-label="배경음악 미리 듣기"
          :src="preview.url"
          controls
          class="h-10 w-full min-w-0"
        />
      </div>
      <p v-if="editor.media.length >= 12" class="text-amber-200">
        보관함이 가득 찼어요. 연주를 WAV로 저장할 수 있어요.
      </p>
      <template v-else-if="room">
        <label
          v-if="originalLabel"
          class="inline-flex min-h-8 cursor-pointer items-center gap-2"
        >
          <input
            v-model="keep"
            type="checkbox"
            class="size-4 accent-[#3182f6]"
            :disabled="saving"
          />{{ originalLabel }} 함께 재생
        </label>
        <p class="text-xs leading-relaxed text-zinc-300">
          추가하면 연주를 보관함에 저장하고 0초부터 빈 트랙에 배치해요.{{
            originalLabel && !keep ? ' 원본 소리는 꺼요.' : ''
          }}
        </p>
      </template>
      <p v-else class="text-xs leading-relaxed text-zinc-300">
        빈 트랙이 없어 보관함에만 저장해요. 나중에 원하는 위치에 추가할 수
        있어요.
      </p>
    </div>
    <div v-if="!active && !rendering" class="flex flex-wrap justify-end gap-2">
      <button
        type="button"
        :class="preview ? 'hype-secondary' : 'hype-primary'"
        :disabled="
          saving ||
          (style === -1 && (!model || !prompt.trim() || ai.checking.value))
        "
        @click="make"
      >
        {{ preview ? '다른 연주' : '연주 만들기' }}
      </button>
      <button
        v-if="preview && editor.media.length < 12"
        type="button"
        class="hype-primary"
        :disabled="applying"
        @click="add"
      >
        {{ saving ? '추가 중…' : room ? '영상에 추가' : '보관함에 추가' }}
      </button>
    </div>
    <p v-if="message && style === -1" class="text-xs text-zinc-300">
      스타일을 직접 선택하면 계속 만들 수 있어요.
    </p>
  </DeviceDialog>
</template>
