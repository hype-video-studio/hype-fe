<script setup lang="ts">
import { nextTick, ref, shallowRef, computed } from 'vue';
import { useVisiblePolling } from '~/composables/useVisiblePolling';
import { WandSparkles, Cpu, Cloud, LoaderCircle } from '@lucide/vue';
import DeviceDialog from '~/components/device/DeviceDialog.vue';
import DeviceWan from '~/components/device/DeviceWan.vue';
import DeviceFraming from '~/components/device/DeviceFraming.vue';
import DeviceDepth from '~/components/device/DeviceDepth.vue';
import ExternalVideo from './ExternalVideo.vue';
import GeneratedVideo from './GeneratedVideo.vue';
import { musicEstimate, rangeLabel } from '~/utils/generation/generation-time';
import StudioVideoAction from './StudioVideoAction.vue';
import type { ScriptCut } from '#shared/studio';
import { deviceRequest } from '~/utils/device/request';
import { stage, type NativeTask } from '~/utils/device/wan';

const props = defineProps<{
  endpoint: string;
  mobileJobs?: HTMLDivElement | null;
  original?: string;
  cuts: ScriptCut[];
  revision: string;
  photoSource: (index: number) => string;
  disabled: boolean;
  compare: boolean;
  score?: boolean;
}>();
const emit = defineEmits<{ pause: []; versionReady: [version: string] }>();
const newVersion = ref<string>();
const modal = ref<InstanceType<typeof DeviceDialog>>();
const visible = ref(false);
const external = ref(false);
const local = ref<'depth' | 'wan' | 'framing'>('depth');
const localTab =
  'grid min-h-12 content-center gap-0.5 border-b-2 border-transparent py-1.5 text-[13px] font-medium text-zinc-300 aria-pressed:border-system-blue aria-pressed:text-system-blue-contrast disabled:cursor-default';
