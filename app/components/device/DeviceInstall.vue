<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  CheckCircle2,
  Download,
  LoaderCircle,
  Square,
  TriangleAlert
} from '@lucide/vue';
import type { ModelInstall } from '~/composables/device/useModelInstall';
import { storageSize } from '~/utils/device/models';
import type { NativeMachine } from '~/utils/device/wan';
import { installationReference } from '~/utils/device/wanMemory';
import {
  driveName,
  family,
  installProblems,
  packageInfo,
  percent,
  phases,
  storageBudget
} from '~/utils/device/installation';
import DeviceInstallList from './DeviceInstallList.vue';
import DeviceStorage from './DeviceStorage.vue';
import DeviceMemory from './DeviceMemory.vue';

const props = defineProps<{
  store: ModelInstall;
  actions?: HTMLElement;
  machine?: NativeMachine;
  probing?: boolean;
}>();
const emit = defineEmits<{ settings: []; probe: [] }>();
const { catalog, job, active, acknowledge, detail, pending, ready, error } =
  props.store;
const single = ref(false);
const item = computed(() => job.value?.id ?? detail.value?.id);
const info = computed(() => (item.value ? packageInfo(item.value) : null));
const installedVolume = computed(
  () =>
    catalog.value?.plans.find(
      (p) => p.id === job.value?.id && p.state === 'INSTALLED'
    )?.volume
);
const budget = computed(() =>
  detail.value && catalog.value
    ? storageBudget(detail.value, catalog.value.reserve)
    : undefined
);
const gpuMemory = computed(() => props.machine?.memory);
const reference = computed(() =>
  props.machine && detail.value
    ? installationReference(props.machine, detail.value.id)
    : undefined
);
const needsMoreGpu = computed(
  () =>
    gpuMemory.value &&
    detail.value &&
    (family(detail.value.id) === 'wan' || detail.value.id === 'wan-finish') &&
    gpuMemory.value < (detail.value.id === 'wan-cinema' ? 11200 : 7400)
);
const retry = () => {
  props.store.reset();
  void props.store.refresh();
};
</script>
<template>
  <div v-if="error" role="alert" class="grid gap-1.5 text-sm text-amber-200">
    <p>{{ error }}</p>
    <button
      type="button"
      class="min-h-9 w-fit text-[#9dd1ff] underline underline-offset-4"
      :disabled="pending"
      @click="store.refresh()"
    >
      다시 확인
    </button>
  </div>
  <div v-if="job && info" class="grid min-w-0 gap-4">
    <div class="grid gap-1" role="status">
      <div class="flex items-center gap-2 font-semibold">
        <LoaderCircle
          v-if="active"
          :size="18"
          class="text-[#9dd1ff] motion-safe:animate-spin"
          aria-hidden="true"
        />
        <CheckCircle2
          v-else-if="job.phase === 'DONE'"
          :size="18"
          class="text-emerald-200"
          aria-hidden="true"
        />
        <TriangleAlert
          v-else-if="job.phase === 'FAILED'"
          :size="18"
          class="text-amber-200"
          aria-hidden="true"
        />
        {{ phases[job.phase] }}
      </div>
      <p class="text-sm text-zinc-200">{{ info.name }}</p>
    </div>
    <div v-if="active" class="grid gap-2.5">
      <progress
        aria-label="모델 다운로드"
        max="100"
        :value="job.phase === 'VERIFYING' ? undefined : percent(job)"
        class="h-2 w-full accent-[#3182f6]"
      />
      <div
        class="flex justify-between gap-2 text-[13px] text-zinc-200 tabular-nums"
      >
        <span>{{ storageSize(job.bytes) }} / {{ storageSize(job.total) }}</span>
        <span>{{ percent(job) }}%</span>
      </div>
      <p class="text-xs leading-5 text-zinc-300">
        창을 닫아도 로컬 작업실이 켜져 있으면 설치가 계속돼요. 완료되면 모델
        목록에 자동으로 반영돼요.
      </p>
    </div>
    <template v-else-if="job.phase === 'DONE'">
      <p class="text-[13px] leading-5 text-zinc-300">
        파일 검증과 설치를 마쳤어요. 현재 설정과 기기 성능에 맞는 모델을
        기능별로 확인할 수 있어요.
      </p>
      <DeviceStorage
        v-if="installedVolume && catalog"
        :volume="installedVolume"
        :reserve="catalog.reserve"
        :warn="catalog.warn"
        :pending="pending"
        @refresh="store.refresh()"
      />
    </template>
    <p v-else-if="job.phase === 'CANCELLED'" class="text-[13px] text-zinc-300">
      기존 모델은 그대로 사용할 수 있어요.
    </p>
    <p v-else role="alert" class="text-[13px] leading-5 text-amber-200">
      {{
        installProblems[job.error ?? ''] ||
        '연결과 저장공간을 확인한 뒤 다시 시도해 주세요.'
      }}
    </p>
    <div v-if="!active" class="flex flex-wrap justify-end gap-2">
      <button type="button" class="hype-secondary" @click="retry">
        설치 목록 보기
      </button>
      <button type="button" class="hype-primary" @click="emit('settings')">
        기능별 모델 보기
      </button>
    </div>
    <button
      v-else
      type="button"
      class="hype-secondary justify-self-end"
      :disabled="pending || job.phase === 'STOPPING' || job.phase === 'SAVING'"
      @click="store.change(true)"
    >
      <Square :size="12" aria-hidden="true" fill="currentColor" />설치 중지
    </button>
  </div>
  <template v-else-if="catalog && detail && info">
    <div class="grid gap-1">
      <h3 class="text-base font-semibold">{{ info.name }}</h3>
      <p class="text-[13px] leading-5 text-zinc-300">{{ info.note }}</p>
    </div>
    <DeviceStorage
      v-if="detail.volume"
      :volume="detail.volume"
      :plan="detail.state === 'INSTALLED' ? undefined : detail"
      :reserve="catalog.reserve"
      :warn="catalog.warn"
      :pending="pending"
      @refresh="store.refresh()"
    />
    <p
      v-if="detail.state === 'INSTALLED'"
      role="status"
      class="flex items-center gap-2 text-[13px] text-emerald-200"
    >
      <CheckCircle2 aria-hidden="true" :size="16" />필요한 파일이 모두 설치돼
      있어요.
    </p>
    <p
      v-else-if="installProblems[detail.state] && detail.state !== 'SHORT'"
      role="alert"
      class="text-[13px] leading-5 text-amber-200"
    >
      {{ installProblems[detail.state] }}
      <button
        v-if="!detail.volume"
        type="button"
        class="mt-1 block min-h-9 text-[#9dd1ff] underline underline-offset-4"
        :disabled="pending"
        @click="store.refresh()"
      >
        다시 확인
      </button>
    </p>
    <dl class="grid gap-2 text-[13px] text-zinc-300 tabular-nums">
      <div
        v-if="detail.state === 'INSTALLED'"
        class="flex justify-between gap-2"
      >
        <dt>공통 파일 포함 용량</dt>
        <dd class="text-zinc-100">{{ storageSize(detail.size) }}</dd>
      </div>
      <div v-if="detail.extra" class="flex justify-between gap-2">
        <dt>다운로드</dt>
        <dd class="text-zinc-100">{{ storageSize(detail.download) }}</dd>
      </div>
      <div v-if="detail.extra" class="flex justify-between gap-2">
        <dt>추가 저장공간</dt>
        <dd class="text-zinc-100">{{ storageSize(detail.extra) }}</dd>
      </div>
      <div v-if="budget?.temporary" class="flex justify-between gap-2">
        <dt>설치 중 임시 공간</dt>
        <dd class="text-zinc-100">{{ storageSize(budget.temporary) }}</dd>
      </div>
      <div
        v-if="detail.extra"
        class="flex justify-between gap-2 border-t border-white/10 pt-2 font-medium text-zinc-100"
      >
        <dt>설치 중 최대 사용량</dt>
        <dd>{{ storageSize(detail.peak, 'required') }}</dd>
      </div>
    </dl>
    <DeviceMemory
      v-if="machine && reference"
      :machine="machine"
      :profile="reference"
      :pending="!!probing"
      installing
      @refresh="emit('probe')"
    />
    <div class="grid gap-2 text-xs leading-5 text-zinc-300">
      <p v-if="info.files">{{ info.files }}</p>
      <p
        v-if="
          needsMoreGpu && !(reference && machine?.requirements?.[reference])
        "
        class="text-amber-200"
      >
        <template v-if="detail.id === 'wan-cinema' && (gpuMemory ?? 0) >= 7400">
          이 PC에서는 호환되는 Windows 실행기와 충분한 여유 메모리가 있을 때
          단계별 모드로 실행할 수 있어요. 한 컷에 10분 이상 걸릴 수 있어요.
        </template>
        <template v-else>
          이 PC의 그래픽 메모리로는 해당 모델을 실행하기 어려워요.
        </template>
      </p>
      <p v-if="detail.id === 'wan-finish'">
        Wan으로 만든 장면에 적용해요. 이 묶음에는 보정 모델 2개와 RIFE 실행용
        Python 파일 2개가 들어 있어요. Wan 생성 모델은 따로 설치해 주세요.
        <template v-if="detail.extra && detail.state !== 'NO_RUNNER'">
          Hugging Face와 GitHub에서 필요한 파일만 받고, 저장하기 전에 크기와
          해시를 확인해요.
        </template>
      </p>
      <p v-else-if="detail.extra && detail.state !== 'NO_RUNNER'">
        Hugging Face{{ detail.engine ? '와 npm' : '' }}에서 필요한 파일만 받아
        검증해요. 기존 파일은 다시 받지 않아요.
      </p>
      <p v-if="detail.volume?.virtual">
        WSL과 {{ driveName(detail.volume) }} 중 여유 공간이 더 적은 쪽을
        기준으로 계산해요.
      </p>
      <p>
        1GB는 1,024MB로 계산해요.
        <template v-if="detail.extra"
          >설치 후 실제 여유 공간은 달라질 수 있어요.</template
        >
      </p>
    </div>
    <Teleport
      v-if="actions && ['READY', 'LOW', 'SHORT'].includes(detail.state)"
      :to="actions"
    >
      <label
        v-if="detail.state === 'LOW'"
        class="mb-2 flex min-h-9 items-center gap-2 text-[13px] leading-5 text-amber-100"
      >
        <input
          v-model="acknowledge"
          type="checkbox"
          :disabled="pending"
          class="size-4 shrink-0 accent-[#3182f6]"
        />
        저장공간이 적게 남는 것을 확인했어요
      </label>
      <button
        type="button"
        class="hype-primary"
        :disabled="!ready"
        @click="store.change()"
      >
        <Download :size="16" aria-hidden="true" />{{
          detail.state === 'SHORT'
            ? '저장공간 부족'
            : storageSize(detail.download) + ' 다운로드 및 설치'
        }}
      </button>
    </Teleport>
  </template>
  <DeviceInstallList
    v-else-if="catalog"
    v-model:single="single"
    :catalog="catalog"
    :pending="pending"
    @refresh="store.refresh()"
    @choose="store.choose"
  />
  <p
    v-else-if="pending"
    role="status"
    class="flex items-center gap-2 text-zinc-300"
  >
    <LoaderCircle
      :size="16"
      aria-hidden="true"
      class="motion-safe:animate-spin"
    />저장공간을 확인하고 있어요.
  </p>
</template>
