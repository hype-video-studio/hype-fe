<script setup lang="ts">
import SiteFrame from '~/components/SiteFrame.vue';
import type { NuxtError } from '#app';
const { error } = defineProps<{ error: NuxtError }>();
const missing = error.statusCode === 404;
const message = missing ? '작업을 열 수 없어요' : '화면을 불러오지 못했어요';
useHead({
  title: message + ' · Hype',
  meta: [{ name: 'robots', content: 'noindex' }]
});
</script>
<template>
  <SiteFrame>
    <section data-status-page class="m-auto max-w-lg text-center text-white">
      <p class="text-sm font-medium text-system-blue">{{ error.statusCode }}</p>
      <h1 class="mt-3 text-3xl font-bold">{{ message }}</h1>
      <p class="my-5 leading-relaxed text-slate-300">
        {{
          missing
            ? '삭제됐거나 접근할 수 없는 작업이에요. 휴지통에서 삭제한 작업을 복원할 수 있어요.'
            : '잠시 뒤 다시 시도하거나 내 작업으로 돌아가 주세요.'
        }}
      </p>
      <div class="flex flex-wrap justify-center gap-3">
        <a class="hype-primary" href="/#recent-hype-title"
          >내 작업으로 돌아가기</a
        >
        <a
          v-if="missing"
          class="hype-secondary"
          href="/?trash=1#recent-hype-title"
          >휴지통 열기</a
        >
        <button v-else class="hype-secondary" @click="reloadNuxtApp()">
          다시 시도
        </button>
      </div>
    </section></SiteFrame
  >
</template>