const tab =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold text-zinc-300 aria-pressed:bg-[#3a3b41] aria-pressed:text-white aria-pressed:shadow-sm disabled:cursor-default';
const busy = ref(false);
const task = shallowRef<NativeTask | null>();
const toast = ref(false);
const reconnecting = ref(false);
const banner = computed(() =>
  reconnecting.value && task.value?.active
    ? 'AI 동작 · 상태 다시 확인 중'
    : task.value?.active
      ? 'AI 동작 · ' +
        (stage[task.value.phase] ?? '실행 중') +
        ' (' +
        task.value.finished +
        '/' +
        task.value.cuts.length +
        ')'
      : ['COMPLETE', 'PARTIAL'].includes(task.value?.phase ?? '')
        ? 'AI 영상 완성 · 결과 보기'
        : 'AI 동작 · 상태 보기'
);
function onStatus(status: NativeTask | null) {
  reconnecting.value = false;
  if (task.value?.active && !status?.active && !visible.value) {
    toast.value = true;
    if (
      status?.projectId &&
      status.id &&
      ['COMPLETE', 'PARTIAL'].includes(status.phase)
    )
      emit('versionReady', status.id);
  }
  task.value = status;
}
// Only the open Wan dialog polls while it is visible. A dropped background
// status read must not leave an endless spinner or resubmit any generation.
useVisiblePolling(
  () => (visible.value ? null : props.endpoint + '/wan/status'),
  {
    initialDelay: 0,
    interval: 3000,
    poll: async (url, signal) => {
      const response = await deviceRequest(url, signal);
      if (!response.ok) {
        if (!task.value?.active) return false;
        throw new Error('Status request failed');
      }
      const data = (await response.json()) as { latest: NativeTask | null };
      if (signal.aborted || visible.value) return false;
      onStatus(data.latest);
      return !!data.latest?.active;
    },
    onError: () => {
      reconnecting.value = true;
    }
  }
);
function top() {
  void nextTick(() => modal.value?.top());
}
function open() {
  if (task.value?.active || toast.value) local.value = 'wan';
  toast.value = false;
  external.value = false;
  visible.value = true;
  emit('pause');
  modal.value?.open();
  top();
}
function closed() {
  visible.value = false;
  busy.value = false;
  if (newVersion.value) emit('versionReady', newVersion.value);
  newVersion.value = undefined;
}
</script>
<template>
  <StudioVideoAction
    v-if="compare && !task?.active && !toast"
    mode="effects"
    :disabled="disabled"
    @click="open"
  />
  <button
    v-else
    type="button"
    class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-(--edit-separator) px-2.5 text-xs font-semibold text-zinc-100 hover:bg-white/5 disabled:cursor-default disabled:opacity-45"
    aria-haspopup="dialog"
    title="대본 사진을 골라 입체 효과나 AI 동작을 설정해요"
    :disabled="disabled"
    @click="open"
  >
    <LoaderCircle
      v-if="!mobileJobs && task?.active"
      :size="15"
      aria-hidden="true"
      class="motion-safe:animate-spin"
    />
    <WandSparkles v-else :size="15" aria-hidden="true" />{{
      task?.active || toast ? banner : '컷별 AI 효과 설정'
    }}
  </button>
  <Teleport v-if="mobileJobs && (task?.active || toast)" :to="mobileJobs">
    <button
      type="button"
      class="inline-flex min-h-9 w-full items-center justify-center gap-2 bg-system-blue/15 px-2 text-center text-[13px] font-medium text-system-blue-contrast"
      @click="open"
    >
      <LoaderCircle
        v-if="task?.active"
        :size="15"
        aria-hidden="true"
        class="motion-safe:animate-spin"
      />
      {{ banner }}
    </button>
  </Teleport>
  <DeviceDialog
    ref="modal"
    v-slot="{ actions }"
    title="컷별 AI 효과 설정"
    @closed="closed"
  >
    <template v-if="visible">
      <p
        v-if="!busy && !task?.active"
        class="text-[13px] leading-relaxed break-keep text-zinc-300"
      >
        대본 사진에서 원하는 컷을 고르면 효과를 적용한 30초 영상을 새 버전으로
        저장해요.
        <template v-if="original">
          저장한 타임라인과 원본 소리도 유지해요.
        </template>
        <span v-else-if="score" class="block text-system-blue-contrast"
          >선택한 AI 연주곡 생성에 약
          {{ rangeLabel(musicEstimate(true, false)) }}이 추가돼요.</span
        >
      </p>
      <div
        class="grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1"
        role="group"
        aria-label="영상 생성 방식"
      >
        <button
          type="button"
          :class="tab"
          :aria-pressed="!external"
          :disabled="busy"
          @click="external = false"
        >
          <Cpu :size="15" aria-hidden="true" />내 PC · 무료
        </button>
        <button
          type="button"
          :class="tab"
          :aria-pressed="external"
          :disabled="busy"
          @click="external = true"
        >
          <Cloud :size="15" aria-hidden="true" />Google Gemini · 유료
        </button>
      </div>
      <div
        v-if="!external"
        role="group"
        aria-label="로컬 영상 방식"
        class="-mt-2 grid grid-cols-3 border-b border-white/10"
      >
        <button
          type="button"
          aria-description="Depth Anything V2"
          :aria-pressed="local === 'depth'"
          :disabled="busy"
          :class="localTab"
          @click="local = 'depth'"
        >
          빠른 입체 효과
          <span aria-hidden="true" class="text-xs font-normal"
            ><span class="hidden sm:inline">Depth Anything V2</span
            ><span class="sm:hidden">Depth V2</span></span
          >
        </button>
        <button
          type="button"
          aria-description="Wan"
          :aria-pressed="local === 'wan'"
          :disabled="busy"
          :class="localTab"
          @click="local = 'wan'"
        >
          AI 동작 생성
          <span aria-hidden="true" class="text-xs font-normal">Wan</span>
        </button>
        <button
          type="button"
          :aria-pressed="local === 'framing'"
          :disabled="busy"
          :class="localTab"
          @click="local = 'framing'"
        >
          세로 구도
          <span aria-hidden="true" class="text-xs font-normal">9:16 · FHD</span>
        </button>
      </div>
      <p
        v-if="!external && local === 'wan' && !busy && !task?.active"
        class="text-[13px] leading-relaxed break-keep text-zinc-300"
      >
        파도가 밀려오거나 구름이 흐르는 동작을 AI가 새로 그려요. 컷마다 수 분
        이상 걸릴 수 있어요.
      </p>
      <component
        :is="
          external
            ? ExternalVideo
            : local === 'wan'
              ? DeviceWan
              : local === 'framing'
                ? DeviceFraming
                : DeviceDepth
        "
        v-bind="external ? {} : { actions }"
        :endpoint="endpoint"
        :revision="revision"
        :photo-source="photoSource"
        @busy="busy = $event"
        @status="onStatus"
        @top="top"
      >
        <template #result="{ value, index }">
          <GeneratedVideo
            :key="value.id"
            :endpoint="endpoint"
            :original="original"
            :result="value"
            @version-ready="newVersion = $event"
            :first="cuts[index]?.startSecond ?? 0"
          />
        </template>
      </component>
      <button
        type="button"
        class="min-h-8 cursor-pointer text-[13px] font-medium text-zinc-300 hover:underline"
        @click="modal?.close()"
      >
        {{ busy && external ? '다음 전송 멈추고 닫기' : '편집기로 돌아가기' }}
      </button>
    </template>
  </DeviceDialog>
</template>
