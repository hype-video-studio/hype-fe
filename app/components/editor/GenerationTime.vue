<script setup lang="ts">
import { computed } from 'vue';
import { Clock3 } from '@lucide/vue';
import {
  elapsedLabel,
  rangeLabel,
  type TimeEstimate
} from '~/utils/generation/generation-time';

const props = defineProps<{
  estimate?: TimeEstimate;
  elapsed?: number;
  label?: string;
}>();
const range = computed(
  () => props.estimate && rangeLabel(props.estimate, props.elapsed)
);
</script>

<template>
  <div
    v-if="estimate"
    class="min-w-0 text-[13px] leading-5 break-keep text-system-blue-contrast tabular-nums"
    aria-live="off"
  >
    <p class="flex flex-wrap items-center gap-x-1.5 font-medium">
      <Clock3 :size="14" aria-hidden="true" class="shrink-0" />
      <span v-if="elapsed == null"
        >{{ label ?? '예상 소요 시간' }} 약 {{ range }}</span
      >
      <template v-else>
        <span>{{ elapsedLabel(elapsed) }} 경과</span>
        <span v-if="range"
          >· 남은 시간
          {{ range.endsWith('이내') ? range : '약 ' + range }}</span
        >
        <span v-else class="text-amber-200">· 예상보다 오래 걸리고 있어요</span>
      </template>
    </p>
    <p v-if="estimate.note" class="mt-0.5 text-xs leading-5 text-zinc-300">
      {{ estimate.note }}
    </p>
  </div>
</template>
