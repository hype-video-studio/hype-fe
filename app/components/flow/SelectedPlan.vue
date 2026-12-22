<script setup lang="ts">
import { computed, ref } from 'vue';
import { MapPin } from '@lucide/vue';
import type { Idea } from '#shared/types/idea';
const props = defineProps<{ idea: Idea; direction?: string | null }>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const missing = ref(false);
const first = computed(() => props.idea.itinerary?.[0]);
const cover = computed(() => {
  const photo = first.value && props.idea.treatment?.photos[first.value];
  return photo ? apiBaseUrl + '/api/flows/place-photos/' + photo : undefined;
});
</script>
<template>
  <aside
    aria-label="선택한 기획안"
    class="min-w-0 overflow-hidden rounded-[22px] bg-[#202127] ring-1 ring-white/10"
  >
    <div v-if="cover && !missing" class="relative">
      <img
        :src="cover"
        :alt="first"
        @error="missing = true"
        class="h-24 w-full object-cover sm:h-44 lg:h-[clamp(160px,23dvh,280px)]"
      />
      <span
        class="absolute bottom-2 left-3 rounded-md bg-black/70 px-2 py-1 text-xs text-zinc-100"
        >{{ first }} · 한국관광공사</span
      >
    </div>
    <div class="space-y-3 p-4 break-keep wrap-anywhere sm:space-y-5 sm:p-6">
      <div>
        <div
          class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium"
        >
          <span class="inline-flex items-center gap-1 text-system-blue"
            ><MapPin :size="15" aria-hidden="true" />선택한 기획안</span
          >
          <span class="text-zinc-300">세로 9:16 · 30초</span>
        </div>
        <h2
          class="mt-2 text-xl leading-snug font-semibold text-white sm:text-2xl"
        >
          {{ idea.title }}
        </h2>
      </div>
      <div>
        <h3 class="text-sm font-semibold text-zinc-300">첫 장면</h3>
        <p class="mt-1 text-[15px] leading-relaxed text-zinc-100">
          {{ idea.hook }}
        </p>
      </div>
      <div v-if="idea.itinerary?.length">
        <h3 class="text-sm font-semibold text-zinc-300">방문 순서</h3>
        <ol class="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          <li
            v-for="(place, i) of idea.itinerary"
            :key="i"
            class="inline-flex items-center gap-2 text-[15px] text-zinc-100"
          >
            <span
              class="grid size-5 shrink-0 place-items-center rounded-full bg-system-blue/15 text-xs font-semibold text-system-blue-contrast"
              >{{ i + 1 }}</span>{{ place }}
          </li>
        </ol>
      </div>
      <div v-if="direction">
        <h3 class="text-sm font-semibold text-zinc-300">내 추가 지시</h3>
        <p
          class="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap text-zinc-100"
        >
          {{ direction }}
        </p>
      </div>
    </div>
  </aside>
</template>
