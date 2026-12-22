<script setup lang="ts">
definePageMeta({ showPresentationQr: true });

const sections = [
  {
    title: '기획 배경 & 목표'
  },
  {
    title: '추진 계획',
    body: '먼저 사용자가 주제를 입력하고 영상의 방향을 선택하는 과정을 설계합니다. 다음 단계에서는 선택한 아이디어를 장면별로 나누고, 마지막으로 편집 화면에서 자막과 장면 순서를 바꾸며 결과를 확인합니다.'
  },
  {
    title: '시장 분석',
    body: '비교 기준은 처음 영상을 만드는 사람이 초안을 완성하기까지 직접 결정해야 하는 항목의 수입니다. 같은 신메뉴 사진으로 템플릿 기반 편집 도구와 AI 영상 제작 도구를 사용해 보고, 각각 어느 단계에서 시간이 오래 걸리는지 살펴봅니다.'
  },
  {
    title: '개발 결과',
    body: '예시 결과물은 딸기 라테를 소개하는 15초 영상입니다. 첫 장면에서는 잔에 딸기를 담고, 다음 장면에서는 우유를 붓는 모습을 보여 줍니다. 마지막에는 완성된 음료와 함께 판매 기간을 자막으로 안내합니다.'
  },
  {
    title: '개발 환경 & 시스템 구조',
    body: 'Nuxt와 Vue로 만든 화면에서 사용자가 영상 주제와 편집 내용을 입력합니다. Nuxt 서버는 요청에 필요한 세션 정보를 전달하고, Spring 백엔드는 사용자 인증과 영상 제작을 담당합니다.'
  },
  {
    title: '화면 흐름도 및 시연',
    body: '시작 화면에 “봄 한정 딸기 라테 홍보 영상”을 입력해 보겠습니다. 제안된 아이디어 중 제조 과정을 강조하는 구성을 선택한 뒤, 편집 화면에서 마지막 자막을 “4월까지만 만나요”로 바꿔 보겠습니다.'
  },
  {
    title: '적용 패턴 & 핵심 알고리즘',
    body: '장면의 재생 시간을 계산하는 간단한 예를 보겠습니다. 세 장면의 길이가 각각 3초, 7초, 5초라면 마지막 장면은 10초에 시작합니다. 앞 장면의 길이를 바꾸면 그 뒤에 오는 장면의 시작 시점도 다시 계산합니다.'
  },
  {
    title: '기대 효과',
    body: '카페 운영자는 같은 사진으로 제조 과정을 강조한 영상과 시즌 한정 판매를 강조한 영상을 비교할 수 있습니다. 실제로 준비 시간이 얼마나 줄어드는지는 주제 입력부터 첫 초안 완성까지 걸린 시간으로 확인할 수 있습니다.'
  },
  {
    title: '개발 후기',
    body: '시연을 준비하면서 가장 고민한 부분은 아이디어 선택 화면이었습니다. 제목만으로는 두 영상의 차이를 예상하기 어려웠습니다. 첫 장면과 핵심 문구를 함께 보여 주면 사용자가 어떤 구성을 원하는지 판단하기 쉬워집니다.'
  },
  {
    title: 'AI 사용 보고서',
    body: 'AI 활용 예시로 홍보 문구를 작성하는 과정을 소개합니다. 제품명과 판매 기간을 입력해 짧은 문구 세 가지를 제안받고, 실제 판매 조건과 일치하는지 검토합니다. 마지막으로 화면에 표시되는 시간에 맞춰 문장을 다듬습니다.'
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

  const slides = Array.from(page.querySelectorAll('section'));
  const updateHeader = () => {
    isScrolled.value = main.scrollTop > 0;
    const midpoint = main.getBoundingClientRect().top + main.clientHeight / 2;
    const index = slides.findIndex(
      (slide) => slide.getBoundingClientRect().bottom > midpoint
    );
    currentTitle.value = sections[index - 1]?.title ?? '목차';
  };

  const resizeObserver = new ResizeObserver(updateHeader);
  resizeObserver.observe(main);
  main.addEventListener('scroll', updateHeader);
  updateHeader();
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
      class="sticky top-0 z-10 -mb-13 flex h-13 items-center justify-center px-3 text-center text-[17px] font-semibold tracking-tight text-balance transition-[background-color,backdrop-filter] duration-200 ease-out motion-reduce:transition-none"
      :class="
        isScrolled
          ? 'bg-[#17171c]/95 supports-backdrop-filter:bg-[#17171c]/65 backdrop-blur-xl backdrop-saturate-150'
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
              class="block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              {{ index + 1 }}.&nbsp;{{ title }}
            </a>
          </li>
        </ol>
      </div>
    </section>
    <section
      v-for="({ title, body }, index) in sections"
      :key="title"
      :id="`section-${index + 1}`"
      class="flex min-h-[100cqh] flex-col justify-center border-t border-white/10 px-4 pt-22 pb-[max(24px,env(safe-area-inset-bottom))] break-keep sm:px-5 sm:pt-26 sm:pb-[max(40px,env(safe-area-inset-bottom))]"
    >
      <PresentationWorkflow v-if="index === 0" />
      <div v-else class="mx-auto w-full max-w-3xl">
        <h2
          class="text-2xl leading-snug font-semibold tracking-tight sm:text-4xl"
        >
          {{ index + 1 }}.&nbsp;{{ title }}
        </h2>
        <p
          class="mt-6 text-lg leading-relaxed text-white/75 sm:mt-8 sm:text-2xl sm:leading-relaxed"
        >
          {{ body }}
        </p>
      </div>
    </section>
  </div>
</template>
