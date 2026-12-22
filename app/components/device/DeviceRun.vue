<script setup lang="ts">
import { computed } from 'vue';
import { Check, Cpu, LoaderCircle, Square } from '@lucide/vue';
import type { useDeviceTask } from '~/composables/device/useDeviceAI';
import { describe, sizeLabel } from '~/utils/device/models';

const props = defineProps<{
  job: ReturnType<typeof useDeviceTask>;
  hint?: string;
}>();
const { model, active, message, progress, result, ai } = props.job;
const { checking, installed, error, settings } = ai;
const selected = computed(() =>
  active.value
    ? (progress.value?.id ?? model.value)
    : (result.value?.id ?? model.value)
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
    <p
      v-else-if="settings.mode === 'off'"
      class="text-[13px] leading-5 text-zinc-300"
    >
      로컬 AI가 꺼져 있어요. 상단의 ‘내 PC AI 모델’에서 켤 수 있어요.
    </p>
    <div
      v-else-if="!!error || (!selected && !active)"
      class="text-sm leading-6 text-amber-200"
      role="alert"
    >
      {{
        error ||
        '지금 실행할 수 있는 모델이 없어요. ‘내 PC AI 모델’에서 설정을 확인해 주세요.'
      }}
      <button
        type="button"
        class="ml-1 cursor-pointer underline underline-offset-4"
        @click="ai.check(true)"
      >
        다시 검사
      </button>
    </div>
    <div
      v-else
      class="grid gap-1.5 rounded-xl bg-black/20 px-3 py-2.5 text-xs leading-5 text-zinc-300"
    >
      <div
        v-if="active"
        class="flex items-center justify-between gap-3 text-sm text-zinc-100"
        role="status"
      >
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
      <progress
        v-if="active && progress?.phase === 'loading'"
        :value="percent"
        max="100"
        aria-label="모델 읽기"
        class="h-1.5 w-full accent-system-blue"
      />
      <p
        v-if="selected"
        role="status"
        class="flex flex-wrap items-center gap-x-2 gap-y-0.5"
      >
        <span
          class="inline-flex items-center gap-1.5 text-system-blue-contrast"
        >
          <component :is="result ? Check : Cpu" :size="14" aria-hidden="true" />
          {{
            active && progress
              ? '실행 모델'
              : result
                ? '사용한 모델'
                : '사용할 모델'
          }}
        </span>
        <strong class="text-[13px] font-semibold text-zinc-100">{{
          describe(selected)
        }}</strong>
        <span class="tabular-nums">{{
          result ? (result.elapsed / 1000).toFixed(1) + '초' : sizeLabel(size)
        }}</span>
        <span
          v-if="
            active && progress?.phase === 'loading' && percent !== undefined
          "
          aria-hidden="true"
          class="tabular-nums"
          >{{ percent }}%</span
        >
      </p>
      <p v-if="active && progress?.attempt" class="text-amber-200">
        앞선 모델을 실행하지 못해 다른 로컬 모델로 다시 시도하고 있어요.
      </p>
      <p v-else-if="result && result.attempts > 1" class="text-amber-200">
        처음 선택한 모델을 실행하지 못해 다른 로컬 모델로 마쳤어요.
      </p>
      <p v-if="result && model && result.id !== model">
        다음 실행에는
        <strong class="font-medium text-zinc-100">{{ describe(model) }}</strong>
        모델을 써요.
      </p>
      <p v-else-if="!active && !result">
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
