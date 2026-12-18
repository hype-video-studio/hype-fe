<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { Clapperboard, Cpu, Cloud } from '@lucide/vue';
import DeviceDialog from '~/components/device/DeviceDialog.vue';
import DeviceDepth from '~/components/device/DeviceDepth.vue';
import ExternalVideo from './ExternalVideo.vue';

defineProps<{
  endpoint: string;
  revision: string;
  photoSource: (index: number) => string;
  disabled: boolean;
}>();
const emit = defineEmits<{ pause: [] }>();
const modal = ref<InstanceType<typeof DeviceDialog>>();
const visible = ref(false);
const external = ref(false);
const tab =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold text-zinc-300 aria-pressed:bg-[#3a3b41] aria-pressed:text-white aria-pressed:shadow-sm disabled:cursor-default';
const busy = ref(false);
function top() {
  void nextTick(() => modal.value?.top());
}
function open() {
  external.value = false;
  visible.value = true;
  emit('pause');
  modal.value?.open();
  top();
}
function closed() {
  visible.value = false;
  busy.value = false;
}
</script>
<template>
  <button
    type="button"
    class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-(--edit-separator) px-2.5 text-xs font-semibold text-zinc-100 hover:bg-white/5 disabled:cursor-default disabled:opacity-45"
    aria-haspopup="dialog"
    :disabled="disabled"
    @click="open"
  >
    <Clapperboard :size="15" aria-hidden="true" />AI 영상 만들기
  </button>
  <DeviceDialog ref="modal" title="AI 영상 만들기" @closed="closed">
    <template v-if="visible">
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
          <Cloud :size="15" aria-hidden="true" />외부 API · 유료
        </button>
      </div>
      <component
        :is="external ? ExternalVideo : DeviceDepth"
        :endpoint="endpoint"
        :revision="revision"
        :photo-source="photoSource"
        @busy="busy = $event"
        @top="top"
      />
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
