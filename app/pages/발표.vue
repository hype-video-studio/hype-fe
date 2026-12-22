<script setup lang="ts">
definePageMeta({ showPresentationQr: true });

const sections = [
  {
    title: '기획 배경 & 목표'
  },
  {
    title: '추진 계획'
  },
  {
    title: '시장 분석'
  },
  {
    title: '개발 결과'
  },
  {
    title: '개발 환경 & 시스템 구조'
  },
  {
    title: '화면 흐름도 및 시연'
  },
  {
    title: '적용 패턴 & 핵심 알고리즘'
  },
  {
    title: '기대 효과'
  },
  {
    title: '개발 후기'
  },
  {
    title: 'AI 사용 방법'
  }
];

const presentation = useTemplateRef('presentation');
const currentTitle = ref('목차');
const isScrolled = ref(false);
let cleanup: (() => void) | undefined;

onMounted(() => {
  const page = presentation.value;
  const main = page?.closest('main');
  if (!page || !main) return;

  const slides = Array.from(page.querySelectorAll(':scope > section'));
  let boundaries: number[] = [];
  const updateHeader = () => {
    const top = main.scrollTop;
    isScrolled.value = top > 0;
    const index = boundaries.findIndex((bottom) => top < bottom);
    currentTitle.value =
      index > 0 ? (sections[index - 1]?.title ?? '') : '목차';
  };

  // Cache the scroll offset at which each slide passes the panel midpoint.
  const resizeObserver = new ResizeObserver(() => {
    const midpoint = main.getBoundingClientRect().top + main.clientHeight / 2;
    const offset = main.scrollTop - midpoint;
    boundaries = slides.map(
      (slide) => slide.getBoundingClientRect().bottom + offset
    );
    updateHeader();
  });
  resizeObserver.observe(main);
  slides.forEach((slide) => resizeObserver.observe(slide));
  main.addEventListener('scroll', updateHeader);
  cleanup = () => {
    resizeObserver.disconnect();
    main.removeEventListener('scroll', updateHeader);
  };
});

onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <div ref="presentation" data-presentation class="min-w-0 text-[#f2f4f6]">
    <h1
      v-show="currentTitle"
      class="sticky top-0 z-10 -mb-13 flex h-13 items-center justify-center px-3 text-center text-[17px] font-semibold tracking-tight text-balance transition-[background-color,backdrop-filter] duration-200 ease-out motion-reduce:transition-none"
      :class="
        isScrolled
          ? 'bg-[#17171c]/95 supports-backdrop-filter:bg-[#17171c]/45 backdrop-blur-lg backdrop-saturate-150'
          : 'bg-transparent'
      "
    >
      {{ currentTitle }}
    </h1>
    <section class="flex min-h-[100cqh] flex-col pt-16">
      <div class="flex flex-1 flex-col px-4 py-6 sm:px-5 sm:py-10">
        <ol
          aria-label="발표 목차"
          class="m-auto w-fit space-y-[clamp(8px,1.5dvh,20px)]"
        >
          <li
            v-for="({ title }, index) in sections"
            :key="title"
            class="w-fit origin-left text-[clamp(1.125rem,min(2.5vw,4vh),2.25rem)] leading-[1.35] font-semibold tracking-tight transition-transform duration-200 ease-out hover:scale-105 motion-reduce:transition-none"
          >
            <a
              :href="`#section-${index + 1}`"
              class="grid grid-cols-[2.5ch_1fr] gap-x-[0.3em] rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              <span class="text-right tabular-nums">{{ index + 1 }}.</span>
              <span>{{ title }}</span>
            </a>
          </li>
        </ol>
      </div>
    </section>
    <section
      v-for="({ title }, index) in sections"
      :key="title"
      :id="`section-${index + 1}`"
      class="flex min-h-[100cqh] flex-col justify-center border-t border-white/10 px-4 pt-22 pb-[max(24px,env(safe-area-inset-bottom))] break-keep sm:px-5 sm:pt-26 sm:pb-[max(40px,env(safe-area-inset-bottom))]"
    >
      <PresentationWorkflow v-if="index === 0" />
      <PresentationPlan v-else-if="index === 1" />
      <PresentationMarket v-else-if="index === 2" />
      <PresentationResults v-else-if="index === 3" />
      <PresentationArchitecture v-else-if="index === 4" />
      <PresentationDemo
        v-else-if="index === 5"
        :visible="currentTitle === title"
      />
      <PresentationAlgorithm v-else-if="index === 6" />
      <PresentationBenefits v-else-if="index === 7" />
      <PresentationRetrospective v-else-if="index === 8" />
      <PresentationAiReport v-else />
    </section>
    <section
      id="section-11"
      class="grid min-h-[100cqh] place-items-center px-4 text-center"
    >
      <h2
        class="text-[clamp(2.5rem,8vw,8rem)] leading-tight font-semibold tracking-tight"
      >
        감사합니다.
      </h2>
    </section>
  </div>
</template>
