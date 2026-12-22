<script setup lang="ts">
import { useId } from 'vue';
import {
  photoMovieEstimate,
  rangeLabel
} from '~/utils/generation/generation-time';
import { ChevronRight, Images, WandSparkles } from '@lucide/vue';

defineProps<{
  mode: 'photos' | 'effects';
  hint?: string;
  score?: boolean;
  retry?: boolean;
}>();
const label = useId();
const description = useId();
</script>

<template>
  <button
    type="button"
    :aria-labelledby="label"
    :aria-describedby="[description, hint].filter(Boolean).join(' ')"
    aria-haspopup="dialog"
    class="@container flex min-w-0 flex-1 basis-[136px] cursor-pointer flex-col items-start gap-1 rounded-lg border px-2.5 py-2 text-left break-keep hover:brightness-110 disabled:cursor-default disabled:opacity-50"
    :class="
      mode === 'photos'
        ? 'border-transparent bg-system-blue text-zinc-950'
        : 'border-(--edit-separator) bg-white/5 text-white'
    "
  >
    <span
      :id="label"
      class="flex w-full items-center gap-1.5 text-sm leading-5 font-semibold"
    >
      <Images
        v-if="mode === 'photos'"
        :size="16"
        class="hidden shrink-0 @min-[134px]:block"
        aria-hidden="true"
      />
      <WandSparkles
        v-else
        :size="16"
        class="hidden shrink-0 text-system-blue-contrast @min-[134px]:block"
        aria-hidden="true"
      />
      {{
        mode === 'photos'
          ? retry
            ? '영상 다시 시도'
            : '영상 생성'
          : '컷별 AI 효과 설정'
      }}
      <ChevronRight
        v-if="mode === 'effects'"
        :size="14"
        class="ml-auto hidden shrink-0 @min-[158px]:block"
        aria-hidden="true"
      />
    </span>
    <span
      :id="description"
      class="flex flex-1 flex-col gap-1 text-xs leading-[1.45]"
    >
      <template v-if="mode === 'photos'">
        <span>사진을 한 장씩 천천히 확대해요.</span>
        <span class="mt-auto font-medium"
          >예상 {{ rangeLabel(photoMovieEstimate(!!score)) }} · 무료</span
        >
      </template>
      <template v-else>
        <span>고른 컷에 입체감이나 동작을 더해요.</span>
        <span class="mt-auto font-medium text-system-blue-contrast"
          >내 PC 무료 · Google Gemini 유료</span
        >
      </template>
    </span>
  </button>
</template>
