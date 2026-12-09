<script setup lang="ts">
import SiteFrame from '~/components/SiteFrame.vue';
import type { NuxtError } from '#app';
const { error } = defineProps<{ error: NuxtError }>();
const message =
  error.statusCode === 404
    ? 'This page could not be found.'
    : 'Internal Server Error.';
useHead({
  title: error.statusCode + ': ' + message,
  meta: [{ name: 'robots', content: 'noindex' }]
});
</script>
<template>
  <SiteFrame>
    <div
      data-status-page
      class="flex h-screen flex-col items-center justify-center text-center font-sans"
    >
      <div>
        <h1
          class="mr-5 inline-block border-r border-black/30 pr-[23px] align-top text-2xl leading-[49px] font-medium dark:border-white/30"
        >
          {{ error.statusCode }}
        </h1>
        <div class="inline-block">
          <h2 class="text-sm leading-[49px] font-normal">{{ message }}</h2>
        </div>
      </div>
    </div>
  </SiteFrame>
</template>
<style>
body:has([data-status-page]) {
  color: #000;
  background: #fff;
}
@media (prefers-color-scheme: dark) {
  body:has([data-status-page]) {
    color: #fff;
    background: #000;
  }
}
</style>
