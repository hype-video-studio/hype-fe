<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue';

defineProps<{
  progress?: { label: string; active: boolean } | null;
}>();
</script>

<template>
  <span
    v-if="progress"
    :title="progress.label"
    class="pointer-events-none absolute top-1 left-1 inline-flex max-w-[calc(100%-0.5rem)] items-center gap-1 rounded-sm bg-black/80 px-1.5 py-0.5 text-[10px] font-medium text-white"
  >
    <LoaderCircle
      v-if="progress.active"
      :size="13"
      aria-hidden="true"
      class="shrink-0 animate-spin motion-reduce:animate-none"
    />
    <span class="truncate">{{ progress.label }}</span>
  </span>
</template>
