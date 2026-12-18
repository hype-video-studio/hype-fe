<script setup lang="ts">
import { computed, ref } from 'vue';
import { RotateCcw } from '@lucide/vue';
import { timecode } from '#shared/studio';

const props = defineProps<{
  original?: string;
  result: string;
  first: number;
}>();
const player = ref<HTMLVideoElement>();
const source = ref(false);
const failed = ref(false);
const src = computed(() => (source.value && props.original) || props.result);
let position = props.first;
let resume = false;

function show(original: boolean) {
  if (source.value === original) return;
  const video = player.value;
  if (video && video.readyState >= 1 && !failed.value) {
    position = video.currentTime;
    resume = !video.paused;
    video.pause();
  }
  failed.value = false;
  source.value = original;
}
function ready() {
  const video = player.value;
  if (!video) return;
  video.currentTime = Math.min(position, video.duration);
  if (resume) void video.play().catch(() => {});
}
function rewind() {
  position = props.first;
  if (player.value && player.value.readyState >= 1)
    player.value.currentTime = position;
}
const tab =
  'min-h-9 cursor-pointer rounded-lg px-3 text-[13px] font-medium text-zinc-300 hover:text-white aria-pressed:bg-[#42434b] aria-pressed:text-white';
</script>

<template>
  <section
    aria-label="생성 결과 미리보기"
    class="grid min-w-0 gap-2 rounded-xl bg-black/30 p-2.5"
  >
    <div class="flex flex-wrap items-center justify-between gap-1">
      <div
        v-if="original"
        role="group"
        aria-label="같은 시점 비교"
        class="inline-flex gap-1"
      >
        <button
          type="button"
          :class="tab"
          :aria-pressed="source"
          @click="show(true)"
        >
          원본
        </button>
        <button
          type="button"
          :class="tab"
          :aria-pressed="!source"
          @click="show(false)"
        >
          새 영상
        </button>
      </div>
      <span v-else class="px-1 text-[13px] font-semibold">새 영상</span>
      <button
        type="button"
        class="inline-flex min-h-9 cursor-pointer items-center gap-1 px-1 text-xs text-[#9dd1ff]"
        @click="rewind"
      >
        <RotateCcw :size="12" aria-hidden="true" />{{ timecode(first) }}부터
      </button>
    </div>
    <video
      v-if="!failed"
      ref="player"
      :src="src"
      controls
      muted
      playsinline
      preload="metadata"
      :aria-label="source ? '원본 영상 미리보기' : '생성 영상 미리보기'"
      class="h-[clamp(180px,32dvh,360px)] w-full rounded-lg bg-black object-contain"
      @loadedmetadata="ready"
      @error="failed = true"
    />
    <p v-else role="status" class="px-1 py-2 text-[13px] text-amber-200">
      미리보기를 열 수 없어요. 내 작업에서 영상이 있는지 확인해 주세요.
    </p>
    <p
      v-if="original"
      class="px-1 text-xs leading-relaxed break-keep text-zinc-300"
    >
      같은 시점의 두 영상을 전환해 볼 수 있어요. 원본은 타임라인 수정 전
      영상이에요.
    </p>
  </section>
</template>
