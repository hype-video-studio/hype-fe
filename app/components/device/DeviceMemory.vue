<script setup lang="ts">
import { computed } from 'vue';
import { MemoryStick, RotateCw } from '@lucide/vue';
import {
  isWanHd,
  type NativeMachine,
  type WanProfile
} from '~/utils/device/wan';
import {
  memoryCheck,
  memoryNames,
  memoryReference,
  memorySize
} from '~/utils/device/wanMemory';

const props = defineProps<{
  machine: NativeMachine;
  profile?: WanProfile;
  pending: boolean;
  installing?: boolean;
}>();
defineEmits<{ refresh: [] }>();
const target = computed(() => memoryReference(props.machine, props.profile));
const check = computed(
  () => target.value && memoryCheck(props.machine, target.value)
);
const installed = computed(
  () => props.machine.installedProfiles ?? props.machine.profiles
);
const upgrade = computed(() => {
  if (
    props.installing ||
    !['COMPACT', 'DETAIL'].includes(target.value ?? '') ||
    !installed.value.includes('STAGED') ||
    props.machine.profiles.includes('CINEMA') ||
    props.machine.profiles.includes('STAGED')
  )
    return undefined;
  const staged = memoryCheck(props.machine, 'STAGED');
  const issues = staged?.issues.filter(
    (issue) => !check.value?.issues.includes(issue)
  );
  return issues?.length ? { ...staged, issues } : undefined;
});
const comparisons = computed(() => {
  const limits = props.machine.requirements;
  const staged = limits?.STAGED;
  const hd = installed.value.filter(isWanHd);
  // Group the 720p takes only while they share the staged minimums.
  const combine =
    staged &&
    installed.value.includes('STAGED') &&
    hd.length > 0 &&
    hd.every(
      (id) =>
        limits?.[id]?.available === staged.available &&
        limits?.[id]?.free === staged.free
    );
  return installed.value.flatMap((id) => {
    const need = limits?.[id];
    if (!need || (combine && isWanHd(id))) return [];
    return [
      {
        label: memoryNames[id] + (combine && id === 'STAGED' ? ' · 720p' : ''),
        ram: memorySize(need.available, 'required'),
        vram: memorySize(need.free, 'required')
      }
    ];
  });
});
</script>

