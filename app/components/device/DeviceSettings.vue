<script setup lang="ts">
import {
  computed,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch
} from 'vue';
import {
  Cpu,
  RotateCw,
  FilePenLine,
  AudioLines,
  Music2,
  Aperture,
  Clapperboard,
  Check
} from '@lucide/vue';
import DeviceDialog from './DeviceDialog.vue';
import { useDeviceAI } from '~/composables/useDeviceAI';
import {
  describe,
  sizeLabel,
  workerThreads,
  type Mode,
  type Task
} from '~/utils/device/models';
import {
  capacityHint,
  chooseWan,
  profiles,
  type NativeMachine
} from '~/utils/device/wan';
const props = defineProps<{ offline: boolean }>();
const ai = useDeviceAI();
const {
  settings,
  profile,
  installed,
  available,
  enabled,
  checking,
  loading,
  error,
  last,
  busy,
  ephemeral,
  skipped
} = ai;
const modal = ref<InstanceType<typeof DeviceDialog>>();
const modes: { id: Mode; name: string; note: string }[] = [
  {
    id: 'auto',
    name: '자동',
    note: '빠른 추천으로 시작해요. 새 문장을 쓸 때는 기기 성능에 맞는 모델을 골라요.'
  },
  {
    id: 'fast',
    name: '빠르게',
    note: '가벼운 문구 추천과 작은 음성 모델로 대기 시간을 줄여요.'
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
const tools = [
  { task: 'write', title: '문장 생성', icon: FilePenLine },
  { task: 'transcribe', title: '음성 자막', icon: AudioLines },
  { task: 'depth', title: '사진 입체감', icon: Aperture },
  { task: 'music', title: '음악 추천', icon: Music2 }
] as const;
const recommended = computed(() =>
  tools.map((item) => {
    const id = ai.choices(item.task as Task)[0];
    return {
      ...item,
      title: item.task === 'write' && id === 'ideas' ? '문구 추천' : item.title,
      id
    };
  })
);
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
const device = shallowRef<NativeMachine>();
const probing = ref(false);
const motionAvailable = computed(
  () =>
    opened.value &&
    props.offline &&
    settings.value.mode !== 'off' &&
    !settings.value.cpuOnly
);
const motion = computed(() => {
  if (settings.value.cpuOnly) return 'CPU 전용 · 입체 효과 사용';
  if (probing.value) return 'GPU 확인 중';
  const pick = chooseWan(
    device.value?.profiles ?? [],
    settings.value.mode === 'quality'
  );
  if (pick) return profiles[pick].name;
  switch (device.value?.problem) {
    case 'BUSY':
      return capacityHint(device.value);
    case 'NOT_INSTALLED':
      return '실행기 설치 필요';
    case 'HARDWARE':
      return '호환 GPU와 메모리 필요';
    default:
      return '확인할 수 없음';
  }
});
let request: AbortController | undefined;
function cancelProbe() {
  request?.abort();
  probing.value = false;
  device.value = undefined;
}
async function probe() {
  cancelProbe();
  if (
    !motionAvailable.value ||
    !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  )
    return;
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
    if (response.ok) {
      const data = (await response.json()) as NativeMachine;
      if (!signal.aborted) device.value = data;
    }
  } catch {
    /* Browser models are independent of the optional local video runner. */
  } finally {
    if (!signal.aborted) probing.value = false;
  }
}
watch(motionAvailable, () => void probe());
onBeforeUnmount(cancelProbe);
function open() {
  opened.value = true;
  modal.value?.open();
  void ai.check();
}
function checkAgain() {
  void probe();
  void ai.check(true);
}
onMounted(() => void ai.init());
</script>

<template>
  <button
    v-if="available || offline"
    type="button"
    aria-label="내 PC AI"
    title="내 PC AI"
    @click="open"
    class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium text-white/80 hover:bg-white/10 sm:px-2.5"
  >
    <Cpu aria-hidden="true" :size="16" /><span
      ><span class="hidden sm:inline">내 PC </span>AI</span
    >
  </button>
  <DeviceDialog ref="modal" title="내 PC AI" @closed="opened = false">
    <p class="leading-relaxed text-zinc-300">
      무료 모델은 이 기기에서 실행해요. 외부 영상 API는 편집기에서 직접 선택하고
      비용에 동의할 때만 사용해요.
    </p>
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
      <p
        v-if="loading || checking"
        role="status"
        class="flex items-center gap-2 py-4 text-zinc-300"
      >
        <RotateCw
          class="motion-safe:animate-spin"
          :size="16"
          aria-hidden="true"
        />사용 가능한 모델과 기기 성능을 확인하고 있어요.
      </p>
      <p v-else-if="error" role="alert" class="text-amber-200">{{ error }}</p>
      <p v-else-if="!available" class="leading-relaxed text-amber-200">
        이 작업실에 설치된 AI 모델을 찾을 수 없어요. 일반 편집은 계속할 수
        있어요.
      </p>
      <template v-else-if="profile && enabled">
        <div class="flex min-w-0 items-start gap-3">
          <span
            class="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-[#3182f6]/15 text-[#8bc7ff]"
            ><Cpu :size="21" aria-hidden="true"
          /></span>
          <div class="min-w-0">
            <h3 class="font-semibold wrap-anywhere">{{ gpuNote }}</h3>
            <p class="mt-1 text-xs leading-5 text-zinc-300">
              논리 코어 {{ profile.cores }}개 · 메모리
              {{ profile.memory ? '약 ' + profile.memory + 'GB' : '정보 없음' }}
            </p>
          </div>
        </div>
        <div>
          <h3 class="mb-1 text-xs font-semibold text-zinc-300">기능별 모델</h3>
          <ul class="divide-y divide-white/10">
            <li
              v-for="item in recommended"
              :key="item.task"
              class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5"
            >
              <span class="flex items-center gap-2 text-[13px]"
                ><component
                  :is="item.icon"
                  :size="16"
                  class="text-zinc-400"
                  aria-hidden="true"
                />{{ item.title }}</span
              >
              <span v-if="item.id" class="text-[13px] font-medium"
                >{{ describe(item.id) }}
                <span class="ml-1 text-xs font-normal text-zinc-300">{{
                  sizeLabel(installed[item.id])
                }}</span></span
              >
              <span v-else class="text-xs text-zinc-300"
                >사용 가능한 모델 없음</span
              >
            </li>
          </ul>
          <p
            v-if="skipped.length"
            role="status"
            class="text-xs leading-relaxed text-amber-200"
          >
            실행에 실패한 모델은 제외했어요. 다시 검사하면 재시도할 수 있어요.
          </p>
          <p
            v-if="last"
            class="flex flex-wrap items-center gap-1 pt-2 text-xs text-zinc-300"
          >
            <Check :size="15" class="text-[#8bc7ff]" aria-hidden="true" />
            최근 실행 · {{ describe(last.id) }} ·
            {{ (last.elapsed / 1000).toFixed(1) }}초
          </p>
          <details class="pt-2 text-xs leading-5 text-zinc-300">
            <summary
              class="w-fit cursor-pointer rounded py-1 font-medium text-[#8bc7ff]"
            >
              성능 검사 결과
            </summary>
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
              메모리 용량과 달라요. 소요 시간은 현재 부하에 따라 달라져요.
            </p>
          </details>
        </div>
      </template>
      <div v-if="offline" class="grid gap-1.5 rounded-xl bg-white/5 p-3">
        <div
          class="flex flex-wrap items-center justify-between gap-1.5 text-[13px]"
        >
          <h3 class="flex items-center gap-2">
            <Clapperboard
              aria-hidden="true"
              :size="16"
              class="text-zinc-300"
            />영상 동작 생성
          </h3>
          <span role="status" class="font-medium">{{ motion }}</span>
        </div>
        <template v-if="device?.memory">
          <p class="text-xs leading-relaxed text-zinc-200">
            {{ device.gpu
            }}<template v-if="device.load != null && device.load >= 0">
              · 사용률 {{ device.load }}%</template
            >
          </p>
          <p class="text-xs leading-relaxed text-zinc-300">
            여유 VRAM {{ (device.free / 1024).toFixed(1) }} /
            {{ (device.memory / 1024).toFixed(1) }}GB · 여유 RAM
            {{ (device.available / 1024).toFixed(1) }}GB
          </p>
        </template>
        <p class="text-xs leading-relaxed break-keep text-zinc-300">
          편집기의 대본에서 ‘AI 영상 만들기’를 열면 영상 방식을 고를 수 있어요.
        </p>
      </div>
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
          :disabled="busy || checking || loading"
          @click="checkAgain"
        >
          <RotateCw :size="14" aria-hidden="true" />다시 검사
        </button>
      </div>
    </template>
    <p class="text-xs leading-5 text-zinc-300">
      {{
        ephemeral
          ? '브라우저 저장이 제한되어 이 탭에만 적용돼요.'
          : '설정은 이 브라우저에만 저장돼요.'
      }}
      <template v-if="enabled">모델은 각 도구에서 실행할 때 불러와요.</template>
    </p>
  </DeviceDialog>
</template>
