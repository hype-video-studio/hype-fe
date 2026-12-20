<script setup lang="ts">
import {
  computed,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch
} from 'vue';
import { LoaderCircle, ExternalLink, CheckCircle2, Play } from '@lucide/vue';
import { studioEditorHref } from '#shared/studio';
import { depthInput, encodeDepth } from '~/utils/device/depth';
import { useDeviceTask, type ModelRun } from '~/composables/useDeviceAI';
import { describe, type ModelId } from '~/utils/device/models';
import DeviceRun from './DeviceRun.vue';
import GenerationTime from '~/components/editor/GenerationTime.vue';
import {
  depthEstimate,
  depthPreviewEstimate,
  rangeLabel
} from '~/utils/generation-time';
import { useGenerationTimer } from '~/composables/useGenerationTimer';

const props = defineProps<{
  endpoint: string;
  actions?: HTMLElement;
  revision: string;
  photoSource: (index: number) => string;
}>();
const emit = defineEmits<{ busy: [boolean]; top: [] }>();
type Scene = { index: number; title: string; seconds: number; upload: boolean };
type Plan = { revision: string; cuts: Scene[]; csrf: string };
const task = useDeviceTask('depth');
const { ai, active, model } = task;
const choices = [
  ['AUTO', '컷마다 자동'],
  ['PUSH', '다가가기'],
  ['PULL', '멀어지기'],
  ['LEFT', '왼쪽 이동'],
  ['RIGHT', '오른쪽 이동'],
  ['RISE', '위로 이동']
];
const directions = ref('AUTO');
const intensity = ref(2);
const plan = shallowRef<Plan>();
const picked = ref<number[]>([]);
const clips = computed(
  () => plan.value?.cuts.filter((c) => picked.value.includes(c.index)) ?? []
);
const previewIndex = ref(0);
const id = ref('');
const sample = ref('');
const error = ref('');
const message = ref('');
const previewing = ref(false);
const elapsed = useGenerationTimer(() => !!message.value);
const estimate = computed(() => depthEstimate(clips.value.length));
const disabled = computed(
  () =>
    !clips.value.length ||
    !model.value ||
    !!message.value ||
    ai.busy.value ||
    !plan.value
);
const lifetime = new AbortController();
const maps = new Map<number, { map: string; run: ModelRun }>();
const usedModels = ref<ModelId[]>([]);
const url = props.endpoint + '/motion';
const field =
  'min-h-10 min-w-0 rounded-lg border border-white/15 bg-[#282830] px-2 text-sm text-white';
