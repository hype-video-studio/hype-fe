<script setup lang="ts">
import { Workflow, ListChecks, BookmarkCheck, ArrowRight } from '@lucide/vue';
import { EDITOR_FPS, TOTAL_FRAMES } from '#shared/studio-audio';
import {
  movePicture,
  pictureAt,
  picturePositions
} from '#shared/studio-timeline';

const patterns = [
  {
    icon: Workflow,
    title: '상태 머신',
    label: 'State Machine',
    detail:
      '장면 검토 단계에서 멈추고, 사용자가 승인하면 영상 생성을 시작합니다.'
  },
  {
    icon: ListChecks,
    title: '비동기 작업 큐',
    label: 'Job Queue',
    detail:
      '서버가 대기 중인 작업을 가져와 15초짜리 두 장면을 병렬로 생성하고 음악을 추천합니다.'
  },
  {
    icon: BookmarkCheck,
    title: '체크포인트',
    label: 'Checkpoint',
    detail:
      '요청 ID를 저장해 영상 생성을 다시 요청하지 않고 진행 상태를 확인합니다.'
  }
];

const scenes = [
  { id: 'A', title: '등원', image: 'cut-3', start: 0, end: 8 },
  { id: 'B', title: '실습', image: 'cut-17', start: 8, end: 18 },
  { id: 'C', title: '협업', image: 'cut-27', start: 18, end: 30 }
];
const original = scenes.map(({ id, start, end }, cutIndex) => ({
  id,
  cutIndex,
  sourceInFrame: start * EDITOR_FPS,
  sourceOutFrame: end * EDITOR_FPS
}));
const clips = ref(original);
const positions = computed(() => picturePositions(clips.value));
const second = ref(9);
const current = computed(() =>
  pictureAt(positions.value, second.value * EDITOR_FPS)!
);

const timeline = useTemplateRef('timeline');
let cleanup: (() => void) | undefined;

onMounted(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let timer: number | undefined;

  function syncPlayback() {
    window.clearInterval(timer);
    if (!visible || document.hidden || motion.matches) return;
    timer = window.setInterval(() => {
      clips.value = movePicture(
        clips.value,
        clips.value[0].id,
        clips.value.length
      );
    }, 4000);
  }

  const observer = new IntersectionObserver(
    ([entry]) => {
      visible = entry.intersectionRatio >= 0.75;
      syncPlayback();
    },
    { threshold: 0.75 }
  );
  observer.observe(timeline.value!);
  document.addEventListener('visibilitychange', syncPlayback);
  motion.addEventListener('change', syncPlayback);
  cleanup = () => {
    window.clearInterval(timer);
    observer.disconnect();
    document.removeEventListener('visibilitychange', syncPlayback);
    motion.removeEventListener('change', syncPlayback);
  };
});

onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <div
    class="mx-auto grid w-full max-w-[1440px] gap-y-12 tracking-tight md:grid-cols-2 md:divide-x md:divide-white/10"
  >
    <div class="flex flex-col md:px-[4%] lg:px-[6%]">
      <h2 class="text-center text-2xl font-bold sm:text-3xl xl:text-4xl">
        적용 패턴
      </h2>
      <dl
        class="mx-auto mt-[clamp(20px,4cqh,48px)] grid w-full max-w-xl flex-1 divide-y divide-white/10"
      >
        <div
          v-for="pattern in patterns"
          :key="pattern.title"
          class="grid grid-cols-[auto_1fr] content-center first:content-start last:content-end gap-x-3 gap-y-2 py-4 sm:gap-x-5"
        >
          <dt class="contents">
            <component
              :is="pattern.icon"
              class="row-span-2 mt-0.5 size-6 text-system-blue-contrast sm:size-7"
              :stroke-width="1.7"
            />
            <span
              class="flex flex-wrap items-baseline gap-x-3 text-lg font-semibold xl:text-xl 2xl:text-2xl"
              >{{ pattern.title
              }}<span
                class="text-sm font-medium tracking-normal text-zinc-400"
                >{{ pattern.label }}</span
              ></span
            >
          </dt>
          <dd
            class="text-sm leading-relaxed text-zinc-300 sm:text-base xl:text-lg"
          >
            {{ pattern.detail }}
          </dd>
        </div>
      </dl>
    </div>
    <div class="flex flex-col md:px-[4%] lg:px-[6%]">
      <h2 class="text-center text-2xl font-bold sm:text-3xl xl:text-4xl">
        핵심 알고리즘
      </h2>
      <div
        class="mx-auto mt-[clamp(20px,4cqh,48px)] flex w-full max-w-xl flex-1 flex-col py-4"
      >
        <h3 class="text-lg font-semibold xl:text-xl 2xl:text-2xl">
          누적 시간으로 원본 프레임 찾기
        </h3>
        <p
          class="mt-2 text-sm leading-relaxed text-zinc-300 sm:text-base xl:text-lg"
        >
          앞 장면의 길이를 더해 각 장면의 시작 시점을 구합니다.
        </p>
        <div ref="timeline" class="my-auto pt-5">
          <div
            class="relative mb-1 h-5 text-xs text-zinc-400 tabular-nums sm:text-sm"
          >
            <span
              v-for="item in positions"
              :key="item.clip.id"
              class="absolute motion-safe:transition-[left] motion-safe:duration-700"
              :style="{ left: (item.startFrame / TOTAL_FRAMES) * 100 + '%' }"
              >{{ item.startFrame / EDITOR_FPS }}초</span
            >
            <span class="absolute right-0">30초</span>
          </div>
          <div
            class="relative h-[clamp(88px,15cqh,164px)] overflow-hidden rounded-xl"
          >
            <div
              v-for="{ clip, startFrame, endFrame } in positions"
              :key="clip.id"
              class="absolute inset-y-0 isolate flex items-end motion-safe:transition-[left] motion-safe:duration-700 justify-center overflow-hidden border-x-2 border-[#17171c] pb-2 text-sm font-semibold text-white sm:text-base"
              :style="{
                left: (startFrame / TOTAL_FRAMES) * 100 + '%',
                width: ((endFrame - startFrame) / TOTAL_FRAMES) * 100 + '%'
              }"
            >
              <img
                loading="lazy"
                :src="
                  '/images/presentation/' +
                  scenes[clip.cutIndex].image +
                  '.webp'
                "
                alt=""
                class="absolute inset-0 -z-20 size-full object-cover object-[center_43%]"
              />
              <span
                class="absolute inset-0 -z-10 bg-linear-to-t from-black/90 to-transparent transition-colors"
                :class="
                  current.clip.id === clip.id
                    ? 'ring-2 ring-system-blue ring-inset'
                    : 'bg-black/40'
                "
              ></span>
              {{ clip.id }} · {{ scenes[clip.cutIndex].title }}
            </div>
          </div>
          <input
            v-model.number="second"
            type="range"
            min="0"
            :max="TOTAL_FRAMES / EDITOR_FPS - 1"
            aria-label="편집본 재생 위치"
            :aria-valuetext="second + '초'"
            class="mt-1 h-6 w-full cursor-pointer accent-system-blue"
          />
        </div>
        <output
          aria-live="off"
          class="mt-2 flex items-center justify-center gap-2 text-sm font-semibold tabular-nums lg:gap-4 lg:text-lg"
        >
          편집본 {{ second }}초 <ArrowRight class="size-4 text-zinc-500" />
          <span class="text-system-blue-contrast"
            >{{ current.clip.id }} 장면 +
            {{ second - current.startFrame / EDITOR_FPS }}초</span
          >
          <ArrowRight class="size-4 text-zinc-500" /> 원본
          {{ current.sourceFrame / EDITOR_FPS }}초
        </output>
        <p
          class="mt-1 text-center text-xs text-zinc-400 tabular-nums sm:text-sm"
        >
          (원본 시작 {{ current.clip.sourceInFrame / EDITOR_FPS }}초 +
          {{ second - current.startFrame / EDITOR_FPS }}초) ×
          {{ EDITOR_FPS }}fps =
          <span class="font-semibold text-zinc-200"
            >프레임 {{ current.sourceFrame }}</span
          >
        </p>
      </div>
    </div>
  </div>
</template>
