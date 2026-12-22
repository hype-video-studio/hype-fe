<script setup lang="ts">
import {
  ArrowDown,
  Clapperboard,
  FileText,
  FolderSearch,
  Captions,
  AudioLines,
  RefreshCw,
  MonitorPlay,
  PencilLine,
  Image,
  Lightbulb,
  Mic,
  Music,
  Scissors,
  Sparkles
} from '@lucide/vue';

const editingSteps = [
  { icon: RefreshCw, label: '부족한 소재 다시 제작' },
  { icon: Scissors, label: '장면 순서와 길이 편집' },
  { icon: Captions, label: '자막 입력 · 타이밍 조정' },
  { icon: AudioLines, label: '음량과 효과음 조절' },
  { icon: Clapperboard, label: '영상 렌더링' },
  { icon: MonitorPlay, label: '결과 검토' },
  { icon: PencilLine, label: '수정할 장면 다시 편집' },
  { icon: RefreshCw, label: '다시 렌더링' }
];

const materials = [
  { icon: Image, label: '이미지 생성' },
  { icon: Mic, label: '내레이션 녹음' },
  { icon: Music, label: '배경음악 선택' }
];
</script>

<template>
  <div
    class="mx-auto flex w-full max-w-6xl flex-1 flex-col text-center tracking-tight"
  >
    <h2
      class="text-[clamp(20px,6vw,24px)] leading-tight font-bold sm:text-3xl lg:text-4xl"
    >
      주제 선정부터 영상 생성까지,
      <span class="block text-system-blue sm:inline">AI와의 대화로</span>
    </h2>
    <div
      class="mt-[clamp(24px,5cqh,64px)] grid flex-1 gap-y-6 md:grid-cols-2 md:divide-x md:divide-white/10"
    >
      <div class="flex flex-col items-center md:px-5">
        <h3 class="mb-5 text-lg font-semibold text-zinc-400 lg:text-xl">
          사용 전
        </h3>
        <div
          class="relative h-[420px] w-full max-w-md overflow-hidden mask-b-from-75% mask-b-to-100% md:-mb-10 md:h-auto md:flex-1"
        >
          <div
            class="absolute inset-x-0 top-0 flex flex-col items-center text-sm font-medium text-zinc-200 lg:text-base [&_svg]:size-5 [&>div]:flex [&>div]:min-h-[clamp(32px,5cqh,52px)] [&>div]:w-2/3 [&>div]:items-center [&>div]:justify-center [&>div]:gap-2 [&>div]:rounded-xl [&>div]:border [&>div]:border-white/10 [&>div]:bg-white/5 [&>svg]:my-[clamp(1px,0.4cqh,6px)] [&>svg]:text-zinc-500"
          >
            <div><Lightbulb />주제 선정</div>
            <ArrowDown />
            <div><FolderSearch />참고 자료 조사</div>
            <ArrowDown />
            <div><FileText />장면 구성 · 대본 작성</div>
            <span class="h-3 border-l border-zinc-600"></span>
            <span
              class="h-4 w-2/3 rounded-t-lg border-x border-t border-zinc-600 after:mx-auto after:block after:h-full after:w-px after:bg-zinc-600"
            ></span>
            <ul class="grid w-full grid-cols-3">
              <li
                v-for="{ icon, label } in materials"
                :key="label"
                class="mx-1 flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-1 py-2 text-xs sm:text-sm lg:text-base"
              >
                <component :is="icon" class="text-zinc-400" />{{ label }}
              </li>
            </ul>
            <span
              class="h-4 w-2/3 rounded-b-lg border-x border-b border-zinc-600 after:mx-auto after:block after:h-full after:w-px after:bg-zinc-600"
            ></span>
            <template v-for="{ icon, label } in editingSteps" :key="label">
              <ArrowDown />
              <div><component :is="icon" />{{ label }}</div>
            </template>
          </div>
          <div
            aria-hidden="true"
            class="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-b from-transparent to-[#17171c]/60 mask-t-from-45% mask-t-to-100% backdrop-blur-[5px]"
          ></div>
        </div>
      </div>
      <div class="flex flex-col items-center self-start md:px-5">
        <h3 class="mb-5 text-lg font-semibold text-system-blue lg:text-xl">
          Hype 사용 후
        </h3>
        <div
          class="flex w-full max-w-md flex-col gap-3 md:py-[clamp(4px,2.5cqh,28px)] text-left text-sm leading-relaxed lg:text-lg"
        >
          <p
            class="self-end rounded-2xl rounded-br-sm bg-[#193f76] px-4 py-2.5"
          >
            신메뉴 딸기 라테를 어떻게 소개할까?
          </p>
          <p
            class="flex items-start gap-2 self-start rounded-2xl rounded-bl-sm bg-white/5 px-4 py-2.5"
          >
            <Sparkles class="mt-1 size-5 shrink-0 text-system-blue" />
            딸기 라테가 만들어지는 과정을<br />15초 영상으로 보여 주면 어때요?
          </p>
          <p
            class="self-end rounded-2xl rounded-br-sm bg-[#193f76] px-4 py-2.5"
          >
            좋아, 자막과 음악도 넣어 줘.
          </p>
        </div>
        <ArrowDown class="my-3 size-6 text-system-blue" />
        <div
          class="flex w-full max-w-sm items-center justify-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--color-system-blue)_80%,black)] px-3 py-4 text-base font-bold text-white lg:text-lg"
        >
          <Clapperboard class="size-5" />AI가 소재와 영상을 한 번에 생성
        </div>
      </div>
    </div>
  </div>
</template>
