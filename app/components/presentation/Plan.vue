<script setup lang="ts">
const steps: {
  title: string;
  detail: string;
  device: 'phone' | 'laptop';
  screenshot: string;
}[] = [
  {
    title: '주제 선정',
    detail: 'AI와 대화하며 주제 찾기',
    screenshot: '/images/presentation/topic.webp',
    device: 'phone'
  },
  {
    title: '기획 구체화',
    detail: '아이디어와 장면 구성 선택',
    screenshot: '/images/presentation/planning.webp',
    device: 'laptop'
  },
  {
    title: '소재 생성',
    detail: '이미지·음성·음악 만들기',
    screenshot: '/images/presentation/assets.webp',
    device: 'phone'
  },
  {
    title: '영상 편집',
    detail: '장면 순서와 자막 다듬기',
    screenshot: '/images/presentation/editing.webp',
    device: 'laptop'
  },
  {
    title: '영상 완성',
    detail: '최종 영상 확인 및 저장',
    screenshot: '/images/presentation/result.webp',
    device: 'phone'
  }
];

const plan = useTemplateRef('plan');
const loadScreens = ref(false);
let observer: IntersectionObserver | undefined;

onMounted(() => {
  observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      loadScreens.value = true;
      observer?.disconnect();
    },
    { rootMargin: '480px 0px' }
  );
  observer.observe(plan.value!);
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div
    ref="plan"
    class="mx-auto w-full max-w-[1560px] text-center tracking-tight"
  >
    <h2
      class="text-2xl leading-tight font-bold text-balance sm:text-3xl lg:text-4xl"
    >
      아이디어가 <span class="text-system-blue">한 편의 영상</span>이 되기까지
    </h2>
    <ol
      aria-label="영상 제작 5단계"
      class="mt-[clamp(28px,7cqh,88px)] flex snap-x snap-mandatory overflow-x-auto pb-4 [scrollbar-color:#45454d_transparent] [scrollbar-width:thin] lg:grid lg:grid-cols-5"
    >
      <li
        v-for="(step, index) in steps"
        :key="step.title"
        class="group w-[min(70%,244px)] shrink-0 snap-center max-sm:first:ml-[15%] max-sm:last:mr-[15%] lg:w-auto"
      >
        <PresentationDeviceFrame
          :device="step.device"
          :screenshot="loadScreens ? step.screenshot : undefined"
        />
        <div
          class="my-4 flex items-center gap-3 text-base font-semibold tracking-wide text-system-blue tabular-nums xl:text-lg"
        >
          <span class="h-px flex-1 bg-white/20 group-first:invisible"></span>
          0{{ index + 1 }}
          <span
            class="relative h-px flex-1 bg-white/20 after:absolute after:top-1/2 after:right-0 after:size-1.5 after:-translate-y-1/2 after:rotate-45 after:border-t after:border-r after:border-white/50 group-last:invisible group-last:after:hidden"
          ></span>
        </div>
        <h3 class="text-xl font-semibold xl:text-2xl">{{ step.title }}</h3>
        <p class="mt-2 text-sm text-zinc-400 xl:text-base">{{ step.detail }}</p>
      </li>
    </ol>
  </div>
</template>
