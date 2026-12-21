<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch
} from 'vue';
import {
  Cpu,
  RotateCw,
  ChevronDown,
  ChevronRight,
  HardDrive
} from '@lucide/vue';
import DeviceDialog from './DeviceDialog.vue';
import DeviceModelList from './DeviceModelList.vue';
import DeviceInstall from './DeviceInstall.vue';
import DeviceMemory from './DeviceMemory.vue';
import { useDeviceAI } from '~/composables/device/useDeviceAI';
import { useModelInstall } from '~/composables/device/useModelInstall';
import {
  driveName,
  family,
  percent,
  phases
} from '~/utils/device/installation';
import { storageSize, workerThreads, type Mode } from '~/utils/device/models';
import { suggestWan, type NativeMachine } from '~/utils/device/wan';
const props = defineProps<{ localModels?: boolean }>();
const ai = useDeviceAI();
const { settings, profile, available, checking, loading, busy, ephemeral } = ai;
const modal = ref<InstanceType<typeof DeviceDialog>>();
const modes: { id: Mode; name: string; note: string }[] = [
  {
    id: 'auto',
    name: '자동',
    note: '이 기기에 맞는 모델을 자동으로 골라요.'
  },
  {
    id: 'fast',
    name: '빠르게',
    note: '작은 음성 모델과 지원되는 가벼운 영상 모델로 대기 시간을 줄여요.'
  },
  {
    id: 'quality',
    name: '고품질',
    note: '기기 한도 안에서 큰 모델을 우선해요. 준비가 더 오래 걸릴 수 있어요.'
  },
  {
    id: 'off',
    name: '끄기',
    note: '기기에서 AI 모델을 실행하지 않아요. 기존 기획과 편집은 그대로 쓸 수 있어요.'
  }
];
const gpuNote = computed(() => {
  switch (profile.value?.gpuReason) {
    case 'ok':
      return profile.value.gpu?.name;
    case 'software':
      return '소프트웨어 가속 감지 · CPU 사용';
    case 'unsupported':
      return 'WebGPU 사용 불가 · CPU 사용';
    case 'timeout':
      return 'GPU 응답 지연 · CPU 사용';
    case 'disabled':
      return 'CPU 전용 모드';
    default:
      return 'GPU 검사 실패 · CPU 사용';
  }
});
const opened = ref(false);
const managing = ref(false);
const installer = useModelInstall(() => {
  void ai.refreshModels();
  void probe();
});
const { catalog, job, detail, selected, active: installing } = installer;
const browserVolume = computed(
  () => catalog.value?.plans.find((p) => family(p.id) === 'bundle')?.volume
);
const lowSpace = computed(
  () =>
    !!(
      catalog.value &&
      browserVolume.value &&
      browserVolume.value.free < catalog.value.warn
    )
);
const storeLabel = computed(() => {
  if (installer.error.value) return '다시 확인 필요';
  if (job.value)
    return installing.value
      ? phases[job.value.phase] + ' ' + percent(job.value) + '%'
      : phases[job.value.phase];
  const volume = browserVolume.value;
  return volume
    ? driveName(volume) +
        ' · ' +
        storageSize(volume.free, 'available') +
        ' 남음'
    : installer.pending.value
      ? '저장공간 확인 중'
      : '저장공간 확인 필요';
});
const title = computed(() =>
  !managing.value
    ? '내 PC AI 모델'
    : job.value
      ? '모델 설치'
      : detail.value
        ? detail.value.state === 'INSTALLED'
          ? '설치 정보'
          : '설치 전 확인'
        : '모델 설치'
);
const back = computed(() =>
  !managing.value
    ? undefined
    : !installing.value && (selected.value || job.value)
      ? '설치 목록으로'
      : '기능별 모델로'
);
watch(
  [
    managing,
    selected,
    () => (managing.value ? job.value?.task : undefined),
    () => managing.value && installing.value
  ],
  () => {
    if (opened.value) void nextTick(() => modal.value?.showPage());
  }
);
function settingsPage() {
  managing.value = false;
  installer.reset();
}
function goBack() {
  if (!installing.value && (selected.value || job.value)) installer.reset();
  else settingsPage();
}
const device = shallowRef<NativeMachine>();
const suggestion = computed(() =>
  suggestWan(device.value, settings.value.mode)
);
const probing = ref(false);
const motionAvailable = computed(
  () =>
    opened.value &&
    props.localModels &&
    settings.value.mode !== 'off' &&
    !settings.value.cpuOnly
);
let request: AbortController | undefined;
function cancelProbe() {
  request?.abort();
  probing.value = false;
  device.value = undefined;
}
async function probe() {
  request?.abort();
  if (
    !motionAvailable.value ||
    !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  ) {
    cancelProbe();
    return;
  }
  request = new AbortController();
  const signal = request.signal;
  probing.value = true;
  try {
    const response = await fetch('/api/studio/device/wan', {
      mode: 'same-origin',
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal
    });
    if (!response.ok) throw response.status;
    const data = (await response.json()) as NativeMachine;
    if (!signal.aborted) device.value = data;
  } catch {
    /* Browser models are independent of the optional local video runner. */
    if (!signal.aborted) device.value = undefined;
  } finally {
    if (!signal.aborted) probing.value = false;
  }
}
watch(motionAvailable, () => void probe());
onBeforeUnmount(cancelProbe);
function open() {
  managing.value = false;
  opened.value = true;
  modal.value?.open();
  modal.value?.top();
  if (props.localModels) {
    // Another tab may have finished installing after this tab read its inventory.
    void ai.refreshModels();
    void installer.refresh();
  } else void ai.check();
}
function checkAgain() {
  void probe();
  void ai.check(true);
  if (props.localModels) void installer.refresh();
}
onMounted(() => void ai.init());
</script>

