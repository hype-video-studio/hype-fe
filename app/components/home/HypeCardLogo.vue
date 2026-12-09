<script setup lang="ts">
const hypeLogo = '/images/brand/hype-header-logo.svg';
</script>
<template>
  <div
    aria-hidden="true"
    :style="{ backgroundImage: `url(${hypeLogo})` }"
    class="absolute inset-0 -z-10 scale-[1.3] bg-contain bg-center bg-no-repeat opacity-40 blur-[30px] saturate-200"
  />
  <img
    :width="610"
    :height="417"
    :src="hypeLogo"
    alt=""
    loading="lazy"
    class="h-auto w-[70%] motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-110"
  />
</template>
