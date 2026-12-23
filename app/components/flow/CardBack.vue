<script setup lang="ts">
defineProps<{ index: number }>();
</script>
<template>
  <span
    aria-hidden="true"
    class="relative min-h-full aspect-[5/8] w-full overflow-hidden rounded-[22px] bg-[#1c1c1e] ring-1 ring-white/[0.08] backface-hidden rotate-y-180 [grid-area:1/1/-1/2]"
    ><span
      class="absolute inset-2.5 rounded-[14px] bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] bg-size-[14px_14px] ring-1 ring-white/[0.05] ring-inset" /><span
      class="absolute inset-0 flex items-center justify-center"
      ><img
        src="/images/brand/hype-header-logo.svg"
        alt=""
        :width="610"
        :height="417"
        class="h-auto w-16 opacity-40" /></span
    ><span
      class="absolute inset-0 bg-linear-to-r from-transparent via-white/[0.06] to-transparent motion-safe:animate-card-shimmer motion-reduce:hidden"
      :style="{ animationDelay: `${index * 160}ms` }"
  /></span>
</template>
