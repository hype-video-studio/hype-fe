<script setup lang="ts">
import { ChevronLeft, ChevronRight, LockKeyhole } from '@lucide/vue';

const props = defineProps<{ visible: boolean }>();

const steps = [
  {
    name: '홈',
    image: 'home',
    caption: '홈에서 만들고 싶은 영상을 한 문장으로 설명합니다.',
    alt: '홈에서 SSAFY 홍보 영상의 주제를 요청하는 화면'
  },
  {
    name: 'AI 채팅',
    image: 'chat',
    caption: 'AI가 제안한 기획안 중에서 교육생의 하루를 고릅니다.',
    alt: 'AI와 대화해 교육생의 하루를 다룬 기획안을 선택하는 화면'
  },
  {
    name: '영상 생성',
    image: 'generate',
    caption: '두 장면을 재생해 보고 영상에 어울리는 소리를 고릅니다.',
    alt: '생성된 두 장면을 나란히 재생하며 확인하는 화면'
  },
  {
    name: '편집',
    image: 'editor',
    caption: '타임라인에서 장면의 길이와 자막이 나오는 시점을 조정합니다.',
    alt: '편집기에서 장면과 자막을 타임라인에 맞추는 화면'
  },
  {
    name: '내보내기',
    image: 'export',
    caption:
      '파일로 저장하려면 해상도와 자막 설정을 확인하고 MP4를 내보냅니다.',
    alt: '내보내기 전에 해상도와 자막 설정을 확인하는 화면'
  },
  {
    name: 'YouTube',
    image: 'youtube',
    caption:
      '채널을 연결하고 AI가 제안한 제목과 설명을 다듬습니다. 공개 범위를 정한 뒤 쇼츠 업로드를 승인합니다.',
    alt: 'YouTube 쇼츠 업로드 제안에서 연결한 채널과 영상 정보, 비공개 설정을 확인하는 화면'
  }
];
const active = ref(0);
const tabs = useTemplateRef('tabs');

watch(
  [() => props.visible, active],
  ([visible, index], _, onCleanup) => {
    if (!visible) return;
    const timer = setTimeout(() => {
      active.value = (index + 1) % steps.length;
    }, 4000);
    onCleanup(() => clearTimeout(timer));
  },
  { immediate: true }
);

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
    class="@container mx-auto flex w-full max-w-[clamp(420px,calc((96cqh-320px)*16/9),1180px)] flex-col items-center gap-[clamp(14px,2cqh,26px)] tracking-tight"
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
          class="mx-0.5 h-px flex-1 @md:mx-2 @3xl:mx-3"
          :class="index <= active ? 'bg-system-blue/70' : 'bg-white/15'"
        ></span>
        <button
          type="button"
          role="tab"
          :id="'demo-' + step.image"
          :aria-selected="active === index"
          aria-controls="demo-panel"
          :tabindex="active === index ? 0 : -1"
          class="flex flex-col items-center gap-1.5 rounded-lg py-1 text-xs font-semibold whitespace-nowrap text-zinc-400 transition-colors hover:text-white aria-selected:text-system-blue-contrast @sm:text-sm @xl:text-base @2xl:flex-row @3xl:gap-2 @3xl:text-lg"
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
        aria-describedby="demo-caption"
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
    <p
      id="demo-caption"
      class="min-h-[3lh] text-center text-sm leading-relaxed text-balance text-zinc-300 sm:min-h-[2lh] sm:text-base xl:text-lg"
    >
      {{ steps[active].caption }}
    </p>
  </div>
</template>
