<script setup lang="ts">
import { computed } from 'vue';
import { Check, ChevronRight } from '@lucide/vue';
import { storageSize } from '~/utils/device/models';
import {
  family,
  packageInfo,
  driveName,
  type Catalog,
  type InstallId,
  type InstallPlan
} from '~/utils/device/installation';
import DeviceStorage from './DeviceStorage.vue';

const props = defineProps<{ catalog: Catalog; pending: boolean }>();
const emit = defineEmits<{ choose: [id: InstallId]; refresh: [] }>();
const single = defineModel<boolean>('single', { required: true });
const groups = computed(() => {
  const kinds = [
    {
      key: single.value ? 'browser' : 'bundle',
      name: single.value ? '브라우저 모델' : '브라우저 모델 묶음'
    },
    { key: 'wan', name: 'AI 동작 생성' },
    { key: 'finish', name: 'AI 영상 후처리' }
  ];
  return kinds
    .map(({ key, name }) => {
      const items = props.catalog.plans
        .filter((p) => family(p.id) === key)
        .map((plan) => ({ plan, ...packageInfo(plan.id) }));
      return { key, name, items, volume: items[0]?.plan.volume };
    })
    .filter((group) => group.items.length);
});
const drive = computed(
  () => props.catalog.plans.find((p) => family(p.id) === 'bundle')?.volume
);

function label(p: InstallPlan) {
  switch (p.state) {
    case 'LOW':
      return '잔여 공간 적음';
    case 'SHORT':
      return '공간 부족';
    case 'CONFLICT':
      return '파일 확인 필요';
    case 'NO_RUNNER':
      return '실행기 필요';
    case 'UNKNOWN':
      return '저장공간 확인 필요';
    case 'INSTALLED':
      return '설치됨';
    default:
      return '';
  }
}
</script>
<template>
  <DeviceStorage
    v-if="drive"
    :volume="drive"
    :pending="pending"
    :reserve="catalog.reserve"
    :warn="catalog.warn"
    @refresh="emit('refresh')"
  />
  <p v-else class="text-[13px] text-amber-200">
    브라우저 모델의 저장공간을 확인할 수 없어요.
    <button
      type="button"
      class="underline underline-offset-4"
      @click="emit('refresh')"
    >
      다시 확인
    </button>
  </p>
  <div
    class="grid grid-cols-2 gap-1 rounded-xl bg-black/25 p-1"
    role="group"
    aria-label="설치 단위"
  >
    <button
      v-for="value in [false, true]"
      :key="String(value)"
      type="button"
      :aria-pressed="single === value"
      class="min-h-9 rounded-lg text-[13px] font-medium text-zinc-300 hover:text-white aria-pressed:bg-[#3d3d46] aria-pressed:text-white"
      @click="single = value"
    >
      {{ value ? '모델별 설치' : '묶음 설치' }}
    </button>
  </div>
  <section v-for="group in groups" :key="group.name" class="min-w-0">
    <h3
      class="flex flex-wrap items-baseline justify-between gap-x-1.5 pb-1 text-[13px] font-semibold text-zinc-200"
    >
      {{ group.name }}
      <span
        v-if="group.key !== 'browser' && group.key !== 'bundle' && group.volume"
        class="text-xs font-normal text-zinc-300"
        >{{ driveName(group.volume) }} ·
        {{ storageSize(group.volume.free, 'available') }} 남음</span
      >
    </h3>
    <ul class="divide-y divide-white/10 border-y border-white/10">
      <li v-for="{ name, note, plan } in group.items" :key="plan.id">
        <button
          type="button"
          :disabled="pending"
          class="grid w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-1.5 rounded-lg py-3 text-left hover:bg-white/5 sm:gap-x-3"
          @click="emit('choose', plan.id)"
        >
          <span
            class="text-[13px] font-semibold wrap-anywhere text-zinc-50 sm:text-sm"
            >{{ name }}</span
          >
          <span
            class="text-right text-[13px] tabular-nums"
            :class="
              plan.state === 'INSTALLED' ? 'text-zinc-300' : 'text-[#9dd1ff]'
            "
          >
            {{
              storageSize(plan.state === 'INSTALLED' ? plan.size : plan.extra)
            }}
          </span>
          <ChevronRight
            :size="16"
            aria-hidden="true"
            class="row-span-2 text-zinc-400"
          />
          <span
            class="mt-1 text-xs leading-[18px] text-zinc-300"
            :class="{ 'col-span-2': plan.state === 'READY' }"
            >{{ note }}</span
          >
          <span
            v-if="label(plan)"
            class="mt-1 inline-flex max-w-21 items-center justify-end gap-1 text-right text-xs break-keep sm:max-w-none"
            :class="
              plan.state === 'INSTALLED'
                ? 'text-emerald-200'
                : plan.state === 'SHORT'
                  ? 'text-rose-200'
                  : 'text-amber-200'
            "
          >
            <Check
              v-if="plan.state === 'INSTALLED'"
              :size="13"
              aria-hidden="true"
            />{{ label(plan) }}
          </span>
        </button>
      </li>
    </ul>
  </section>
  <p class="text-xs leading-5 text-zinc-300">
    설치 전에는 추가로 필요한 공간을, 설치된 항목에는 공통 파일을 포함한 크기를
    표시해요. 각 항목을 누르면 자세히 볼 수 있어요.
  </p>
</template>