<template>
  <section
    v-if="check && target"
    aria-label="영상 생성 메모리"
    class="@container grid min-w-0 gap-2 rounded-xl bg-black/20 px-3.5 pt-2 pb-2.5 text-xs leading-5 break-keep text-zinc-300"
  >
    <div class="flex flex-wrap items-center justify-between gap-x-1">
      <h3
        class="flex items-center gap-1.5 text-[13px] font-semibold text-zinc-100"
      >
        <MemoryStick
          :size="16"
          aria-hidden="true"
          class="text-system-blue-contrast"
        />
        영상 생성 메모리
      </h3>
      <button
        type="button"
        :disabled="pending"
        aria-label="메모리 다시 확인"
        class="-mr-1 inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 font-medium text-system-blue-contrast hover:bg-white/10 disabled:cursor-wait"
        @click="$emit('refresh')"
      >
        <RotateCw
          :size="14"
          aria-hidden="true"
          :class="{ 'motion-safe:animate-spin': pending }"
        />
        {{ pending ? '확인 중' : '다시 확인' }}
      </button>
    </div>
    <div
      role="status"
      aria-atomic="true"
      :aria-busy="pending"
      class="grid min-w-0 gap-2"
    >
      <p class="-mt-2 flex flex-wrap justify-between gap-x-2">
        <span>{{ memoryNames[target] }}</span>
        <span v-if="machine.gpu" class="wrap-anywhere text-zinc-400">{{
          machine.gpu
        }}</span>
      </p>
      <dl class="grid gap-x-5 gap-y-3 tabular-nums @min-[360px]:grid-cols-2">
        <div
          v-for="row in [check.ram, check.vram]"
          :key="row.name"
          class="grid gap-y-0.5"
        >
          <dt
            class="flex flex-wrap items-center justify-between gap-x-1 text-zinc-100"
          >
            <span>여유 {{ row.name }}</span>
            <span v-if="row.hardware" class="font-medium text-amber-200"
              >전체 용량 부족</span
            >
            <span v-else-if="row.short" class="font-medium text-amber-200"
              >{{ row.short }} 부족</span
            >
            <span v-else class="text-system-blue-contrast">최소 충족</span>
          </dt>
          <dd>
            <div class="flex flex-wrap items-baseline justify-between gap-x-1">
              <strong
                class="text-[17px] font-semibold tracking-tight text-zinc-50"
                >{{ row.current }}</strong
              >
              <span>최소 {{ row.minimum }}</span>
            </div>
            <div
              aria-hidden="true"
              class="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15"
            >
              <div
                class="h-full rounded-full"
                :class="
                  row.short || row.hardware ? 'bg-amber-300' : 'bg-system-blue'
                "
                :style="{ width: row.percent + '%' }"
              />
            </div>
            <p v-if="row.hardware" class="mt-1 text-amber-200">
              전체 {{ row.name }} {{ row.hardware }} 이상 필요
            </p>
          </dd>
        </div>
      </dl>
      <div class="grid gap-1">
        <p v-for="issue in check.other" :key="issue" class="text-amber-200">
          {{ issue }}
        </p>
        <p v-if="upgrade" class="flex flex-wrap gap-x-2 text-amber-100">
          <span>Wan 2.2 단계별 · {{ upgrade.issues.join(' · ') }}</span>
          <span v-if="upgrade.stagedTip" class="text-zinc-200"
            >여유 RAM 7~8 GB 권장</span
          >
        </p>
        <p v-if="check.stagedTip" class="text-system-blue-contrast">
          {{
            machine.available >= 7 * 1024
              ? '여유 RAM 권장량을 충족했어요.'
              : '안정적인 생성을 위해 여유 RAM 7~8 GB 권장'
          }}
        </p>
        <p
          v-if="
            upgrade && !check.issues.length && machine.profiles.includes(target)
          "
        >
          지금은 {{ memoryNames[target] }} 모드를 쓸 수 있어요.
          {{ upgrade.advice }}
        </p>
        <p v-else>{{ check.advice }}</p>
        <p v-if="installing">
          모델을 저장할 디스크 공간과 별개예요. 영상 생성 시점에 다시 검사해요.
        </p>
      </div>
    </div>
    <details class="border-t border-white/10 pt-1">
      <summary
        class="w-fit cursor-pointer rounded py-1 font-medium text-system-blue-contrast"
      >
        {{
          !installing && comparisons.length > 1
            ? '모델별 최소 용량과 RAM 관리법'
            : 'RAM 관리법과 기기 정보'
        }}
      </summary>
      <div class="mt-1 grid gap-2 pb-1">
        <p>
          RAM은 앱이 쓰는 메모리, VRAM은 그래픽카드가 쓰는 메모리예요. 저장된
          파일을 지워도 여유 RAM은 늘지 않아요. RAM이 충분하면 더 비워도 화질이
          좋아지거나 속도가 계속 빨라지지는 않아요.
        </p>
        <p v-if="check.stagedTip || upgrade?.stagedTip">
          16 GB급 PC에서 Wan 2.2 단계별 모드를 쓸 때는 다른 앱을 고려해 여유 RAM
          7~8 GB를 권장해요. 실행 조건을 충족하면 그보다 적어도 시작할 수
          있어요.
        </p>
        <table
          v-if="!installing && comparisons.length > 1"
          class="w-full text-right tabular-nums"
        >
          <caption class="sr-only">
            설치된 모델별 최소 여유 메모리
          </caption>
          <thead>
            <tr>
              <th scope="col" class="text-left font-medium">모델</th>
              <th scope="col" class="font-medium whitespace-nowrap">
                여유 RAM
              </th>
              <th scope="col" class="font-medium whitespace-nowrap">
                여유 VRAM
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5">
            <tr v-for="row in comparisons" :key="row.label">
              <th scope="row" class="py-1 pr-1 text-left font-normal">
                {{ row.label }}
              </th>
              <td class="pl-1 whitespace-nowrap">{{ row.ram }}</td>
              <td class="pl-2 whitespace-nowrap">{{ row.vram }}</td>
            </tr>
          </tbody>
        </table>
        <p class="tabular-nums">
          전체 RAM {{ memorySize(machine.ram) }} · 전체 VRAM
          {{ memorySize(machine.memory) }}
          <template v-if="machine.load != null && machine.load >= 0">
            · GPU 사용률 {{ machine.load }}%</template
          >
          <template v-if="machine.commit != null">
            · Windows 추가 할당 가능 {{ memorySize(machine.commit) }}</template
          >
        </p>
      </div>
    </details>
  </section>
</template>
