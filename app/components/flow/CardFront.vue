<script setup lang="ts">
import { useId, type CSSProperties, computed } from 'vue';
import { getIdeaLyrics } from '~/utils/ideaLyrics';
import { IDEA_KIND_META } from '~/utils/ideaKinds';
import type { Idea } from '#shared/types/idea';
const TILT_DEG = 8;
const TILT_PROPERTIES = ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y'];
const props = defineProps<{
  idea: Idea;
  number?: number;
  picked: boolean;
  disabled?: boolean;
}>();
const lyricsId = useId();
const kindId = useId();
const titleId = useId();
const hookId = useId();
const actionId = useId();
const lyrics = computed(() => getIdeaLyrics(props.idea));
const Icon = computed(() => IDEA_KIND_META[props.idea.kind].Icon);
const stroke = computed(() => IDEA_KIND_META[props.idea.kind].stroke);
const chipClass = computed(() => IDEA_KIND_META[props.idea.kind].chipClass);
function tilt(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return;
  const card = event.currentTarget as HTMLElement;
  const { left, top, width, height } = card.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (event.clientX - left) / width));
  const y = Math.min(1, Math.max(0, (event.clientY - top) / height));
  card.style.setProperty('--tilt-x', `${(0.5 - y) * TILT_DEG}deg`);
  card.style.setProperty('--tilt-y', `${(x - 0.5) * TILT_DEG}deg`);
  card.style.setProperty('--glare-x', `${x * 100}%`);
  card.style.setProperty('--glare-y', `${y * 100}%`);
}
function resetTilt(card: HTMLElement | null) {
  if (!card) return;
  for (const property of TILT_PROPERTIES) {
    card.style.removeProperty(property);
  }
}
const emit = defineEmits<{ pick: [idea: Idea] }>();
</script>
<template>
  <div
    @pointermove="tilt"
    @pointerleave="(event) => resetTilt(event.currentTarget as HTMLElement)"
    :style="{ '--kind': stroke } as CSSProperties"
    class="group/card relative flex min-w-0 cursor-pointer flex-col rounded-[22px] text-center perspective-distant backface-hidden [grid-area:1/1] self-stretch"
  >
    <span
      :class="`pointer-events-none relative flex flex-1 flex-col overflow-clip rounded-[22px] bg-[#1c1c1e] p-2.5 ring-1 transition-[box-shadow,transform,translate,scale] duration-300 ease-out motion-safe:group-active/card:scale-[0.98] motion-safe:[transform:rotateX(var(--tilt-x,0deg))_rotateY(var(--tilt-y,0deg))] ${
        picked
          ? 'shadow-[0_28px_80px_-28px_var(--kind)] ring-(--kind)/80'
          : 'ring-white/[0.08] group-hover/card:shadow-[0_24px_64px_-32px_var(--kind)] group-hover/card:ring-(--kind)/45 motion-safe:group-hover/card:-translate-y-1.5'
      }`"
      aria-hidden="true"
      ><span
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_var(--glare-x,50%)_var(--glare-y,0%),rgb(255_255_255/0.09),transparent_60%)] opacity-0 transition-opacity duration-300 motion-safe:group-hover/card:opacity-100"
      /><span
        class="flex flex-1 flex-col px-2 pt-4 pb-1.5 2xl:px-4 2xl:pt-6 2xl:pb-3"
        ><span
          :id="kindId"
          :class="`inline-flex w-fit self-center items-center gap-1.5 rounded-full px-2 py-0.5 max-w-full text-xs font-medium xl:text-sm ${chipClass}`"
          ><component :is="Icon" aria-hidden="true" class="size-3" />{{
            idea.topic ?? idea.title
          }}</span
        ><span
          :id="titleId"
          class="mt-3 text-lg xl:text-xl 2xl:text-2xl leading-snug font-semibold text-pretty break-keep text-white"
          >{{ idea.title }}</span
        ><span
          :id="hookId"
          class="mt-2 text-sm 2xl:text-base leading-relaxed text-pretty break-keep text-white/70"
          >{{
            number && idea.itinerary?.length
              ? idea.itinerary.join(' → ') +
                (idea.treatment?.sequence?.length ? ' · 4컷' : '')
              : idea.hook
          }}</span
        ><span
          v-if="number && idea.treatment"
          :id="lyricsId"
          class="mt-4 flex flex-col gap-2 border-t border-white/10 pt-3 text-left text-sm 2xl:text-base leading-relaxed break-keep text-white/85"
        >
          <span class="text-[13px] 2xl:text-sm font-semibold text-white/70"
            >첫 3초 · {{ idea.treatment.style }}</span
          >
          <span>{{ idea.hook }}</span>
          <span>{{ idea.treatment.transition }}</span> </span
        ><span
          v-else
          :id="lyricsId"
          class="mt-4 flex flex-col gap-2 border-t border-white/10 pt-3 text-left"
          ><span class="text-xs font-semibold text-white/60"
            >30초 가사 · <span>{{ lyrics.title }}</span></span
          ><span
            v-for="(line, index) in lyrics.lines"
            :key="index"
            class="text-[13px] leading-relaxed whitespace-pre-line break-keep wrap-anywhere text-white/85"
            >{{ line }}</span
          ></span
        ><span class="-mx-4.5 mt-auto flex justify-center pt-5"
          ><span
            :id="actionId"
            class="inline-flex min-h-11 w-1/2 items-center justify-center 2xl:text-base rounded-full bg-[#0091ff] px-2 py-2 text-sm font-semibold text-zinc-950 transition-colors group-hover/card:bg-[#269fff] group-active/card:bg-[#007edb]"
            >{{ picked ? '선택했어요' : number ? '선택' : '선택하기' }}</span
          ></span
        ></span
      ></span
    >
    <button
      type="button"
      :disabled="disabled"
      :aria-labelledby="number ? actionId : `${actionId} ${kindId} ${titleId}`"
      :aria-describedby="`${titleId} ${kindId} ${hookId} ${lyricsId}`"
      class="absolute inset-0 z-20 cursor-pointer rounded-[22px] disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--kind)"
      @click="
        (event) => {
          resetTilt((event.currentTarget as HTMLElement).parentElement);
          emit('pick', idea);
        }
      "
    />
  </div>
</template>
