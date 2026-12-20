<script setup lang="ts">
import { useId, computed, ref, watch, nextTick } from 'vue';
import { LoaderCircle, Plus } from '@lucide/vue';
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
// Count the add tile in the layout only. Never stretch a partial row to fill the list.
const slots = computed(
  () =>
    (props.ideas?.length ?? CARD_COUNT) +
    (canAdd.value || (!props.ideas && props.numbered) ? 1 : 0)
);
watch(
  () => props.ideas?.length,
  async (count, before) => {
    if (!props.recommend || !count || !before || count <= before) return;
    await nextTick();
    const item = list.value?.children[before];
    item?.querySelector('button')?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: 'nearest', inline: 'center' });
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
    <output
      class="mt-3 block text-[15px] break-keep text-white/65"
      :class="{ 'short:mt-1.5': numbered }"
      ><span :key="guide" class="inline-block">{{ guide }}</span
      ><span
        v-if="numbered"
        class="mt-1 block text-center text-xs tabular-nums text-white/60"
        >세로 9:16 · 30초<template v-if="ideas && recommend">
          · {{ ideas.length }} / {{ MAX_IDEAS }}개</template
        ></span
      ></output
    >
    <ul
      :aria-label="numbered ? '기획안 비교' : undefined"
      :inert="picked !== null"
      ref="list"
      :class="
        numbered
          ? [
              '-mx-4 mt-5 flex w-[calc(100%+2rem)] snap-x snap-mandatory items-start justify-center-safe gap-4 overflow-x-auto px-4 py-3 short:mt-2 [scrollbar-width:none] [--tile:min(72vw,264px)] *:aspect-[5/8] *:w-(--tile) *:shrink-0 *:snap-center',
              'lg:mx-0 lg:w-full lg:flex-wrap lg:overflow-visible lg:px-0 lg:[--tile:min(clamp(246px,24dvh_+_48px,300px),calc((100cqi_-_3rem)/4))]',
              slots === 5 || slots === 6
                ? 'lg:max-w-[calc(3*var(--tile)_+_2rem)]'
                : 'lg:max-w-[calc(4*var(--tile)_+_3rem)]'
            ]
          : '-mx-4 mt-6 flex w-[calc(100%+2rem)] snap-x snap-mandatory scroll-px-4 justify-center-safe gap-4 overflow-x-auto px-4 py-4 [scrollbar-width:none] sm:-mx-5 sm:mt-8 sm:w-[calc(100%+2.5rem)] sm:scroll-px-5 sm:px-5 md:overflow-visible'
      "
    >
      <IdeaCard
        v-for="{ index, idea } in ideaCards"
        :key="index"
        :idea="idea"
        :index="index"
        :numbered="numbered"
        :disabled="disabled || adding"
        :state="
          !picked ? 'idle' : picked.kind === idea?.kind ? 'picked' : 'passed'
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
          class="group relative grid w-full cursor-pointer place-items-center rounded-[22px] border border-dashed border-white/25 bg-[#1c1c1e] p-5 text-center transition-colors hover:border-sky-300/70 hover:bg-[#1e252e] disabled:cursor-default"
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
