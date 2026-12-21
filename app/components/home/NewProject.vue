<script setup lang="ts">
import { ref } from 'vue';
import InspirationCarousel from './InspirationCarousel.vue';
import HeroMatrixLogo from './HeroMatrixLogo.vue';
import ChatComposer from '../flow/ChatComposer.vue';
defineProps<{
  guest: boolean;
}>();
const composer = ref<InstanceType<typeof ChatComposer>>();
</script>
<template>
  <section class="flex flex-col items-center">
    <HeroMatrixLogo />
    <h1
      class="mb-8 text-center text-[clamp(21px,7.15vw,28px)] font-medium tracking-tight break-keep text-slate-100"
    >
      어떤 영상을 만들고 싶나요?
    </h1>
    <div class="w-full max-w-3xl">
      <ChatComposer ref="composer" :guest="guest" :busy="false" />
    </div>
  </section>
  <div class="pt-7">
    <InspirationCarousel
      :working="false"
      :sample-editing="false"
      @inspire="composer?.useExample($event)"
    />
  </div>
</template>
