<script setup lang="ts">
import { onMounted, onBeforeUnmount, shallowRef } from 'vue';
import { ChevronLeft, ChevronRight, PenLine } from '@lucide/vue';
import HypeCardLogo from './HypeCardLogo.vue';
import ReelPlayer from './ReelPlayer.vue';

defineProps<{ working: boolean }>();
defineEmits<{ sample: []; inspire: [prompt: string] }>();
const examples = [
  '경주, 바다에서 월정교까지',
  '강릉 안목해변, 파도 앞 커피 한 잔',
  '부산 흰여울길의 오후',
  '제주 성산일출봉의 첫 햇살',
  '순천만 갈대밭에 부는 바람',
  '전주 한옥마을, 처마 아래 하룻밤',
  '단양강 물길 따라 도담삼봉까지'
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
    class="mt-6 min-w-0 pb-6 sm:pl-7"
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
        v-for="(title, i) in examples"
        :key="title"
        class="group relative isolate flex h-[360px] max-w-[min(84vw,100%)] shrink-0 snap-start items-center justify-center overflow-hidden rounded-2xl bg-black p-6"
        :class="i === 2 ? 'w-60' : 'w-80'"
      >
        <HypeCardLogo />
        <ReelPlayer
          v-if="i === 0"
          :working="working"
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
            class="grid size-11 place-items-center rounded-full border border-white/25 bg-black/50 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <PenLine class="size-4" />
          </span>
        </button>
        <div
          class="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-2 bg-linear-to-t from-black/75 via-black/30 to-transparent px-4 pt-6 pb-4"
        >
          <h3 class="min-w-0 text-sm font-medium break-keep text-white">
            {{ title }}
          </h3>
          <button
            type="button"
            :disabled="working"
            :aria-label="i === 0 ? '경주 샘플 편집' : title + ' 따라하기'"
            class="pointer-events-auto ml-auto min-h-10 shrink-0 rounded-full border border-white/25 bg-black/50 px-4 py-2 text-sm text-white backdrop-blur hover:bg-white/20"
            @click="
              i === 0
                ? $emit('sample')
                : $emit(
                    'inspire',
                    '「' + title + '」라는 제목으로 여행 홍보 영상을 만들어줘'
                  )
            "
          >
            {{ i === 0 ? '샘플 편집' : '따라하기' }}
          </button>
        </div>
      </article>
    </div>
  </section>
</template>
