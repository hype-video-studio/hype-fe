<script setup lang="ts">
import { computed } from 'vue';
import { HardDrive, RotateCw, TriangleAlert } from '@lucide/vue';
import { storageSize } from '~/utils/device/models';
import {
  driveName,
  storageBudget,
  type InstallPlan,
  type Volume
} from '~/utils/device/installation';

const props = defineProps<{
  volume: Volume;
  plan?: InstallPlan;
  reserve: number;
  warn: number;
  pending: boolean;
}>();
defineEmits<{ refresh: [] }>();
const budget = computed(() =>
  props.plan ? storageBudget(props.plan, props.reserve) : undefined
);
const after = computed(() => budget.value?.after ?? props.volume.free);
const low = computed(
  () => props.plan?.state === 'LOW' || (!props.plan && after.value < props.warn)
);
const short = computed(() => props.plan?.state === 'SHORT');
const width = (amount: number) =>
  Math.max(0, Math.min(100, (amount * 100) / Math.max(props.volume.total, 1))) +
  '%';
</script>

<template>
  <div class="grid gap-2.5 rounded-xl bg-black/20 px-3.5 pt-2 pb-3.5">
    <div class="flex items-center justify-between gap-2">
      <p class="flex items-center gap-2 text-[13px] font-medium">
        <HardDrive :size="16" aria-hidden="true" class="text-zinc-300" />
        {{ driveName(volume) }}
        <span v-if="volume.virtual" class="text-xs text-zinc-400">WSL</span>
      </p>
      <button
        type="button"
        aria-label="저장공간 다시 확인"
        title="저장공간 다시 확인"
        :disabled="pending"
        @click="$emit('refresh')"
        class="-mr-1 grid size-8 shrink-0 place-items-center rounded-full text-[#9dd1ff] hover:bg-white/10"
      >
        <RotateCw
          :size="15"
          aria-hidden="true"
          :class="{ 'motion-safe:animate-spin': pending }"
        />
      </button>
    </div>
    <dl class="grid grid-cols-2 gap-2 text-xs leading-5 text-zinc-300">
      <div>
        <dt>{{ plan ? '현재 남은 공간' : '남은 공간' }}</dt>
        <dd
          class="mt-0.5 text-lg font-semibold tracking-tight text-zinc-50 tabular-nums sm:text-[21px]"
        >
          {{ storageSize(volume.free, 'available') }}
        </dd>
      </div>
      <div class="text-right">
        <dt>{{ plan ? '설치 후 예상' : '전체 용량' }}</dt>
        <dd
          class="mt-0.5 text-lg font-semibold tracking-tight tabular-nums sm:text-[21px]"
          :class="
            short
              ? 'text-rose-200'
              : low
                ? 'text-amber-200'
                : plan
                  ? 'text-[#9dd1ff]'
                  : 'text-zinc-300'
          "
        >
          {{
            after < 0
              ? '공간 부족'
              : plan
                ? storageSize(after, 'available')
                : storageSize(volume.total)
          }}
        </dd>
      </div>
    </dl>
    <div
      aria-hidden="true"
      class="flex h-1.5 overflow-hidden rounded-full bg-white/20"
      :class="{ 'justify-end': !plan }"
    >
      <div v-if="plan" class="min-w-0 grow"></div>
      <div
        v-if="plan && plan.extra"
        class="min-w-0.5 shrink-0 bg-white/75"
        :style="{ width: width(Math.min(volume.free, plan.extra)) }"
      ></div>
      <div
        class="shrink-0"
        :style="{ width: width(after) }"
        :class="short ? 'bg-rose-300' : low ? 'bg-amber-300' : 'bg-[#62b0ff]'"
      ></div>
    </div>
    <div
      v-if="short || low"
      role="alert"
      class="mt-1 flex items-start gap-2 text-[13px] leading-5"
      :class="short ? 'text-rose-200' : 'text-amber-200'"
    >
      <TriangleAlert :size="16" aria-hidden="true" class="mt-0.5 shrink-0" />
      <p v-if="short && budget">
        설치하려면
        <strong class="whitespace-nowrap">{{
          storageSize(budget.shortfall, 'required')
        }}</strong>
        이상 더 비워 주세요. 임시 파일을 저장하고도
        <span class="whitespace-nowrap">{{ storageSize(reserve) }}가</span>
        남아야 해요.
      </p>
      <p v-else-if="plan">
        설치하면
        <strong class="whitespace-nowrap">{{
          storageSize(after, 'available')
        }}</strong>만 남아요. 영상 편집과 내보내기에 쓸 공간이 부족할 수 있어요.
      </p>
      <p v-else>
        여유 공간이 {{ storageSize(warn) }}보다 적어요. 영상 저장에 쓸 공간을
        확보해 주세요.
      </p>
    </div>
  </div>
</template>
