<script setup lang="ts">
const metrics = [
  { value: 0, unit: '개', label: '직접 올린 촬영 자료' },
  { value: 3, unit: '회', label: '직접 쓴 기획 메시지' },
  { value: 30, unit: '초', label: '음악 포함 영상 길이' }
];

const projects = [
  { title: '청계천의 밤', seconds: 175 },
  { title: 'SSAFY 교육생의 하루', seconds: 221 }
];

const benefits = [
  // Raymond Petrik, Unsplash · https://unsplash.com/photos/rCzsIG76fz0
  {
    title: '소상공인',
    text: '별도 촬영 없이 신메뉴 소개하기',
    image: 'cafe',
    position: 'object-[50%_72%]'
  },
  {
    title: '콘텐츠 크리에이터',
    text: '여행 예고편을 편집해 YouTube 쇼츠로 올리기',
    image: 'cheonggye-benefit',
    position: 'object-[50%_44%]'
  },
  {
    title: '교육·공공기관',
    text: '교육생의 하루를 담은 영상으로 모집 홍보하기',
    image: 'ssafy-benefit',
    position: 'object-[50%_35%]'
  }
];

const panel = useTemplateRef('panel');
const progress = ref(1);
let observer: IntersectionObserver | undefined;
let frame = 0;

onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  progress.value = 0;
  observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.intersectionRatio < 0.25) return;
      observer?.disconnect();
      const start = performance.now();
      function animate(now: number) {
        const elapsed = Math.min(1, Math.max(0, (now - start) / 950));
        progress.value = 1 - (1 - elapsed) ** 3;
        if (elapsed < 1) frame = requestAnimationFrame(animate);
      }
      frame = requestAnimationFrame(animate);
    },
    { threshold: 0.25 }
  );
  observer.observe(panel.value!);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div
    ref="panel"
    class="mx-auto w-full max-w-[1280px] text-center tracking-tight"
  >
    <h2
      class="text-2xl leading-tight font-bold text-balance sm:text-3xl lg:text-4xl"
    >
      촬영 없이, <span class="text-system-blue">대화로 완성한 홍보 영상</span>
    </h2>
    <dl
      class="mx-auto my-[clamp(20px,4cqh,52px)] grid max-w-5xl grid-cols-3 divide-x divide-white/10"
    >
      <div
        v-for="metric in metrics"
        :key="metric.label"
        class="flex flex-col-reverse items-center justify-end gap-2 px-1"
      >
        <dt class="text-xs font-medium text-zinc-300 sm:text-base xl:text-lg">
          {{ metric.label }}
        </dt>
        <dd class="font-bold text-system-blue-contrast">
          <span
            class="text-[clamp(38px,min(7vw,10cqh),96px)] leading-none tracking-tighter tabular-nums"
            >{{ Math.round(metric.value * progress) }}</span
          >
          <span class="ml-1 text-lg sm:text-2xl xl:text-3xl">{{
            metric.unit
          }}</span>
        </dd>
      </div>
    </dl>
    <figure class="mx-auto max-w-3xl">
      <figcaption class="mb-3 text-base font-semibold text-zinc-200">
        영상별 생성 시간
      </figcaption>
      <div
        v-for="{ title, seconds } in projects"
        :key="title"
        class="mt-1.5 grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-x-3 text-left text-sm sm:grid-cols-[10rem_1fr_5.5rem] sm:text-base"
      >
        <span>{{ title }}</span>
        <div
          class="col-span-2 mt-1 h-2 overflow-hidden rounded-full bg-white/10 sm:col-span-1 sm:mt-0"
        >
          <div
            class="h-full origin-left rounded-full bg-linear-to-r from-blue-600 to-system-blue-contrast"
            :style="{
              transform: 'scaleX(' + (seconds / 240) * progress + ')'
            }"
          ></div>
        </div>
        <span
          class="col-start-2 row-start-1 text-right font-semibold tabular-nums sm:col-start-3"
          >{{ Math.floor(seconds / 60) }}분 {{ seconds % 60 }}초</span
        >
      </div>
    </figure>
    <ul
      class="mt-[clamp(20px,4cqh,56px)] grid gap-4 text-left md:grid-cols-3 lg:gap-6"
    >
      <li
        v-for="item in benefits"
        :key="item.title"
        class="relative isolate flex h-[clamp(168px,28cqh,320px)] flex-col justify-end overflow-hidden rounded-2xl bg-black p-5 lg:p-6"
      >
        <img
          :src="'/images/presentation/' + item.image + '.webp'"
          :class="item.position"
          class="absolute inset-0 -z-20 size-full object-cover"
          loading="lazy"
          alt=""
        />
        <div
          class="absolute inset-0 -z-10 bg-linear-to-t from-black/95 via-black/45 via-42% to-transparent"
        ></div>
        <h3 class="text-lg font-bold text-white lg:text-xl xl:text-2xl">
          {{ item.title }}
        </h3>
        <p
          class="mt-1 text-sm leading-snug text-balance text-zinc-100 xl:text-base"
        >
          {{ item.text }}
        </p>
      </li>
    </ul>
  </div>
</template>
