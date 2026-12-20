<script setup lang="ts">
import GenerationTime from '~/components/editor/GenerationTime.vue';
import { photoEstimate } from '~/utils/generation-time';
import { useGenerationTimer } from '~/composables/useGenerationTimer';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Check, ExternalLink, LoaderCircle, Play, Pause } from '@lucide/vue';
import { studioEditorHref } from '#shared/studio';
import {
  frameMoves,
  frameTransform,
  selectedFrames,
  type FrameChoice
} from '~/utils/device/framing';

const props = defineProps<{
  endpoint: string;
  actions?: HTMLElement;
  revision: string;
  photoSource: (index: number) => string;
}>();
const emit = defineEmits<{ busy: [boolean]; top: [] }>();
type Scene = {
  index: number;
  title: string;
  seconds: number;
  available: boolean;
};
type Choice = Scene &
  FrameChoice & { axis: 'x' | 'y' | 'none'; failed: boolean };
const url = props.endpoint + '/motion';
const lifetime = new AbortController();
const choices = ref<Choice[]>([]);
const selection = ref(0);
const current = computed(() => choices.value[selection.value]);
const selected = computed(() => selectedFrames(choices.value));
const challenge = ref('');
const loading = ref(true);
const saving = ref(false);
const elapsed = useGenerationTimer(() => saving.value);
const error = ref('');
const result = ref('');
const progress = ref(0);
const playing = ref(false);
const valid = computed(
  () => !!challenge.value && !!selected.value.length && !saving.value
);
const primary =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1972cf] px-2 font-semibold text-white hover:bg-[#155faa] disabled:cursor-default disabled:bg-white/10 disabled:text-zinc-400';
const note = 'text-[13px] leading-5 break-keep text-zinc-300';
let animation = 0;

function stop() {
  cancelAnimationFrame(animation);
  playing.value = false;
}
function replay() {
  if (playing.value) return stop();
  if (!current.value) return;
  if (progress.value === 1) progress.value = 0;
  playing.value = true;
  const duration = current.value.seconds * 1000;
  const start = performance.now() - progress.value * duration;
  const tick = (time: number) => {
    progress.value = Math.max(0, Math.min(1, (time - start) / duration));
    if (progress.value < 1) animation = requestAnimationFrame(tick);
    else stop();
  };
  animation = requestAnimationFrame(tick);
}
watch([selection, () => current.value?.move], () => {
  stop();
  progress.value = 0;
});

function loaded(item: Choice, event: Event) {
  const image = event.target as HTMLImageElement;
  const delta = image.naturalWidth * 16 - image.naturalHeight * 9;
  item.axis = Math.abs(delta) <= 16 ? 'none' : delta > 0 ? 'x' : 'y';
  item.ready = true;
}
function include(item: Choice) {
  item.included = true;
}

async function read() {
  loading.value = true;
  error.value = '';
  try {
    const response = await fetch(url, {
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: lifetime.signal
    });
    if (!response.ok) throw Error();
    const data = (await response.json()) as {
      revision: string;
      cuts: Scene[];
      csrf: string;
    };
    if (data.revision !== props.revision) throw Error();
    choices.value = data.cuts.map((scene) => ({
      ...scene,
      position: 50,
      move: scene.index % 2 === 0 ? 'PUSH' : 'PULL',
      axis: 'x',
      included: false,
      ready: false,
      failed: false
    }));
    const first = choices.value.findIndex((c) => c.available);
    if (first < 0) {
      error.value = '대본에 먼저 사진을 추가해 주세요.';
      return;
    }
    selection.value = first;
    challenge.value = data.csrf;
  } catch {
    if (!lifetime.signal.aborted)
      error.value =
        '대본과 사진을 확인하지 못했어요. 편집기를 다시 열어 주세요.';
  } finally {
    loading.value = false;
  }
}
onMounted(read);
onBeforeUnmount(() => {
  stop();
  lifetime.abort();
});
async function save() {
  if (!valid.value) return;
  stop();
  saving.value = true;
  error.value = '';
  emit('busy', true);
  emit('top');
  try {
    const response = await fetch(url + '/framing', {
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: lifetime.signal,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-TOKEN': challenge.value
      },
      body: JSON.stringify({ revision: props.revision, views: selected.value })
    });
    if (response.ok) {
      result.value = (await response.json()).id;
    } else if ([403, 409].includes(response.status)) {
      error.value = '대본 또는 세션이 바뀌었어요. 편집기를 다시 열어 주세요.';
    } else if (response.status === 429) {
      error.value = '다른 영상을 합치는 중이에요. 잠시 뒤 다시 시도해 주세요.';
    } else {
      error.value =
        '영상 저장에 실패했어요. 원본 사진과 저장 공간을 확인해 주세요.';
    }
  } catch {
    if (!lifetime.signal.aborted)
      error.value = '연결이 끊겼어요. 내 작업에 저장됐는지 확인해 주세요.';
  } finally {
    if (!lifetime.signal.aborted) {
      saving.value = false;
      emit('busy', false);
      emit('top');
    }
  }
}
</script>
<template>
  <div class="grid min-w-0 gap-3">
    <p v-if="error" role="alert" class="text-[13px] text-amber-200">
      {{ error }}
    </p>
    <template v-if="result">
      <h3 class="flex items-center gap-1.5 font-semibold">
        <Check :size="17" class="text-emerald-300" aria-hidden="true" />세로
        영상이 완성됐어요
      </h3>
      <p :class="note">
        사진 {{ selected.length }}장을 세로로 담았어요. 새 영상에서 ‘영상
        다운로드’를 누르면 FHD로 저장할 수 있어요.
      </p>
      <slot name="result" :id="result" :index="selected[0]?.index ?? 0" />
      <a
        :href="studioEditorHref(result)"
        target="_blank"
        rel="noopener noreferrer"
        :class="primary"
      >
        새 영상 열기 <ExternalLink :size="16" aria-hidden="true" />
      </a>
      <button
        type="button"
        class="min-h-9 text-[13px] text-[#9acfff]"
        @click="result = ''"
      >
        구도 다시 잡기
      </button>
    </template>
    <p
      v-else-if="loading || saving"
      role="status"
      class="flex items-center gap-2 py-3"
    >
      <LoaderCircle
        :size="16"
        class="shrink-0 motion-safe:animate-spin"
        aria-hidden="true"
      />
      {{
        saving
          ? '이 PC에서 세로 FHD 영상과 편집용 사본을 만들고 있어요.'
          : '대본 사진을 불러오는 중'
      }}
    </p>
    <template v-else-if="challenge && current">
      <div>
        <h3 class="font-semibold">여백 없이 세로 화면 채우기</h3>
        <p :class="note" class="mt-1">
          대본 사진을 골라 9:16으로 담을 위치를 맞춰 보세요. 모델 설치 없이 이
          PC에서 처리해요.
        </p>
      </div>
      <div
        class="grid min-w-0 grid-cols-4 gap-2"
        role="group"
        aria-label="구도를 확인할 사진"
      >
        <button
          v-for="(item, i) in choices"
          :key="item.index"
          type="button"
          class="relative grid min-w-0 cursor-pointer gap-1 text-xs text-zinc-300 disabled:opacity-45"
          :disabled="!item.available || item.failed"
          :aria-pressed="selection === i"
          :aria-label="
            item.index +
            1 +
            '번 사진 ' +
            item.title +
            (item.included ? ' · 적용' : '')
          "
          @click="selection = i"
        >
          <img
            :src="photoSource(item.index)"
            alt=""
            class="h-14 w-full rounded-lg border-2 object-cover sm:h-16"
            :class="selection === i ? 'border-[#91cdff]' : 'border-transparent'"
            @load="loaded(item, $event)"
            @error="item.failed = true"
          />
          <span
            v-if="item.included"
            class="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-[#186bbd] text-white"
            ><Check :size="15" aria-hidden="true"
          /></span>
          <span class="truncate">{{
            item.available && !item.failed ? item.title : '사진 필요'
          }}</span>
        </button>
      </div>
      <div
        v-if="current.ready"
        class="grid min-w-0 grid-cols-[minmax(82px,34%)_1fr] items-center gap-3 rounded-2xl bg-black/30 p-2.5 sm:grid-cols-[128px_1fr] sm:gap-4 sm:p-3"
      >
        <div class="relative aspect-[9/16] overflow-hidden rounded-lg bg-black">
          <img
            :src="photoSource(current.index)"
            :alt="current.title + ' 세로 구도 미리보기'"
            class="size-full object-cover"
            :style="{
              objectPosition: current.position + '% ' + current.position + '%',
              transform: frameTransform(current.move, progress)
            }"
          />
        </div>
        <div class="grid min-w-0 gap-2.5">
          <label
            class="flex min-h-8 cursor-pointer items-center gap-1.5 text-[13px] font-semibold"
          >
            <input
              v-model="current.included"
              type="checkbox"
              class="size-4 shrink-0 accent-[#277ed5]"
            />{{ current.index + 1 }}번 컷에 적용
          </label>
          <label v-if="current.axis !== 'none'" class="grid gap-1 text-xs">
            <span class="flex flex-wrap justify-between gap-1 text-zinc-300"
              >{{ current.axis === 'x' ? '좌우 위치' : '상하 위치'
              }}<span class="text-[#a8d6ff] tabular-nums"
                >{{ current.position }}%</span
              ></span
            >
            <input
              v-model.number="current.position"
              :aria-label="current.axis === 'x' ? '좌우 위치' : '상하 위치'"
              type="range"
              min="0"
              max="100"
              class="h-6 w-full min-w-0 accent-[#8ac8ff]"
              @input="include(current)"
            />
          </label>
          <label class="grid min-w-0 gap-1 text-xs text-zinc-300"
            >카메라 움직임
            <select
              v-model="current.move"
              class="min-h-9 min-w-0 rounded-lg border border-white/15 bg-[#282830] px-1 text-[13px] text-white"
              @change="include(current)"
            >
              <option
                v-for="(label, key) in frameMoves"
                :key="key"
                :value="key"
              >
                {{ label }}
              </option>
            </select>
          </label>
          <button
            v-if="current.move !== 'STILL'"
            type="button"
            class="flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/15 px-1 text-xs hover:bg-white/5"
            @click="replay"
          >
            <component
              :is="playing ? Pause : Play"
              :size="13"
              aria-hidden="true"
            />{{ playing ? '일시정지' : current.seconds + '초 미리보기' }}
          </button>
        </div>
      </div>
      <p v-else-if="current.failed" role="alert" :class="note">
        이 사진을 열 수 없어요. 다른 컷을 선택해 주세요.
      </p>
      <p v-else role="status" :class="note">사진을 여는 중이에요.</p>
      <p :class="note">
        위치나 움직임을 바꾸면 해당 컷이 선택돼요. 선택한 구간은 대본 사진으로
        바뀌고, 나머지는 기존 영상과 소리를 유지해요. 타임라인 편집 내역은
        원본에 남아요.
      </p>
      <Teleport v-if="actions" :to="actions">
        <GenerationTime
          v-if="selected.length"
          :estimate="photoEstimate"
          class="mb-2"
        />
        <button type="button" :class="primary" :disabled="!valid" @click="save">
          {{
            selected.length
              ? selected.length + '컷 적용 · 새 영상 만들기'
              : '적용할 사진을 선택하세요'
          }}
        </button>
      </Teleport>
    </template>
    <GenerationTime
      v-if="saving"
      :estimate="photoEstimate"
      :elapsed="elapsed"
    />
  </div>
</template>
