<script setup lang="ts">
import SiteAccount from './SiteAccount.vue';
const route = useRoute();
defineProps<{
  initialAccount?: { email: string | null };
  editorTitle: string;
}>();
</script>
<template>
  <header
    class="flex h-[50px] shrink-0 items-center justify-between bg-surface-outer px-4"
  >
    <div class="inline-flex items-center gap-2">
      <NuxtLink
        href="/"
        aria-label="Hype 홈"
        class="inline-flex items-center gap-2"
        ><img
          src="/images/brand/hype-header-logo.svg"
          alt=""
          :width="610"
          :height="417"
          class="block h-8 w-auto"
        /><span
          class="text-lg leading-none font-bold tracking-tight text-slate-100"
          >Hype</span
        ></NuxtLink
      >
    </div>
    <div id="editor-heading" class="min-w-0 flex-1 mx-2 empty:hidden sm:mx-5">
      <h1
        v-if="editorTitle"
        class="min-w-0 truncate text-[13px] font-semibold text-zinc-100 sm:text-[15px]"
      >
        {{ editorTitle }}
      </h1>
    </div>
    <img
      v-if="route.meta.showPresentationQr"
      src="/images/presentation-qr.webp"
      alt="발표 QR 코드"
      width="41"
      height="41"
      class="size-[41px] [image-rendering:pixelated]"
    />
    <Suspense v-else>
      <SiteAccount :initial="initialAccount" />
    </Suspense>
  </header>
</template>
