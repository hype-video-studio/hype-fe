<script setup lang="ts">
import { useId, computed } from 'vue';
import type { Idea } from '#shared/types/idea';
import IdeaCard from './IdeaCard.vue';
const CARD_COUNT = 3;
type IdeaChooserProps = {
  prompt: string;
  numbered?: boolean;
  disabled?: boolean;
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
const emit = defineEmits<{ pick: [idea: Idea] }>();
</script>
<template>
  <section
    :aria-labelledby="headingId"
    :aria-busy="!ideas"
    class="flex flex-col items-center pt-2 pb-4 transition-opacity duration-300 ease-in sm:pt-4"
    :class="{ 'short:py-0': numbered, 'opacity-0 delay-350': picked }"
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
        >세로 9:16 · 30초</span
      ></output
    >
    <ul
      :aria-label="numbered ? '기획안 비교' : undefined"
      :inert="picked !== null"
      class="-mx-4 mt-6 flex w-[calc(100%+2rem)] snap-x snap-mandatory scroll-px-4 justify-center-safe gap-4 overflow-x-auto px-4 py-4 [scrollbar-width:none] sm:-mx-5 sm:mt-8 sm:w-[calc(100%+2.5rem)] sm:scroll-px-5 sm:px-5 md:overflow-visible"
      :class="{ 'short:mt-2 short:py-3': numbered }"
    >
      <IdeaCard
        v-for="{ index, idea } in ideaCards"
        :key="index"
        :idea="idea"
        :index="index"
        :numbered="numbered"
        :disabled="disabled"
        :state="
          !picked ? 'idle' : picked.kind === idea?.kind ? 'picked' : 'passed'
        "
        @pick="emit('pick', $event)"
      />
    </ul>
  </section>
</template>
