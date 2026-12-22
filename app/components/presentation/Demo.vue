<script setup lang="ts">
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  LockKeyhole
} from '@lucide/vue';

const steps = [
  {
    name: '홈',
    image: 'home',
    alt: '홈에서 SSAFY 홍보 영상의 주제를 요청하는 화면'
  },
  {
    name: 'AI 채팅',
    image: 'chat',
    alt: 'AI와 대화해 교육생의 하루를 다룬 기획안을 선택하는 화면'
  },
  {
    name: '영상 생성',
    image: 'generate',
    alt: '생성된 두 장면을 나란히 재생하며 확인하는 화면'
  },
  {
    name: '편집',
    image: 'editor',
    alt: '편집기에서 장면과 자막을 타임라인에 맞추는 화면'
  },
  {
    name: '내보내기',
    image: 'export',
    alt: '내보내기 전에 해상도와 자막 설정을 확인하는 화면'
  }
];
const active = ref(0);
const tabs = useTemplateRef('tabs');

function navigate(event: KeyboardEvent) {
  const target = {
    ArrowLeft: (active.value + steps.length - 1) % steps.length,
    ArrowRight: (active.value + 1) % steps.length,
    Home: 0,
    End: steps.length - 1
  }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  active.value = target;
  tabs.value?.querySelectorAll('button')[target]?.focus();
}
</script>

<template>
  <div
    class="mx-auto flex w-full max-w-[clamp(420px,calc((96cqh-270px)*16/9),1180px)] flex-col items-center gap-[clamp(14px,2cqh,26px)] tracking-tight"
  >
    <div
      ref="tabs"
      role="tablist"
      aria-label="영상 제작 화면"
      class="flex w-full items-center justify-between"
      @keydown="navigate"
    >
      <template v-for="(step, index) in steps" :key="step.image">
        <span
          v-if="index"
          aria-hidden="true"
          class="mx-1 h-px flex-1 sm:mx-3"
          :class="index <= active ? 'bg-system-blue/70' : 'bg-white/15'"
        ></span>
        <button
          type="button"
          role="tab"
          :id="'demo-' + step.image"
          :aria-selected="active === index"
          aria-controls="demo-panel"
          :tabindex="active === index ? 0 : -1"
          class="flex flex-col items-center gap-1.5 rounded-lg py-1 text-xs font-semibold whitespace-nowrap text-zinc-400 transition-colors hover:text-white aria-selected:text-system-blue-contrast sm:flex-row sm:text-sm lg:text-base xl:gap-2 xl:text-lg"
          @click="active = index"
        >
          <span
            class="grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums transition-colors sm:size-7 sm:text-sm"
            :class="
              active === index
                ? 'bg-system-blue text-black'
                : index < active
                  ? 'bg-system-blue/15 text-system-blue-contrast'
                  : 'bg-white/8'
            "
            >{{ index + 1 }}</span
          >
          {{ step.name }}
        </button>
      </template>
    </div>
    <div
      class="w-full overflow-hidden rounded-xl bg-[#101013] shadow-[0_16px_44px_-16px_#000b] ring-1 ring-white/15 sm:rounded-2xl"
    >
      <div
        class="relative flex h-9 items-center justify-center bg-linear-to-b from-[#38383e] to-[#2c2c31] sm:h-10"
      >
        <div
          aria-hidden="true"
          class="absolute left-3 flex gap-1.5 sm:left-4 sm:gap-2"
        >
          <span class="size-2 rounded-full bg-[#ff5f57] sm:size-3"></span>
          <span class="size-2 rounded-full bg-[#febc2e] sm:size-3"></span>
          <span class="size-2 rounded-full bg-[#28c840] sm:size-3"></span>
        </div>
        <div
          class="flex h-6 w-[48%] items-center justify-center gap-1 rounded-md bg-black/20 text-[10px] text-zinc-200 sm:text-xs"
        >
          <LockKeyhole
            class="hidden size-3 text-zinc-400 sm:block"
          />hype.trendswhat.com
        </div>
        <div class="absolute right-1 flex sm:right-2">
          <button
            type="button"
            aria-label="이전 화면"
            :disabled="active === 0"
            class="grid size-7 place-items-center rounded-md hover:enabled:bg-white/10 disabled:opacity-30 sm:size-9"
            @click="active--"
          >
            <ChevronLeft class="size-4 sm:size-5" />
          </button>
          <button
            type="button"
            aria-label="다음 화면"
            :disabled="active === steps.length - 1"
            class="grid size-7 place-items-center rounded-md hover:enabled:bg-white/10 disabled:opacity-30 sm:size-9"
            @click="active++"
          >
            <ChevronRight class="size-4 sm:size-5" />
          </button>
        </div>
      </div>
      <div
        id="demo-panel"
        role="tabpanel"
        :aria-labelledby="'demo-' + steps[active].image"
        tabindex="0"
        class="relative aspect-video focus-visible:outline-offset-[-3px]"
      >
        <img
          v-for="(step, index) in steps"
          :key="step.image"
          :src="'/images/presentation/demo-' + step.image + '.webp'"
          :alt="step.alt"
          :aria-hidden="index !== active"
          loading="lazy"
          class="absolute inset-0 size-full motion-safe:transition-opacity motion-safe:duration-300"
          :class="
            index === active ? 'opacity-100' : 'pointer-events-none opacity-0'
          "
        />
      </div>
    </div>
    <a
      href="https://hype.trendswhat.com/"
      target="_blank"
      rel="noopener"
      class="inline-flex min-h-11 items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--color-system-blue)_80%,black)] px-6 text-base font-semibold text-white transition-colors hover:bg-blue-600"
    >
      시연 시작 <ArrowUpRight class="size-5" /><span class="sr-only"
        >새 탭에서 Hype 열기</span
      >
    </a>
  </div>
</template>
