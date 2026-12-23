<script setup lang="ts">
import {
  useId,
  computed,
  ref,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount
} from 'vue';
import { ChevronLeft, ChevronRight, LoaderCircle, Plus } from '@lucide/vue';
import { MAX_IDEAS } from '#shared/types/idea';
import type { Idea } from '#shared/types/idea';
import IdeaCard from './IdeaCard.vue';
const CARD_COUNT = 3;
type IdeaChooserProps = {
  prompt: string;
  numbered?: boolean;
  disabled?: boolean;
  recommend?: boolean;
  adding?: boolean;
  /** Null while ideas are still being discovered. */
  ideas: Idea[] | null;
  picked: Idea | null;
};
const props = defineProps<IdeaChooserProps>();
const headingId = useId();
const listId = useId();
const guide = computed(() =>
  !props.ideas
    ? '아이디어를 준비하고 있어요'
    : props.picked
      ? '이 아이디어로 제작을 시작할게요'
      : '마음에 드는 아이디어를 선택하세요'
);
const ideaCards = computed(() =>
  Array.from({ length: props.ideas?.length ?? CARD_COUNT }).map((_, index) => {
    const idea = props.ideas?.[index];
    return { index, idea };
  })
);
const emit = defineEmits<{ pick: [idea: Idea]; more: [] }>();
const list = ref<HTMLUListElement>();
const canAdd = computed(
  () => props.recommend && !!props.ideas && props.ideas.length < MAX_IDEAS
);
const atStart = ref(true);
const atEnd = ref(true);
function updateEdges() {
  const row = list.value;
  if (!props.numbered || !row) return;
  atStart.value = row.scrollLeft < 2;
  atEnd.value = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
}
let observer: ResizeObserver | undefined;
onMounted(() => {
  if (!props.numbered || !list.value) return;
  observer = new ResizeObserver(updateEdges);
  observer.observe(list.value);
  if (list.value.firstElementChild)
    observer.observe(list.value.firstElementChild);
  updateEdges();
});
onBeforeUnmount(() => observer?.disconnect());

function slide(direction: number) {
  const row = list.value;
  if (!row || row.children.length < 2) return;
  const step =
    row.children[1].getBoundingClientRect().left -
    row.children[0].getBoundingClientRect().left;
  row.scrollBy({ left: step * direction });
}

