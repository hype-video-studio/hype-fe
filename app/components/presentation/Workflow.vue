<script setup lang="ts">
import {
  ArrowDown,
  Clapperboard,
  FileText,
  Image,
  Lightbulb,
  Mic,
  Music,
  Scissors,
  Sparkles
} from '@lucide/vue';

const materials = [
  { icon: Image, label: '이미지 제작' },
  { icon: Mic, label: '내레이션 녹음' },
  { icon: Music, label: '배경음악 선택' }
];
</script>

<template>
  <div class="mx-auto w-full max-w-6xl text-center tracking-tight">
    <h2
      class="text-[clamp(20px,6vw,24px)] leading-tight font-bold sm:text-3xl lg:text-4xl"
    >
      주제 선정부터 영상 생성까지,
      <span class="block text-system-blue sm:inline">AI와의 대화로</span>
    </h2>
    <div
      class="mt-[clamp(24px,5cqh,64px)] grid gap-y-10 md:grid-cols-2 md:divide-x md:divide-white/10"
    >
      <div class="flex flex-col items-center md:px-5">
        <h3 class="mb-5 text-lg font-semibold text-zinc-400 lg:text-xl">
          사용 전
        </h3>
        <div
          class="flex w-full max-w-md flex-col items-center text-sm font-medium text-zinc-200 lg:text-base [&_svg]:size-5 [&>div]:flex [&>div]:min-h-10 [&>div]:w-3/5 [&>div]:items-center [&>div]:justify-center [&>div]:gap-2 [&>div]:rounded-xl [&>div]:border [&>div]:border-white/10 [&>div]:bg-white/5 [&>svg]:my-1 [&>svg]:text-zinc-500"
        >
          <div><Lightbulb />주제 선정</div>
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
              class="mx-1 flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-1 py-3 text-xs sm:text-sm lg:text-base"
            >
              <component :is="icon" class="text-zinc-400" />{{ label }}
            </li>
          </ul>
          <span
            class="h-4 w-2/3 rounded-b-lg border-x border-b border-zinc-600 after:mx-auto after:block after:h-full after:w-px after:bg-zinc-600"
          ></span>
          <ArrowDown class="-mt-1!" />
          <div><Scissors />장면 편집 · 자막 삽입</div>
          <ArrowDown />
          <div><Clapperboard />영상 생성</div>
        </div>
      </div>
      <div class="flex flex-col items-center md:px-5">
        <h3 class="mb-5 text-lg font-semibold text-system-blue lg:text-xl">
          Hype 사용 후
        </h3>
        <div
          class="flex w-full max-w-md flex-1 flex-col justify-center gap-3 text-left text-sm leading-relaxed lg:text-lg"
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
          class="flex w-full max-w-sm items-center justify-center gap-2 rounded-xl border border-system-blue/40 bg-system-blue/10 px-3 py-3.5 text-base font-semibold text-system-blue-contrast lg:text-lg"
        >
          <Clapperboard class="size-5" />AI가 소재와 영상을 한 번에 생성
        </div>
      </div>
    </div>
  </div>
</template>
