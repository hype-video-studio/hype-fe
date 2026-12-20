<script setup lang="ts">
import { computed } from 'vue';
import {
  Aperture,
  AudioLines,
  Check,
  Clapperboard,
  FilePenLine,
  Music2,
  Sparkles
} from '@lucide/vue';
import { useDeviceAI } from '~/composables/useDeviceAI';
import { memoryCheck, memoryReference } from '~/utils/device/wanMemory';
import {
  describe,
  installedModels,
  models,
  processor,
  sizeLabel,
  taskLabels
} from '~/utils/device/models';
import {
  capacityHint,
  installedWanModels,
  profiles,
  type NativeMachine,
  type WanProfile
} from '~/utils/device/wan';

const props = defineProps<{
  offline: boolean;
  machine?: NativeMachine;
  suggestion?: WanProfile;
  probing: boolean;
}>();
const ai = useDeviceAI();
const {
  available,
  checking,
  error,
  installed,
  last,
  loading,
  profile,
  settings,
  skipped,
  writing
} = ai;
const tools = [
  { task: 'quick', icon: Sparkles, note: '주제에 어울리는 문구를 골라요.' },
  { task: 'write', icon: FilePenLine, note: '제목과 장면 설명, 자막을 써요.' },
  {
    task: 'transcribe',
    icon: AudioLines,
    note: '영상이나 녹음 속 말을 받아써요.'
  },
  { task: 'music', icon: Music2, note: '배경음악의 스타일을 골라요.' },
  { task: 'depth', icon: Aperture, note: '사진 속 거리를 추정해요.' }
] as const;
const rows = computed(() => {
  const { quick, generate, initial } = writing.value;
  return tools.map((tool) => {
    const id =
      tool.task === 'quick'
        ? quick
        : tool.task === 'write'
          ? generate
          : ai.choices(tool.task)[0];
    return {
      ...tool,
      id,
      preferred: !!(
        quick &&
        generate &&
        id === initial &&
        (tool.task === 'quick' || tool.task === 'write')
      )
    };
  });
});
const inventory = computed(() => installedModels(installed.value));
const videoModels = computed(() => installedWanModels(props.machine));
const wan = computed(() => props.suggestion);
const motionStatus = computed(() => {
  if (settings.value.cpuOnly) return 'Wan은 GPU 전용';
  if (props.probing) return 'GPU 확인 중';
  switch (props.machine?.problem) {
    case 'BUSY': {
      const id = memoryReference(props.machine);
      const issues = id && memoryCheck(props.machine, id)?.issues;
      return issues
        ? issues.join(' · ') || '실행 조건 확인 필요'
        : capacityHint(props.machine);
    }
    case 'NOT_INSTALLED':
      return 'Wan 설치 필요';
    case 'HARDWARE':
      return '호환 GPU와 메모리 필요';
    default:
      return 'Wan 확인 불가';
  }
});
const row =
  'grid grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-x-2 py-2.5 sm:grid-cols-[1rem_1fr_auto_auto]';
const badge =
  'col-start-3 row-span-2 row-start-1 min-w-10 rounded-md px-1.5 py-0.5 text-center text-xs font-medium sm:col-start-4 sm:row-span-1';
const modelName =
  'col-start-2 text-sm font-semibold text-zinc-50 sm:col-start-3';
</script>

