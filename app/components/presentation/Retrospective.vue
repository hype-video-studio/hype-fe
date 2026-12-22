<script setup lang="ts">
const reviews = [
  {
    name: '박미르',
    role: 'Developer',
    image: 'mireu.jpg',
    text: '편집하다 창을 닫아도 작업이 그대로 남아 있는 걸 보고 안심했어요. 직접 써 보니 저장이 왜 중요한지 알겠더라고요.'
  },
  {
    name: 'Codex',
    role: 'AI Partner',
    image: 'tech/openai.svg',
    text: '미르와 지혁이 “한 번만 더”라고 할 때마다 제가 쓴 코드는 늘었고, 사용자가 누를 버튼은 하나씩 줄었어요.'
  },
  {
    name: '정지혁',
    role: 'Developer',
    image: 'jihyuk.jpg',
    text: '제목만 보고는 어떤 영상을 고를지 저도 망설였어요. 첫 장면을 나란히 보여 주니 긴 설명이 필요 없었어요.'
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
    class="mx-auto grid w-full max-w-7xl gap-6 text-center md:grid-cols-3 md:gap-[3vw]"
  >
    <article
      v-for="(review, index) in reviews"
      :key="review.name"
      class="flex flex-col items-center motion-safe:transition-[opacity,translate] motion-safe:duration-700 motion-safe:ease-out"
      :class="{ 'motion-safe:translate-y-4 motion-safe:opacity-0': pending }"
      :style="{ transitionDelay: pending ? '0ms' : index * 110 + 'ms' }"
    >
      <img
        loading="lazy"
        :src="'/images/presentation/' + review.image"
        alt=""
        class="size-[calc(4rem/3)] rounded-full md:size-[calc(clamp(8rem,min(15vw,24cqh),14rem)/3)]"
        :class="{
          'bg-black p-[calc(1rem/3)] object-contain md:p-[calc(clamp(2rem,min(3.75vw,6cqh),3.5rem)/3)]':
            review.name === 'Codex',
          'object-cover object-[center_15%]': review.name !== 'Codex'
        }"
      />
      <h2
        class="mt-2 text-xl font-semibold tracking-tight md:mt-7 md:text-[clamp(1.5rem,2.4vw,2.25rem)]"
      >
        {{ review.name }}
      </h2>
      <p class="mt-1 text-sm font-medium text-white/55 md:text-base">
        {{ review.role }}
      </p>
      <p
        class="mt-2 max-w-[19em] text-base leading-normal md:leading-[1.65] tracking-tight text-balance text-white/85 md:mt-6 md:text-[clamp(1rem,1.5vw,1.375rem)]"
      >
        {{ review.text }}
      </p>
    </article>
  </div>
</template>
