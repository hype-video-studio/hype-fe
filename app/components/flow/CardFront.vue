<script setup lang="ts">
import { useId, type CSSProperties, computed } from 'vue';
import { getIdeaLyrics } from '~/utils/flow/ideaLyrics';
import { MapPin } from '@lucide/vue';
import type { Idea } from '#shared/types/idea';
const TILT_DEG = 8;
const TILT_PROPERTIES = ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y'];
const props = defineProps<{
  idea: Idea;
  index: number;
  number?: number;
  picked: boolean;
  disabled?: boolean;
}>();
const lyricsId = useId();
const kindId = useId();
const titleId = useId();
const hookId = useId();
const actionId = useId();
const lyrics = computed(() => getIdeaLyrics(props.idea, props.index));
const themes = [
  { stroke: '#a78bfa', chip: 'bg-violet-400/10 text-violet-300' },
  {
    stroke: 'var(--color-system-blue)',
    chip: 'bg-system-blue/10 text-system-blue-contrast'
  },
  { stroke: '#fb7185', chip: 'bg-rose-400/10 text-rose-300' }
];
const theme = computed(() => themes[props.index % themes.length]);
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
    :style="{ '--kind': theme.stroke } as CSSProperties"
    class="group/card relative min-h-0 min-w-0 cursor-pointer rounded-[22px] text-center perspective-distant backface-hidden col-start-1 row-start-1 self-stretch"
    :class="number ? 'flex flex-col' : 'row-span-full grid grid-rows-subgrid'"
  >
    <span
      :class="`pointer-events-none relative ${number ? 'flex flex-1 flex-col' : 'row-span-full grid grid-rows-subgrid'} overflow-clip rounded-[22px] bg-[#1c1c1e] p-2.5 ring-1 transition-[box-shadow,transform,translate,scale] duration-300 ease-out motion-safe:group-active/card:scale-[0.98] motion-safe:[transform:rotateX(var(--tilt-x,0deg))_rotateY(var(--tilt-y,0deg))] ${
        picked
          ? 'shadow-[0_28px_80px_-28px_var(--kind)] ring-(--kind)/80'
          : 'ring-white/[0.08] group-hover/card:shadow-[0_24px_64px_-32px_var(--kind)] group-hover/card:ring-(--kind)/45 motion-safe:group-hover/card:-translate-y-1.5'
      }`"
      aria-hidden="true"
      ><span
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_var(--glare-x,50%)_var(--glare-y,0%),rgb(255_255_255/0.09),transparent_60%)] opacity-0 transition-opacity duration-300 motion-safe:group-hover/card:opacity-100"
      /><span
        class="min-h-0 px-2"
        :class="
          number
            ? '@container flex flex-1 flex-col pt-3 pb-1.5'
            : 'row-span-full grid grid-rows-subgrid grid-cols-1 pt-4 pb-2.5 2xl:pt-5'
        "
        ><span
          :id="kindId"
          class="inline-flex w-fit max-w-full shrink-0 self-center justify-self-center items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium"
          :class="[theme.chip, { 'xl:text-sm': !number }]"
          ><MapPin aria-hidden="true" class="size-3 shrink-0" /><span
            class="truncate"
            >{{ idea.topic ?? idea.title }}</span
          ></span
        ><span
          :id="titleId"
          class="font-semibold text-balance break-keep wrap-anywhere text-white"
          :class="
            number
              ? 'mt-2 line-clamp-2 min-h-[2lh] shrink-0 text-[clamp(17px,8cqi,21px)] leading-snug'
              : 'mt-3 max-w-[11em] place-self-center text-lg leading-snug xl:text-xl'
          "
          >{{ idea.title }}</span
        ><span
          :id="hookId"
          class="text-pretty break-keep wrap-anywhere text-white/70"
          :class="
            number
              ? 'mt-1.5 line-clamp-2 min-h-[2lh] shrink-0 text-[clamp(13px,6.2cqi,15px)] leading-normal'
              : 'mt-2 text-sm leading-relaxed 2xl:text-[15px]'
          "
          >{{
            number && idea.itinerary?.length
              ? idea.itinerary.join(' → ') +
                (idea.treatment?.sequence?.length ? ' · 4컷' : '')
              : idea.hook
          }}</span
        ><span
          v-if="number && idea.treatment"
          :id="lyricsId"
          class="mt-3 flex min-h-0 flex-col gap-1.5 overflow-hidden border-t border-white/10 pt-2.5 text-left text-[clamp(13px,6.2cqi,15px)] leading-normal break-keep wrap-anywhere text-white/85"
        >
          <span
            class="shrink-0 truncate text-[13px] font-semibold text-white/70"
            >첫 3초 · {{ idea.treatment.style }}</span
          >
          <span class="line-clamp-2 shrink-0 @min-[205px]:line-clamp-3">{{
            idea.hook
          }}</span>
          <span class="line-clamp-2 shrink-0 @min-[225px]:line-clamp-3">{{
            idea.treatment.transition
          }}</span> </span
        ><span
          v-else
          :id="lyricsId"
          class="mt-4 flex flex-col gap-2 border-t border-white/10 text-left"
          :class="{ 'min-h-0 overflow-hidden pt-3': number, 'pt-4': !number }"
          ><span
            class="text-xs leading-relaxed font-semibold break-keep wrap-anywhere text-white/65"
            >30초 가사 · <span>{{ lyrics.title }}</span></span
          ><span
            v-for="(line, index) in lyrics.lines"
            :key="index"
            :class="number ? 'text-[13px]' : 'text-sm'"
            class="leading-relaxed whitespace-pre-line break-keep wrap-anywhere text-white/85"
            >{{ line }}</span
          ></span
        ><span
          class="-mx-4.5 mt-auto flex shrink-0 justify-center"
          :class="number ? 'pt-3' : 'pt-5'"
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
