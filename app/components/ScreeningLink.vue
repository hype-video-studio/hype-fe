<script setup lang="ts">
import { ExternalLink } from '@lucide/vue';
</script>
<template>
  <a
    href="/screening/index.html#reel"
    target="_blank"
    rel="noopener"
    class="flex items-center gap-3 rounded-lg px-2.5 py-2 text-slate-100 hover:bg-white/10"
  >
    <img
      src="/screening/review/reel-03.jpg"
      alt=""
      width="27"
      height="48"
      loading="lazy"
      class="rounded"
    />
    <span class="flex-1 text-sm font-semibold">
      부산 FHD 상영관
      <span class="block text-xs font-normal text-zinc-300"
        >로컬 AI 영상과 편집본</span
      >
    </span>
    <ExternalLink :size="15" aria-hidden="true" />
    <span class="sr-only">새 창</span>
  </a>
</template>
