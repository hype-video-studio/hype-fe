<script setup lang="ts">
import { ref } from 'vue';
import { Film } from '@lucide/vue';
import InspirationCarousel from './InspirationCarousel.vue';
import HeroMatrixLogo from './HeroMatrixLogo.vue';
import ChatComposer from '../flow/ChatComposer.vue';
defineProps<{
  guest: boolean;
  resume?: { href: string; title: string };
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
      <div
        v-if="resume"
        class="mt-2 flex flex-wrap items-center justify-center gap-x-4 px-1 text-[15px] font-medium text-zinc-100 sm:gap-x-6 sm:text-base [&_svg]:size-[18px] [&_svg]:text-sky-200"
      >
        <a
          :href="resume.href"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-md underline-offset-4 hover:text-sky-200 hover:underline"
          aria-label="최근 작업 이어서 편집"
          :title="resume.title"
          aria-describedby="resume-title"
        >
          <Film :size="15" />이어서 편집<span
            id="resume-title"
            class="sr-only"
            >{{ resume.title }}</span
          >
        </a>
      </div>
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
