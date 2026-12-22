<script setup lang="ts">
import { computed, onBeforeUnmount, proxyRefs, ref, shallowRef } from 'vue';
import { Music2, Download } from '@lucide/vue';
import { useDeviceTask } from '~/composables/device/useDeviceAI';
import { useLocalMusic } from '~/composables/device/useLocalMusic';
import { useGenerationTimer } from '~/composables/useGenerationTimer';
import GenerationTime from '~/components/editor/GenerationTime.vue';
import { musicEstimate } from '~/utils/generation/generation-time';
import type { AudioEditor } from '~/composables/editor/useAudioEditor';
import { scores, type ScoreConfig } from '~/utils/device/presets';
import { matchedThemes } from '~/utils/device/writing';
import { audioTrack, AUDIO_TRACKS } from '#shared/studio-audio';
import DeviceDialog from './DeviceDialog.vue';
import DeviceRun from './DeviceRun.vue';

const props = defineProps<{
  topic: string;
  localUrl?: string;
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
const synthesizing = ref(false);
const saving = ref(false);
const error = ref('');
const player = ref<HTMLAudioElement>();
const preview = shallowRef<{
  url: string;
  file: File;
  style: number;
  drums: boolean;
}>();
const local = proxyRefs(
  useLocalMusic(
    () => props.localUrl,
    (file, index, drums) => {
      clearPreview();
      style.value = index;
      percussion.value = drums;
      preview.value = {
        style: index,
        drums,
        url: URL.createObjectURL(file),
        file
      };
    }
  )
);
const rendering = computed(
  () => synthesizing.value || local.busy || !!local.running
);
const switchedOff = computed(() => ai.settings.value.mode === 'off');
const elapsed = useGenerationTimer(
  () => active.value || synthesizing.value || local.submitting
);
const estimate = computed(() =>
  musicEstimate(!!props.localUrl, style.value === -1, local.lastSeconds)
);
const showEstimate = computed(
  () =>
    !props.localUrl ||
    !!local.running ||
    (!!local.menu && !local.blocked && !switchedOff.value)
);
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
const stored = computed(() =>
  props.localUrl && preview.value
    ? props.editor.media.find((item) => item.name === preview.value?.file.name)
    : undefined
);
const placed = computed(
  () =>
    !!stored.value &&
    props.editor.draft.clips.some((clip) => clip.mediaId === stored.value?.id)
);
const canAdd = computed(() =>
  stored.value ? room.value && !placed.value : props.editor.media.length < 12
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
  synthesizing.value = false;
}
function clearPreview() {
  stop();
  player.value?.pause();
  if (preview.value) URL.revokeObjectURL(preview.value.url);
  preview.value = undefined;
  error.value = '';
}
function close() {
  local.close();
  clearPreview();
  job.clear();
}
onBeforeUnmount(close);
function open() {
  emit('pause');
  close();
  prompt.value = props.topic.trim().slice(0, 240);
  style.value =
    props.localUrl && !(enabled.value && ai.installed.value.ideas)
      ? matchedThemes(prompt.value, [])[0]
      : -1;
  percussion.value = true;
  keep.value =
    props.originalLabel !== '원본 배경음악' && props.editor.draft.keepOriginal;
  modal.value?.open();
  if (props.localUrl) void local.open();
  if (enabled.value) void ai.check();
}
function render(index: number) {
  clearPreview();
  if (props.localUrl) {
    if (!switchedOff.value)
      void local.submit(scores[index].name, percussion.value);
    return;
  }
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
    synthesizing.value = true;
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
  if (!current || applying.value || !canAdd.value) return;
  player.value?.pause();
  saving.value = true;
  try {
    const asset =
      stored.value ?? (await props.editor.upload([current.file]))?.[0];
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
    v-if="localUrl || enabled"
    type="button"
    class="mb-2 inline-flex min-h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs text-system-blue-contrast hover:bg-white/10 disabled:opacity-40"
    :disabled="disabled || !editor.ready"
    @click="open"
  >
    <Music2 :size="14" aria-hidden="true" />{{
      localUrl ? 'AI 음악 만들기' : '배경음악 만들기'
    }}
  </button>
  <DeviceDialog
    ref="modal"
    :title="localUrl ? 'AI 음악 만들기' : '30초 배경음악'"
    :locked="saving"
    @closed="close"
  >
    <p v-if="localUrl" class="leading-relaxed text-zinc-300">
      이 PC의 ACE-Step이 선택한 스타일로 30초 배경음악을 만들어요. 미리 듣고
      마음에 들면 영상에 추가하세요.
    </p>
    <p v-else class="leading-relaxed text-zinc-300">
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
          <option v-if="enabled" :value="-1">AI 스타일 추천</option>
          <option v-for="(score, i) in scores" :key="score.name" :value="i">
            {{ score.name }} · {{ score.bpm }} BPM
          </option>
        </select>
      </label>
      <label class="inline-flex min-h-10 cursor-pointer items-center gap-2">
        <input
          v-model="percussion"
          type="checkbox"
          class="size-4 accent-system-blue"
          :disabled="active || rendering || saving"
          @change="clearPreview()"
        />드럼 넣기
      </label>
    </div>
    <DeviceRun v-if="style === -1" :job="job" />
    <template v-if="localUrl">
      <div v-if="local.running" class="grid gap-2">
        <p role="status" class="text-system-blue-contrast">
          {{ local.running.style }} · 생성 중
        </p>
        <p class="text-[13px] text-zinc-300">
          이 창을 닫고 편집해도 돼요. 음악 탭에서 ‘AI 음악 만들기’를 다시 열면
          진행 상태와 결과를 볼 수 있어요.
        </p>
        <button
          type="button"
          class="hype-secondary justify-self-end"
          :disabled="local.busy"
          @click="local.submit()"
        >
          생성 중단
        </button>
      </div>
      <p v-else-if="local.busy" role="status" class="text-zinc-300">
        {{ local.submitting ? '음악 생성 요청 중…' : '음악 작업 확인 중…' }}
      </p>
      <p v-else-if="switchedOff" class="text-amber-200">
        ‘내 PC AI 모델’에서 로컬 AI를 켜 주세요.
      </p>
      <p
        v-else-if="!preview && !local.blocked"
        class="text-[13px] text-zinc-300"
      >
        이 PC의 CPU로 생성해요. 외부 전송과 추가 비용은 없어요.
      </p>
      <p
        v-if="local.error || local.blocked"
        role="alert"
        class="text-amber-200"
      >
        {{ local.error || local.blocked }}
        <button
          v-if="!local.running"
          type="button"
          class="underline"
          :disabled="local.busy"
          @click="local.open"
        >
          다시 확인
        </button>
      </p>
    </template>
    <p v-else-if="rendering" role="status" class="text-zinc-300">
      30초 연주를 만들고 있어요.
    </p>
    <p v-else-if="style !== -1" class="text-xs text-zinc-300">
      직접 고른 스타일은 모델을 불러오지 않고 바로 연주해요.
    </p>
    <p v-if="error" role="alert" class="text-amber-200">{{ error }}</p>
    <div v-if="preview" class="grid gap-3">
      <div class="grid gap-2 rounded-xl bg-black/20 p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-semibold">{{ scores[preview.style].name }}</h3>
            <p class="text-xs text-zinc-300">
              <template v-if="localUrl">ACE-Step · 30초 · 스테레오</template>
              <template v-else
                >{{ scores[preview.style].bpm }} BPM · 스테레오
                {{ preview.drums ? '· 드럼 포함' : '' }}</template
              >
            </p>
          </div>
          <a
            :href="preview.url"
            :download="preview.file.name"
            class="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs text-system-blue-contrast hover:bg-white/5"
            ><Download :size="14" aria-hidden="true" />{{
              localUrl ? 'MP3 저장' : 'WAV 저장'
            }}</a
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
      <p v-if="placed" class="text-system-blue-contrast">
        이 곡은 이미 음악 트랙에 있어요.
      </p>
      <p v-else-if="stored && !room" class="text-zinc-300">
        이 곡은 보관함에 있어요. 트랙에 자리가 생기면 추가할 수 있어요.
      </p>
      <p
        v-else-if="!stored && editor.media.length >= 12"
        class="text-amber-200"
      >
        보관함이 가득 찼어요. 곡은 위에서 파일로 저장할 수 있어요.
      </p>
      <template v-else-if="room">
        <label
          v-if="originalLabel"
          class="inline-flex min-h-8 cursor-pointer items-center gap-2"
        >
          <input
            v-model="keep"
            type="checkbox"
            class="size-4 accent-system-blue"
            :disabled="saving"
          />{{ originalLabel }} 함께 재생
        </label>
        <p class="text-xs leading-relaxed text-zinc-300">
          {{ stored ? '보관함의 곡을' : '곡을 보관함에 저장하고' }} 0초부터 빈
          트랙에 배치해요.{{
            originalLabel && !keep ? ' 원본 소리는 꺼요.' : ''
          }}
        </p>
      </template>
      <p v-else class="text-xs leading-relaxed text-zinc-300">
        빈 트랙이 없어 보관함에만 저장해요. 나중에 원하는 위치에 추가할 수
        있어요.
      </p>
    </div>
    <GenerationTime
      v-if="showEstimate"
      :estimate="estimate"
      :elapsed="local.running?.seconds ?? elapsed"
    />
    <div v-if="!active && !rendering" class="flex flex-wrap justify-end gap-2">
      <button
        type="button"
        :class="preview ? 'hype-secondary' : 'hype-primary'"
        :disabled="
          saving ||
          Boolean(localUrl && (!local.menu || local.blocked || switchedOff)) ||
          (style === -1 && (!model || !prompt.trim() || ai.checking.value))
        "
        @click="make"
      >
        {{
          localUrl
            ? preview
              ? '다시 생성'
              : '음악 생성'
            : preview
              ? '다른 연주'
              : '연주 만들기'
        }}
      </button>
      <button
        v-if="preview && canAdd"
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
