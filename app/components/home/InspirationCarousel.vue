<script setup lang="ts">
import { onMounted, onBeforeUnmount, shallowRef } from 'vue';
import { ChevronLeft, ChevronRight, PenLine } from '@lucide/vue';
import ReelPlayer from './ReelPlayer.vue';

const props = defineProps<{ working: boolean; sampleEditing: boolean }>();
defineEmits<{ sample: []; inspire: [prompt: string] }>();
function canEditSample(index: number) {
  return index === 0 && props.sampleEditing;
}
const examples = [
  { title: '경주, 바다에서 월정교까지', photo: 2603509 },
  { title: '강릉 안목해변, 파도 앞 커피 한 잔', photo: 127722 },
  { title: '부산 흰여울길의 오후', photo: 2684712 },
  { title: '제주 성산일출봉의 첫 햇살', photo: 126435 },
  { title: '순천만 갈대밭에 부는 바람', photo: 126730 },
  { title: '전주 한옥마을, 처마 아래 하룻밤', photo: 264284 },
  { title: '단양강 물길 따라 도담삼봉까지', photo: 125913 }
];
const track = shallowRef<HTMLElement>();
const edges = shallowRef({ start: true, end: false });
function update() {
  const el = track.value;
  if (el)
    edges.value = {
      start: el.scrollLeft < 2,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
    };
}
let observer: ResizeObserver | undefined;
onMounted(() => {
  if (!track.value) return;
  observer = new ResizeObserver(update);
  observer.observe(track.value);
  update();
});
onBeforeUnmount(() => observer?.disconnect());
function slide(direction: number) {
  const el = track.value;
  if (!el) return;
  const left = el.getBoundingClientRect().left;
  const offsets = Array.from(
    el.children,
    (child) => child.getBoundingClientRect().left - left
  );
  const offset =
    direction > 0
      ? offsets.find((x) => x > 2)
      : offsets.findLast((x) => x < -2);
  if (offset !== undefined) el.scrollBy({ left: offset });
}
</script>
<template>
  <section
    aria-labelledby="inspiration-title"
    class="mt-5 min-w-0 pb-5 sm:pl-7"
  >
    <div class="mb-4 flex items-center justify-between gap-1">
      <h2
        id="inspiration-title"
        class="text-[clamp(15px,5.25vw,24px)] tracking-tight font-normal"
      >
        아이디어가 필요하신가요?
      </h2>
      <div class="flex gap-1 sm:gap-2">
        <button
          v-for="[direction, Icon, label, disabled] in [
            [-1, ChevronLeft, '이전 예시', edges.start],
            [1, ChevronRight, '다음 예시', edges.end]
          ] as const"
          :key="label"
          type="button"
          :aria-label="label"
          :disabled="disabled"
          @click="slide(direction)"
          class="grid size-8 place-items-center rounded-full hover:bg-white/10 disabled:cursor-default disabled:text-white/25 disabled:hover:bg-transparent"
        >
          <component :is="Icon" :size="18" />
        </button>
      </div>
    </div>
    <div
      ref="track"
      @scroll.passive="update"
      class="flex snap-x snap-mandatory gap-4 overflow-x-auto motion-safe:scroll-smooth [scrollbar-width:none]"
    >
      <article
        v-for="({ title, photo }, i) in examples"
        :key="title"
        class="group relative isolate flex w-[min(84vw,310px)] shrink-0 snap-start flex-col overflow-hidden rounded-2xl bg-[#25262e] sm:w-[clamp(270px,calc((100%-3rem)/4),342px)]"
      >
        <img
          :src="`/images/inspiration/${photo}.jpg`"
          alt=""
          loading="lazy"
          decoding="async"
          class="aspect-[3/2] w-full object-cover"
        />
        <ReelPlayer
          v-if="i === 0"
          :working="working"
          :sample-editing="sampleEditing"
          @sample="$emit('sample')"
        />
        <button
          v-else
          type="button"
          :aria-label="title + ' 주제 입력'"
          :disabled="working"
          class="absolute inset-0 grid size-full place-items-center rounded-2xl focus-visible:outline-offset-[-4px]"
          @click="
            $emit(
              'inspire',
              '「' + title + '」라는 제목으로 여행 홍보 영상을 만들어줘'
            )
          "
        >
          <span
            class="absolute top-3 left-3 grid size-11 place-items-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          >
            <PenLine class="size-4" />
          </span>
        </button>
        <div
          class="pointer-events-none flex min-h-20 flex-1 items-center gap-2.5 px-3.5 py-3"
        >
          <h3
            class="min-w-0 text-[17px] leading-snug font-semibold tracking-tight text-balance break-keep text-white"
          >
            {{ title }}
          </h3>
          <button
            type="button"
            :disabled="working"
            :aria-label="
              canEditSample(i) ? '경주 샘플 편집' : title + ' 따라하기'
            "
            class="pointer-events-auto z-10 ml-auto min-h-11 shrink-0 rounded-full bg-zinc-100 px-3.5 py-2 text-[15px] font-semibold text-[#15151b] hover:bg-sky-200 focus-visible:outline-offset-2 disabled:opacity-60"
            @click="
              canEditSample(i)
                ? $emit('sample')
                : $emit(
                    'inspire',
                    '「' + title + '」라는 제목으로 여행 홍보 영상을 만들어줘'
                  )
            "
          >
            {{ canEditSample(i) ? '샘플 편집' : '따라하기' }}
          </button>
        </div>
      </article>
    </div>
    <p class="mt-2 text-[13px] text-zinc-300">
      사진 제공 · 한국관광공사
      <a
        href="/images/inspiration/credits.txt"
        target="_blank"
        rel="noopener"
        class="ml-1 underline underline-offset-4 hover:text-white"
        >공공누리 제1유형 · 출처 보기</a
      >
    </p>
  </section>
</template>