<template>
  <button
    v-if="available || localModels"
    type="button"
    :aria-label="
      installing && job
        ? '내 PC AI 모델 ' + percent(job) + '%'
        : '내 PC AI 모델'
    "
    aria-haspopup="dialog"
    :title="
      localModels
        ? '로컬 모델과 여유 RAM, 그래픽 메모리 확인'
        : '기능별 로컬 모델과 기기 설정 보기'
    "
    @click="open"
    class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium text-white/80 hover:bg-white/10 sm:px-2.5"
  >
    <Cpu aria-hidden="true" :size="16" class="hidden min-[360px]:inline" />
    <span class="whitespace-nowrap"
      ><span class="hidden sm:inline">내 PC </span>AI 모델</span
    >
    <span
      v-if="installing && job"
      class="hidden text-xs text-[#9dd1ff] sm:inline"
      >{{ percent(job) }}%</span
    >
    <ChevronDown
      :size="14"
      aria-hidden="true"
      class="hidden text-zinc-400 sm:inline"
    />
  </button>
  <DeviceDialog
    ref="modal"
    v-slot="{ actions }"
    :title="title"
    :back="back"
    @back="goBack"
    @closed="
      opened = false;
      settingsPage();
    "
  >
    <DeviceInstall
      v-if="localModels && managing"
      :store="installer"
      :actions="actions"
      :machine="device"
      :probing="probing"
      @probe="probe"
      @settings="settingsPage"
    />
    <template v-else>
      <button
        v-if="localModels"
        type="button"
        class="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left hover:bg-white/10"
        @click="managing = true"
      >
        <HardDrive
          :size="17"
          aria-hidden="true"
          class="shrink-0 text-[#9dd1ff]"
        />
        <span
          class="flex grow flex-wrap items-center justify-between gap-x-2 gap-y-0.5"
        >
          <span class="text-[13px] font-medium text-zinc-100"
            >모델 설치 및 저장공간</span
          >
          <span
            class="text-xs tabular-nums"
            :class="
              installing
                ? 'text-[#9dd1ff]'
                : lowSpace && !job
                  ? 'text-amber-200'
                  : 'text-zinc-300'
            "
            >{{ storeLabel }}</span
          >
        </span>
        <ChevronRight
          :size="16"
          aria-hidden="true"
          class="shrink-0 text-zinc-400"
        />
      </button>
      <div class="grid gap-2">
        <div
          role="group"
          aria-label="모델 선택 방식"
          class="grid grid-cols-4 gap-1 rounded-xl bg-black/25 p-1"
        >
          <button
            v-for="m in modes"
            :key="m.id"
            type="button"
            :aria-pressed="settings.mode === m.id"
            :disabled="busy || checking || loading"
            class="min-h-10 cursor-pointer rounded-lg text-[13px] font-medium text-zinc-300 transition-colors hover:text-white aria-pressed:bg-[#3d3d46] aria-pressed:text-white disabled:cursor-default"
            @click="ai.configure({ ...settings, mode: m.id })"
          >
            {{ m.name }}
          </button>
        </div>
        <p class="text-xs leading-5 text-zinc-300">
          {{ modes.find((m) => m.id === settings.mode)?.note }}
        </p>
      </div>
      <template v-if="settings.mode !== 'off'">
        <div
          v-if="
            motionAvailable && (!device || device.problem === 'UNAVAILABLE')
          "
          role="status"
          class="flex flex-wrap items-center justify-between gap-x-2 text-xs leading-5 text-zinc-300"
        >
          <template v-if="probing"
            >영상 생성에 쓸 수 있는 메모리 확인 중</template
          >
          <template v-else>
            영상 생성용 메모리를 확인하지 못했어요.
            <button
              type="button"
              class="min-h-9 rounded px-1 text-[#9dd1ff]"
              aria-label="메모리 다시 확인"
              @click="probe"
            >
              다시 확인
            </button>
          </template>
        </div>
        <DeviceMemory
          v-else-if="motionAvailable && device"
          :machine="device"
          :profile="suggestion"
          :pending="probing"
          @refresh="probe"
        />
        <DeviceModelList
          v-if="opened"
          :local-models="localModels"
          :machine="device"
          :suggestion="suggestion"
          :probing="probing"
        />
        <details
          v-if="profile || device?.memory"
          class="-mt-4 text-xs leading-5 text-zinc-300"
        >
          <summary
            class="w-fit cursor-pointer rounded py-2 text-[13px] font-medium text-[#9dd1ff]"
          >
            성능 검사 결과
          </summary>
          <div v-if="profile" class="grid gap-1">
            <h3 class="font-semibold text-zinc-100">
              브라우저 · {{ gpuNote }}
            </h3>
            <p>
              논리 코어 {{ profile.cores }}개 · 메모리
              {{ profile.memory ? '약 ' + profile.memory + 'GB' : '정보 없음' }}
            </p>
            <p>
              CPU
              {{
                profile.cpuMs ? profile.cpuMs.toFixed(1) + 'ms' : '측정 불가'
              }}
              · 연산 스레드 {{ workerThreads(profile) }}개
            </p>
            <p v-if="profile.gpu">
              GPU {{ profile.gpu.elapsed.toFixed(1) }}ms · FP16
              {{ profile.gpu.fp16 ? '지원' : '미지원' }} · 단일 버퍼 한도
              {{ profile.gpu.bufferMiB }}MiB
            </p>
            <p>
              브라우저가 공개한 메모리 값은 근사치예요. 버퍼 한도는 그래픽
              메모리 용량과 달라요.
            </p>
          </div>
          <div v-if="device?.memory" class="mt-2 grid gap-1">
            <h3 class="font-semibold text-zinc-100">
              AI 동작 생성 · {{ device.gpu }}
            </h3>
            <p>
              <template v-if="device.load != null && device.load >= 0"
                >사용률 {{ device.load }}% ·
              </template>
              여유 VRAM {{ (device.free / 1024).toFixed(1) }} /
              {{ (device.memory / 1024).toFixed(1) }}GB · 여유 RAM
              {{ (device.available / 1024).toFixed(1) }}GB
            </p>
          </div>
        </details>
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2"
        >
          <label
            class="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm"
          >
            <input
              type="checkbox"
              class="size-4 accent-[#3182f6]"
              :checked="settings.cpuOnly"
              :disabled="busy || checking || loading"
              @change="
                ai.configure({
                  ...settings,
                  cpuOnly: ($event.target as HTMLInputElement).checked
                })
              "
            />
            CPU만 사용
          </label>
          <button
            type="button"
            class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm text-[#8bc7ff] hover:bg-white/5 disabled:opacity-50"
            :disabled="busy || checking || loading || probing"
            @click="checkAgain"
          >
            <RotateCw
              :class="{ 'motion-safe:animate-spin': checking || probing }"
              :size="14"
              aria-hidden="true"
            />다시 검사
          </button>
        </div>
      </template>
      <p class="text-xs leading-5 text-zinc-300">
        <template v-if="settings.mode !== 'off'">
          모델은 도구를 쓸 때 이 기기에서 무료로 실행돼요.
          <template v-if="localModels"
            >기본 기획과 사진 영상은 모델 없이 만들어요.</template
          >
          외부 영상 API는 직접 선택하고 요금에 동의해야 사용해요.
        </template>
        {{
          ephemeral
            ? '브라우저 저장이 제한되어 이 탭에만 적용돼요.'
            : '설정은 이 브라우저에만 저장돼요.'
        }}
      </p>
    </template>
  </DeviceDialog>
</template>
