<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { Clapperboard } from '@lucide/vue';
import DeviceDialog from '~/components/device/DeviceDialog.vue';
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
const busy = ref(false);
function top() {
  void nextTick(() => modal.value?.top());
}
function open() {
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
    <Clapperboard :size="15" aria-hidden="true" />외부 영상 모델
  </button>
  <DeviceDialog ref="modal" title="외부 영상 생성" @closed="closed">
    <template v-if="visible">
      <ExternalVideo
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
        {{ busy ? '다음 전송 멈추고 닫기' : '무료 편집으로 돌아가기' }}
      </button>
    </template>
  </DeviceDialog>
</template>
