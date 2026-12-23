<script setup lang="ts">
const reviews = [
  {
    name: '박미르',
    role: 'Developer',
    image: 'mireu.jpg',
    text: '직접 영상을 만들고 편집해 보며 사용자가 막히는 지점을 찾았어요.'
  },
  {
    name: 'Codex',
    role: 'AI Partner',
    image: 'tech/codex.png',
    text: 'AI가 개발자를 대체할 수 있을지는 모르겠습니다.\n하지만 이 두 개발자를 감당하려면 AI가 여러 대 필요합니다.'
  },
  {
    name: '정지혁',
    role: 'Developer',
    image: 'jihyuk.jpg',
    text: '기획부터 편집까지 한 흐름으로 잇기 위해 코드와 화면을 함께 다듬었어요.'
  }
];

const group = useTemplateRef('group');
const pending = ref(false);
let observer: IntersectionObserver | undefined;

onMounted(() => {
  if (!group.value || !window.IntersectionObserver) return;
  pending.value = true;
  observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      pending.value = false;
      observer?.disconnect();
    },
    { threshold: 0.15 }
  );
  observer.observe(group.value);
});

onUnmounted(() => observer?.disconnect());
</script>

<template>
  <div
    ref="group"
    class="mx-auto grid w-full max-w-7xl flex-1 grid-rows-[auto_auto_auto_1fr] gap-6 text-center md:grid-cols-[1fr_1.65fr_1fr] md:grid-rows-[auto_1fr] md:gap-[2vw]"
  >
    <article
      v-for="(review, index) in reviews"
      :key="review.name"
      class="@container flex min-w-0 flex-col items-center motion-safe:transition-[opacity,translate] motion-safe:duration-700 motion-safe:ease-out"
      :class="{ 'motion-safe:translate-y-4 motion-safe:opacity-0': pending }"
      :style="{ transitionDelay: pending ? '0ms' : index * 110 + 'ms' }"
    >
      <h2
        class="flex items-center gap-2 text-[clamp(1.125rem,2vw,2rem)] font-semibold tracking-tight sm:gap-3"
      >
        <img
          loading="lazy"
          :src="'/images/presentation/' + review.image"
          alt=""
          class="size-[calc(clamp(4rem,min(12vw,16cqh),9rem)/3)]"
          :class="
            review.name === 'Codex'
              ? 'object-contain'
              : 'rounded-full object-cover object-[center_15%]'
          "
        />
        {{ review.name }}
      </h2>
      <p class="mt-1 text-sm font-medium text-white/55 md:text-base">
        {{ review.role }}
      </p>
      <p
        class="mt-2 whitespace-pre-line leading-normal tracking-tight text-balance text-white/85 md:mt-6 md:leading-[1.65]"
        :class="
          review.name === 'Codex'
            ? 'text-[clamp(0.71875rem,4.1cqw,clamp(1rem,1.5vw,1.375rem))]'
            : 'text-base md:text-[clamp(1rem,1.5vw,1.375rem)]'
        "
      >
        {{ review.text }}
      </p>
    </article>
    <PresentationScrollingText
      label="Codex의 Hype 프로젝트 개발 후기"
      :speed="31.5"
      class="col-span-full min-h-[32cqh] [--fade:8%]"
    >
      <PresentationCodexReview />
    </PresentationScrollingText>
  </div>
</template>