<template>
  <div class="grid min-w-0 gap-2">
    <div
      v-if="last"
      class="mb-1 grid gap-1 rounded-xl bg-[#3182f6]/10 px-3 py-2.5"
    >
      <p class="flex items-center gap-1.5 text-xs text-[#9dd1ff]">
        <Check :size="15" aria-hidden="true" />최근 사용한 브라우저 모델
        <span v-if="last.attempts > 1">· 대체 모델 사용</span>
      </p>
      <p class="flex flex-wrap items-baseline gap-x-2 text-[13px]">
        {{
          taskLabels[
            last.task === 'write' && last.id === 'ideas' ? 'quick' : last.task
          ]
        }}
        <strong class="font-semibold">{{ describe(last.id) }}</strong>
        <span class="text-xs text-zinc-300"
          >{{ (last.elapsed / 1000).toFixed(1) }}초</span
        >
      </p>
    </div>
    <h3 class="font-semibold">기능별 모델</h3>
    <p
      v-if="loading || checking"
      role="status"
      class="py-2 text-[13px] text-zinc-300"
    >
      이 기기에서 쓸 수 있는 모델을 확인하고 있어요.
    </p>
    <p v-else-if="error" role="alert" class="text-amber-200">{{ error }}</p>
    <p
      v-else-if="!available"
      class="text-[13px] leading-relaxed text-amber-200"
    >
      브라우저용 모델을 찾을 수 없어요.
      <template v-if="offline"
        >위의 ‘모델 설치 및 저장공간’에서 필요한 기능을 설치해 주세요.</template
      >
      <template v-else>일반 편집은 계속할 수 있어요.</template>
    </p>
    <ul
      aria-label="기능별 모델"
      class="divide-y divide-white/10 border-y border-white/10"
    >
      <template v-if="profile && available && !checking && !loading">
        <li v-for="item in rows" :key="item.task" :class="row">
          <component
            :is="item.icon"
            :size="16"
            class="text-[#9dd1ff]"
            aria-hidden="true"
          />
          <div
            class="text-[13px] text-zinc-300 sm:font-medium sm:text-zinc-100"
          >
            {{ taskLabels[item.task] }}
            <span v-if="item.preferred" class="ml-1 text-xs text-[#9dd1ff]"
              >기본</span
            >
            <p
              class="hidden text-xs leading-5 font-normal text-zinc-300 sm:block"
            >
              {{ item.note }}
            </p>
          </div>
          <template v-if="item.id">
            <span :class="modelName">{{ models[item.id].name }}</span>
            <span
              :class="[
                badge,
                processor(item.id) === 'GPU'
                  ? 'bg-[#3182f6]/15 text-[#9dd1ff]'
                  : 'bg-white/10 text-zinc-200'
              ]"
            >
              {{ processor(item.id) }}
            </span>
          </template>
          <span
            v-else
            class="col-span-2 col-start-2 text-[13px] text-zinc-300 sm:col-start-3 sm:text-right"
          >
            {{
              item.task === 'write' && settings.mode === 'fast' && writing.quick
                ? '빠른 추천만 사용'
                : '사용 가능한 모델 없음'
            }}
          </span>
        </li>
      </template>
      <li v-if="offline" :class="row">
        <Clapperboard :size="16" class="text-[#9dd1ff]" aria-hidden="true" />
        <div class="text-[13px] text-zinc-300 sm:font-medium sm:text-zinc-100">
          AI 동작 생성
          <p
            class="hidden text-xs leading-5 font-normal text-zinc-300 sm:block"
          >
            사진 속 피사체를 움직여요.
          </p>
        </div>
        <template v-if="wan">
          <span :class="modelName" role="status">{{ profiles[wan].name }}</span>
          <span :class="[badge, 'bg-[#3182f6]/15 text-[#9dd1ff]']">GPU</span>
        </template>
        <div
          v-else
          role="status"
          class="col-span-2 col-start-2 text-[13px] text-balance break-keep sm:col-start-3 sm:max-w-72 sm:text-right"
        >
          <p
            :class="
              probing || settings.cpuOnly ? 'text-zinc-300' : 'text-amber-200'
            "
          >
            {{ motionStatus }}
          </p>
          <p v-if="videoModels.length" class="mt-0.5 text-xs text-zinc-300">
            설치됨 ·
            <span
              v-for="(name, index) in videoModels"
              :key="name"
              class="inline-block"
            >
              {{ name }}{{ index < videoModels.length - 1 ? ',\u00a0' : '' }}
            </span>
          </p>
        </div>
      </li>
    </ul>
    <p
      v-if="skipped.length"
      role="status"
      class="text-xs leading-5 text-amber-200"
    >
      실행에 실패한 {{ skipped.map(describe).join(', ') }} 모델은 제외했어요.
      다시 검사하면 재시도할 수 있어요.
    </p>
    <details
      v-if="inventory.length || videoModels.length"
      class="text-[13px] leading-5 text-zinc-300"
    >
      <summary
        class="w-fit cursor-pointer rounded py-2 font-medium text-[#9dd1ff]"
      >
        설치된 모델 보기
      </summary>
      <p class="mt-1 mb-2 text-xs leading-5">
        기기 성능과 설정에 따라 실행할 수 있는 모델이 달라요.
      </p>
      <ul aria-label="설치된 모델" class="divide-y divide-white/5">
        <li
          v-for="group in inventory"
          :key="group.name"
          class="flex flex-wrap justify-between gap-x-2 py-1.5"
        >
          <span class="text-zinc-100">{{ group.name }}</span>
          <span class="flex flex-wrap gap-x-3 text-xs leading-5 tabular-nums">
            <span v-for="id in group.variants" :key="id"
              >{{ processor(id) }} {{ sizeLabel(installed[id]) }}</span
            >
          </span>
        </li>
        <li
          v-for="name in videoModels"
          :key="name"
          class="flex flex-wrap justify-between gap-x-2 py-1.5"
        >
          <span class="text-zinc-100">{{ name }}</span>
          <span class="text-xs leading-5">NVIDIA GPU</span>
        </li>
        <li
          v-if="machine?.enhancement"
          class="flex flex-wrap justify-between gap-x-2 py-1.5"
        >
          <span class="text-zinc-100">RIFE 4.25 · Real-ESRGAN x2plus</span>
          <span class="text-xs leading-5">영상 후처리 · NVIDIA GPU</span>
        </li>
      </ul>
      <p v-if="offline && settings.cpuOnly" class="mt-1 text-xs">
        CPU만 사용할 때는 Wan 설치 여부를 검사하지 않아요.
      </p>
    </details>
  </div>
</template>
