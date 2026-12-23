<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ChevronDown,
  Database,
  Globe,
  MapPin,
  LoaderCircle,
  ExternalLink
} from '@lucide/vue';
import type { PlanningStep } from '#shared/planningThread';
const props = defineProps<{
  steps: PlanningStep[];
  running?: boolean;
  elapsedMs: number;
}>();
const expanded = ref(true);
const elapsed = computed(() => {
  const seconds = Math.max(1, Math.round(props.elapsedMs / 1000));
  return seconds < 60
    ? seconds + '초'
    : Math.floor(seconds / 60) + '분 ' + (seconds % 60) + '초';
});
const groups = computed(() => {
  const rows: PlanningStep[][] = [];
  for (const step of props.steps) {
    if (step.kind === 'status' || step.kind === 'summary') continue;
    const last = rows.at(-1);
    if (step.kind === 'web' && last?.[0].kind === step.kind) last.push(step);
    else rows.push([step]);
  }
  return rows.map((steps) => ({
    steps,
    sources: new Set(steps.flatMap((step) => step.sources.filter(sourceLabel)))
      .size
  }));
});
const status = computed(
  () =>
    props.steps.findLast((s) => s.kind === 'status')?.label ??
    '답변을 준비하고 있어요.'
);
function sourceLabel(url: string) {
  try {
    const link = new URL(url);
    return link.protocol === 'https:' && !link.username && !link.password
      ? link.hostname + link.pathname
      : '';
  } catch {
    return '';
  }
}
</script>
<template>
  <div class="space-y-3 text-[15px] text-zinc-400">
    <button
      type="button"
      v-if="elapsedMs && groups.length"
      :aria-expanded="expanded"
      class="inline-flex cursor-pointer items-center gap-1.5 text-sm hover:text-white"
      @click="expanded = !expanded"
    >
      {{ elapsed }} 동안 작업함
      <ChevronDown :size="15" :class="{ '-rotate-90': !expanded }" />
    </button>
    <div v-show="expanded" class="space-y-3">
      <template v-for="({ steps: group, sources }, i) in groups" :key="i">
        <p
          v-if="group[0].kind === 'message'"
          class="py-2 text-base leading-7 text-zinc-100 break-keep wrap-anywhere"
        >
          {{ group[0].label }}
        </p>
        <details v-else class="group">
          <summary
            class="flex w-fit cursor-pointer list-none items-center gap-2 py-1 hover:text-zinc-100 [&::-webkit-details-marker]:hidden"
          >
            <component
              :is="
                group[0].kind === 'web'
                  ? Globe
                  : group[0].kind === 'db'
                    ? Database
                    : MapPin
              "
              :size="16"
              class="shrink-0"
            />
            {{
              group.length > 1
                ? '웹 탐색 ' + group.length + '회'
                : group[0].label
            }}
            <span v-if="sources" class="text-sm">· 출처 {{ sources }}개</span>
            <ChevronDown :size="15" class="group-open:rotate-180" />
          </summary>
          <div
            class="ml-2 mt-2 space-y-3 border-l border-white/15 pl-5 text-sm leading-6 wrap-anywhere"
          >
            <div v-for="(step, j) in group" :key="j">
              <p v-if="group.length > 1" class="text-zinc-300">
                {{ step.label }}
              </p>
              <p v-for="(detail, k) in step.details" :key="k">{{ detail }}</p>
              <a
                v-for="url in step.sources.filter(sourceLabel)"
                :key="url"
                :href="url"
                target="_blank"
                rel="noopener noreferrer"
                class="flex max-w-full items-center gap-1.5 text-system-blue hover:underline"
                ><ExternalLink :size="13" class="shrink-0" /><span
                  class="truncate"
                  >{{ sourceLabel(url) }}</span
                ></a
              >
              <p v-if="!step.details.length && !step.sources.length">
                추가로 표시할 결과가 없어요.
              </p>
            </div>
          </div>
        </details></template
      >
    </div>
    <output v-if="running" class="flex items-center gap-2 text-zinc-200"
      ><LoaderCircle class="shrink-0 motion-safe:animate-spin" :size="16" />{{
        status
      }}</output
    >
  </div>
</template>