const blue =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1972cf] px-2 font-semibold text-white hover:bg-[#155faa] disabled:cursor-default disabled:bg-white/10 disabled:text-zinc-400';

function release() {
  if (sample.value) URL.revokeObjectURL(sample.value);
  sample.value = '';
  task.result.value = undefined;
}
onBeforeUnmount(() => {
  lifetime.abort();
  release();
  maps.clear();
});
watch([directions, intensity, previewIndex], release);
watch(clips, (items) => {
  if (items.length && !items.some((c) => c.index === previewIndex.value))
    previewIndex.value = items[0].index;
  if (!items.length) release();
});
async function load() {
  error.value = '';
  try {
    const r = await fetch(url, {
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: lifetime.signal
    });
    if (!r.ok) throw Error();
    const data = (await r.json()) as Plan;
    if (data.revision !== props.revision) throw Error();
    plan.value = data;
    picked.value = data.cuts.map((c) => c.index);
  } catch {
    error.value =
      '저장한 대본과 사진을 확인하지 못했어요. 편집기를 다시 열어 주세요.';
  }
}
onMounted(() => {
  void ai.check();
  void load();
});

async function render(preview: boolean) {
  if (disabled.value || !plan.value) return;
  error.value = '';
  const signal = lifetime.signal;
  previewing.value = preview;
  emit('busy', true);
  release();
  emit('top');
  try {
    const grids = [];
    const used = new Set<ModelId>();
    const targets = preview
      ? clips.value.filter((c) => c.index === previewIndex.value)
      : clips.value;
    for (const [i, c] of targets.entries()) {
      message.value =
        i +
        1 +
        ' / ' +
        targets.length +
        ' · ' +
        (c.index + 1) +
        '번 컷의 깊이 분석 중';
      let depth = maps.get(c.index);
      if (!depth) {
        const result = await task.run(async (signal) => ({
          kind: 'depth',
          rgb: await depthInput(props.photoSource(c.index), signal)
        }));
        if (result?.kind !== 'depth' || signal.aborted || !task.result.value)
          return;
        depth = { map: encodeDepth(result.map), run: task.result.value };
        maps.set(c.index, depth);
      }
      used.add(depth.run.id);
      if (preview) task.result.value = depth.run;
      grids.push({ index: c.index, map: depth.map });
    }
    message.value = preview
      ? '4초 미리보기 준비 중'
      : '30초 세로 영상을 새 작업으로 저장 중';
    const response = await fetch(url + (preview ? '/preview' : ''), {
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-TOKEN': plan.value.csrf
      },
      body: JSON.stringify({
        revision: props.revision,
        path: directions.value,
        strength: intensity.value,
        grids
      })
    });
    if (!response.ok) {
      if (response.status === 429)
        error.value =
          '다른 영상을 합치는 중이에요. 잠시 뒤 다시 시도해 주세요.';
      else if ([409, 403].includes(response.status))
        error.value = '대본 또는 세션이 바뀌었어요. 편집기를 다시 열어 주세요.';
      else
        error.value =
          '영상을 만들지 못했어요. 사진과 음악 파일을 확인해 주세요.';
      return;
    }
    if (preview) {
      const movie = await response.blob();
      if (!signal.aborted) sample.value = URL.createObjectURL(movie);
    } else {
      id.value = (await response.json()).id;
      usedModels.value = [...used];
      task.result.value = undefined;
    }
  } catch {
    if (!signal.aborted)
      error.value = preview
        ? '미리보기를 만들지 못했어요.'
        : '연결이 끊겼어요. 내 작업에 저장됐는지 확인해 주세요.';
  } finally {
    if (!signal.aborted) {
      message.value = '';
      emit('busy', false);
      emit('top');
    }
  }
}
</script>
<template>
  <div class="grid min-w-0 gap-3">
    <template v-if="id">
      <h3 class="flex items-center gap-2 font-semibold">
        <CheckCircle2
          :size="18"
          class="text-emerald-300"
          aria-hidden="true"
        />입체 영상을 저장했어요
      </h3>
      <p class="leading-relaxed text-zinc-300">
        선택한 {{ clips.length }}컷에 움직임을 적용했어요. 원본은 이 창에 남아
        있어요.
      </p>
      <p class="flex flex-wrap items-center gap-x-2 text-[13px]">
        <span class="text-xs text-[#9dd1ff]">사용한 모델</span>
        <strong v-for="used in usedModels" :key="used">{{
          describe(used)
        }}</strong>
      </p>
      <slot name="result" :id="id" :index="clips[0]?.index ?? 0" />
      <a
        :href="studioEditorHref(id)"
        target="_blank"
        rel="noopener noreferrer"
        :class="blue"
        >새 영상 열기 <ExternalLink :size="16" aria-hidden="true"
      /></a>
      <button
        type="button"
        class="min-h-9 text-[13px] text-[#9acfff]"
        @click="id = ''"
      >
        다른 움직임으로 만들기
      </button>
    </template>
    <template v-else-if="message">
      <p role="status" class="flex items-center gap-2 py-2 text-sm">
        <LoaderCircle
          :size="16"
          class="shrink-0 motion-safe:animate-spin"
          aria-hidden="true"
        />{{ message }}
      </p>
      <GenerationTime
        :estimate="previewing ? depthPreviewEstimate : estimate"
        :elapsed="elapsed"
      />
      <DeviceRun v-if="active" :job="task" />
      <p v-else class="text-[13px] text-zinc-300">
        이 PC에서 영상을 합치고 있어요. 원본은 그대로 남아요.
      </p>
    </template>
    <template v-else>
      <div>
        <h3 class="mb-1 font-semibold">사진에 깊이 더하기</h3>
        <p class="text-[13px] leading-relaxed break-keep text-zinc-300">
          가까운 나무와 먼 산이 서로 다른 속도로 지나가요. 파도나 구름 자체를
          움직이려면 ‘AI 동작 생성’을 선택하세요.
        </p>
      </div>
      <div
        v-if="sample"
        class="grid justify-items-center gap-1.5 rounded-xl bg-black/50 p-2"
      >
        <video
          :src="sample"
          muted
          autoplay
          loop
          playsinline
          controls
          aria-label="카메라 움직임 미리보기"
          class="max-h-[32dvh] aspect-9/16 rounded-lg"
        />
        <p class="text-xs text-zinc-300">
          {{ previewIndex + 1 }}번 컷 · 4초 미리보기
        </p>
      </div>
      <DeviceRun :job="task" />
      <template v-if="plan">
        <fieldset class="min-w-0">
          <legend class="sr-only">입체감을 더할 컷</legend>
          <div class="mb-1 flex items-center justify-between gap-2 text-[13px]">
            <strong>{{ clips.length }} / {{ plan.cuts.length }}컷 선택</strong>
            <button
              class="min-h-8 cursor-pointer px-1 text-[#9acfff]"
              type="button"
              @click="
                picked =
                  clips.length === plan.cuts.length
                    ? []
                    : plan.cuts.map((c) => c.index)
              "
            >
              {{
                clips.length === plan.cuts.length ? '전체 해제' : '전체 선택'
              }}
            </button>
          </div>
          <div class="grid grid-cols-4 gap-2">
            <label
              v-for="cut in plan.cuts"
              :key="cut.index"
              class="relative flex min-w-0 cursor-pointer flex-col gap-1"
            >
              <img
                :src="photoSource(cut.index)"
                alt=""
                class="h-24 w-full rounded-lg border-2 object-cover sm:h-28"
                :class="
                  picked.includes(cut.index)
                    ? 'border-[#76bcff]'
                    : 'border-transparent opacity-55'
                "
              />
              <input
                v-model="picked"
                :value="cut.index"
                type="checkbox"
                class="absolute top-1.5 left-1.5 size-4 accent-[#1e75c7]"
                :aria-label="cut.index + 1 + '번 컷 ' + cut.title"
              />
              <span
                class="absolute top-[72px] left-1.5 rounded bg-black/75 px-1 text-[11px] text-white sm:top-[88px]"
                >{{ cut.seconds }}초</span
              >
              <span class="truncate text-center text-xs text-zinc-300"
                >{{ cut.index + 1 }}. {{ cut.title }}</span
              >
            </label>
          </div>
        </fieldset>
        <div class="grid grid-cols-2 gap-2">
          <label class="grid min-w-0 gap-1.5 text-[13px]"
            >카메라
            <select v-model="directions" :class="field">
              <option v-for="opt in choices" :key="opt[0]" :value="opt[0]">
                {{ opt[1] }}
              </option>
            </select>
          </label>
          <label class="grid min-w-0 gap-1.5 text-[13px]"
            >움직임
            <select v-model="intensity" :class="field">
              <option :value="1">잔잔하게</option>
              <option :value="2">자연스럽게</option>
              <option :value="3">크게</option>
            </select>
          </label>
        </div>
        <div class="flex items-center gap-2">
          <select
            v-model="previewIndex"
            aria-label="미리 볼 컷"
            :class="field"
            class="flex-1 truncate"
            :disabled="!clips.length"
          >
            <option v-for="clip in clips" :key="clip.index" :value="clip.index">
              {{ clip.index + 1 }}. {{ clip.title }}
            </option>
          </select>
          <button
            type="button"
            class="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2.5 text-[13px] hover:bg-white/5 disabled:opacity-50"
            :disabled="disabled"
            @click="render(true)"
          >
            <Play :size="13" aria-hidden="true" />4초 미리보기
          </button>
        </div>
        <p v-if="clips.length" class="text-xs text-[#acd4ff]">
          미리보기 준비 예상 {{ rangeLabel(depthPreviewEstimate) }}
        </p>
        <p class="text-xs leading-relaxed break-keep text-zinc-300">
          선택한 컷의 사진을 세로로 맞춰요. 완성본의 다른 구간과 소리는
          유지해요. 타임라인 편집 내역은 원본에 남아요.
        </p>
        <Teleport v-if="actions" :to="actions">
          <GenerationTime
            v-if="estimate"
            class="mb-2"
            :estimate="estimate"
            :label="clips.length + '컷 적용 예상'"
          />
          <button
            type="button"
            :class="blue"
            :disabled="disabled"
            @click="render(false)"
          >
            30초 영상 만들기 · 무료
          </button>
        </Teleport>
      </template>
      <p v-if="error" role="alert" class="text-[13px] text-amber-200">
        {{ error }}
      </p>
    </template>
  </div>
</template>
