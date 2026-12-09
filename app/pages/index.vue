<script setup lang="ts">
import InspirationCarousel from '~/components/home/InspirationCarousel.vue';
import ChatComposer from '~/components/flow/ChatComposer.vue';
import HeroMatrixLogo from '~/components/home/HeroMatrixLogo.vue';
import RecentHype from '~/components/home/RecentHype.vue';

const route = useRoute();
const page = computed(() => {
  const n =
    typeof route.query.recentPage === 'string'
      ? Number(route.query.recentPage)
      : 1;
  return Number.isInteger(n) && n >= 1 && n <= 2147483647 ? n : 1;
});
const { data: recent } = await useFetch('/api/recent', { query: { page } });
</script>
<template>
  <section class="flex flex-col items-center">
    <HeroMatrixLogo />
    <h1
      class="mb-8 text-center text-[28px] font-medium tracking-tight break-keep text-slate-100"
    >
      어떤 영상을 만들고 싶나요?
    </h1>
    <div class="w-full max-w-3xl">
      <ChatComposer :busy="false" />
    </div>
  </section>
  <InspirationCarousel />
  <section
    aria-labelledby="recent-hype-title"
    class="mt-12 min-w-0 pb-6 sm:pl-7"
  >
    <h2 id="recent-hype-title" class="mb-4 text-2xl font-normal">
      최근 제작한 Hype
    </h2>
    <RecentHype v-if="recent" :page="page" :recent="recent" />
  </section>
</template>
