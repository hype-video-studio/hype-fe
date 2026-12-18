<script setup lang="ts">
import { computed } from 'vue';
import { LoaderCircle, Square } from '@lucide/vue';
import type { useDeviceTask } from '~/composables/useDeviceAI';
import { describe, sizeLabel } from '~/utils/device/models';

const props = defineProps<{
  job: ReturnType<typeof useDeviceTask>;
  hint?: string;
}>();
const { model, active, message, result, ai } = props.job;
const { progress, checking, installed, error } = ai;
const selected = computed(() =>
  active.value && progress.value ? progress.value.id : model.value
);
const size = computed(() =>
  selected.value ? installed.value[selected.value] : 0
);
const percent = computed(() => {
  if (!size.value || !progress.value?.bytes) return undefined;
  return Math.min(100, Math.round((progress.value.bytes / size.value) * 100));
});
const state = computed(() => {
  if (!progress.value) return '자료 준비 중';
  if (progress.value.phase === 'running') return '이 기기에서 처리 중';
  if (percent.value === 100) return '모델 준비 중';
  return '모델 읽는 중';
});
</script>

<template>
  <div class="grid gap-2">
    <div
      v-if="checking"
      class="flex items-center gap-2 text-zinc-300"
      role="status"
    >
      <LoaderCircle
        class="motion-safe:animate-spin"
        :size="15"
        aria-hidden="true"
      />기기 성능을 확인하고 있어요.
    </div>
    <div
      v-else-if="!!error || (!model && !active)"
      class="text-sm leading-6 text-amber-200"
      role="alert"
    >
      {{
        error ||
        '지금 실행할 수 있는 모델이 없어요. 내 PC AI에서 설정을 바꿔 보세요.'
      }}
      <button
        type="button"
        class="ml-1 cursor-pointer underline underline-offset-4"
        @click="ai.check(true)"
      >
        다시 검사
      </button>
    </div>
    <div v-else-if="active" class="grid gap-2 rounded-xl bg-black/25 p-3">
      <div class="flex items-center justify-between gap-3" role="status">
        <span class="flex items-center gap-2"
          ><LoaderCircle
            class="shrink-0 motion-safe:animate-spin"
            :size="15"
            aria-hidden="true"
          />{{ state }}</span
        >
        <button
          type="button"
          class="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-3 text-xs hover:bg-white/15"
          @click="job.stop()"
        >
          <Square :size="11" fill="currentColor" aria-hidden="true" />중지
        </button>
      </div>
      <p v-if="progress?.attempt" class="text-xs leading-5 text-amber-200">
        앞선 모델을 실행하지 못해 다른 로컬 모델로 다시 시도하고 있어요.
      </p>
      <progress
        v-if="progress?.phase === 'loading'"
        :value="percent"
        max="100"
        aria-label="모델 읽기"
        class="h-1.5 w-full accent-[#3182f6]"
      />
      <p v-if="selected" class="text-xs text-zinc-300">
        {{ describe(selected) }} · {{ sizeLabel(size) }}
        {{
          progress?.phase === 'loading' && percent !== undefined
            ? ' · ' + percent + '%'
            : ''
        }}
      </p>
    </div>
    <p v-else-if="result" class="text-xs leading-5 text-zinc-300" role="status">
      {{ describe(result.id) }} · {{ (result.elapsed / 1000).toFixed(1) }}초
      <span v-if="result.attempts > 1" class="text-amber-200">
        · 대체 모델로 완료</span
      >
    </p>
    <div
      v-else-if="selected"
      class="grid gap-1 text-xs leading-5 text-zinc-300"
    >
      <p class="font-medium text-zinc-100">
        {{ describe(selected) }} · {{ sizeLabel(size) }}
      </p>
      <p>
        이 기기에서 무료로 실행해요.
        {{ hint || '처음에는 모델을 읽는 시간이 필요해요.' }}
      </p>
    </div>
    <p
      v-if="message"
      role="alert"
      class="text-sm leading-relaxed text-amber-200"
    >
      {{ message }}
    </p>
    <slot v-if="!active && !checking && model" />
  </div>
</template>