watch(
  () => props.ideas?.length,
  async (count, before) => {
    if (!props.numbered) return;
    await nextTick();
    const row = list.value;
    if (!row) return;
    if (count && before && count > before) {
      const item = row.children[before];
      item.querySelector('button')?.focus({ preventScroll: true });
      // Only move the row. Center the new card if showing + would push it out of view.
      const box = item.getBoundingClientRect();
      const start =
        row.scrollLeft + box.left - row.getBoundingClientRect().left;
      const end = row.scrollWidth - row.clientWidth;
      row.scrollLeft =
        start < end ? start - (row.clientWidth - box.width) / 2 : end;
    }
    updateEdges();
  }
);
</script>
<template>
  <section
    :aria-labelledby="headingId"
    :aria-busy="!ideas"
    class="flex flex-col items-center pt-2 pb-4 transition-opacity duration-300 ease-in sm:pt-4"
    :class="{
      '@container short:py-0': numbered,
      'opacity-0 delay-350': picked
    }"
  >
    <div class="flex max-w-full items-center justify-center gap-1 px-1 sm:px-6">
      <h1
        tabindex="-1"
        :id="headingId"
        class="line-clamp-3 min-w-0 max-w-2xl text-center text-[22px] leading-snug font-medium tracking-tight text-balance whitespace-pre-wrap break-keep wrap-anywhere text-slate-100 outline-none sm:text-[26px]"
      >
        {{ prompt }}
      </h1>
      <slot name="topicAction" />
    </div>
    <div
      class="mt-3"
      :class="{
        'relative w-[calc(100%+2rem)] max-w-[344px] px-10 short:mt-1.5':
          numbered
      }"
    >
      <output
        class="block text-center text-[15px] text-balance break-keep text-white/65"
        :class="{ 'max-[360px]:text-sm': numbered }"
        ><span :key="guide" class="inline-block">{{ guide }}</span
        ><span
          v-if="numbered"
          class="mt-1 block text-center text-xs tabular-nums text-white/60"
          >세로 9:16 · 30초<template v-if="ideas && recommend">
            · {{ ideas.length }} / {{ MAX_IDEAS }}개</template
          ></span
        ></output
      >
      <template v-if="numbered">
        <button
          v-for="[direction, Icon, label, hidden] in [
            [-1, ChevronLeft, '이전 기획안 보기', atStart],
            [1, ChevronRight, '다음 기획안 보기', atEnd]
          ] as const"
          :key="label"
          v-show="!hidden"
          type="button"
          :aria-label="label"
          :aria-controls="listId"
          class="absolute top-1/2 z-20 grid size-9 sm:size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/20 bg-[#191b22]/95 text-white shadow-lg hover:bg-[#333845] focus-visible:outline-offset-2"
          :class="direction < 0 ? 'left-0' : 'right-0'"
          @click="slide(direction)"
        >
          <component :is="Icon" :size="21" aria-hidden="true" />
        </button>
      </template>
    </div>
    <ul
      :id="listId"
      @scroll.passive="updateEdges"
      :aria-label="numbered ? '기획안 비교' : undefined"
      :inert="picked !== null"
      ref="list"
      :class="
        numbered
          ? [
              '-mx-4 mt-5 flex w-[calc(100%+2rem)] snap-x snap-mandatory flex-nowrap scroll-px-4 items-start justify-center-safe gap-4 overflow-x-auto px-4 py-3 short:mt-2 [scrollbar-width:none] [--tile:min(72vw,264px)] *:aspect-[5/8] *:w-(--tile) *:shrink-0 *:snap-center',
              'lg:[--tile:min(clamp(246px,24dvh_+_48px,300px),calc((100cqi_-_3rem)/4))] lg:*:snap-start'
            ]
          : '-mx-4 mt-6 grid auto-cols-[min(72vw,264px)] grid-flow-col grid-rows-[auto_auto_auto_1fr_auto] w-[calc(100%+2rem)] snap-x snap-mandatory scroll-px-4 justify-center-safe gap-x-4 overflow-x-auto px-4 py-4 [scrollbar-width:none] sm:-mx-5 sm:mt-8 sm:w-[calc(100%+2.5rem)] sm:scroll-px-5 sm:px-5 md:auto-cols-[minmax(0,264px)] md:overflow-visible'
      "
    >
      <IdeaCard
        v-for="{ index, idea } in ideaCards"
        :key="idea?.id ?? index"
        :idea="idea"
        :index="index"
        :numbered="numbered"
        :disabled="disabled || adding"
        :state="
          !picked ? 'idle' : picked.id === idea?.id ? 'picked' : 'passed'
        "
        @pick="emit('pick', $event)"
      />
      <li v-if="canAdd || (!ideas && numbered)" class="flex min-w-0">
        <button
          v-if="canAdd"
          type="button"
          :disabled="disabled || adding"
          :aria-busy="adding"
          aria-label="다른 주제 추천"
          class="group relative grid w-full cursor-pointer place-items-center rounded-[22px] border border-dashed border-white/25 bg-[#1c1c1e] p-5 text-center transition-colors hover:border-system-blue/70 hover:bg-[#1e252e] disabled:cursor-default"
          @click="emit('more')"
        >
          <span
            class="grid size-16 place-items-center rounded-full bg-[#0091ff]/15 text-[#75c5ff] transition-colors group-hover:bg-[#0091ff] group-hover:text-white"
          >
            <LoaderCircle
              v-if="adding"
              :size="28"
              aria-hidden="true"
              class="motion-safe:animate-spin"
            />
            <Plus v-else :size="32" aria-hidden="true" />
          </span>
          <span
            class="absolute inset-x-2 top-[calc(50%+3rem)] flex flex-col items-center gap-2 break-keep"
            ><span role="status" class="text-lg font-semibold text-slate-100">{{
              adding ? '새 주제를 찾고 있어요' : '다른 주제 추천'
            }}</span>
            <span class="text-sm text-slate-300">{{
              adding ? '기존 기획안은 그대로 남아요' : '한 번에 1개 · 최대 8개'
            }}</span></span
          >
        </button>
        <div
          v-else
          aria-hidden="true"
          class="w-full rounded-[22px] border border-dashed border-white/15 bg-white/[0.02]"
        />
      </li>
    </ul>
  </section>
</template>
