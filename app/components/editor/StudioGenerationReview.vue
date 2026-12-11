<script setup lang="ts">
import { computed, shallowRef, useId } from 'vue';
import {
  timecode,
  videoProviderName,
  type AudioMode,
  type VideoPlan
} from '#shared/studio';

const props = defineProps<{
  plan: VideoPlan | null | undefined;
  audioMode: AudioMode;
  uploadedAudio: boolean;
  canConfirm: boolean;
}>();
const emit = defineEmits<{ approve: [revision: string] }>();
const dialog = shallowRef<HTMLDialogElement | null>(null);
const title = useId();
const revision = shallowRef<string | null>(null);
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD'
});
const requests = computed(() => {
  const plan = props.plan;
  if (!plan) return [];
  if (!plan.segmentStatuses?.length) return plan.segments;
  return plan.segments.filter((_, index) => {
    const status = plan.segmentStatuses?.[index];
    return status === 'WAITING' || status === 'FAILED';
  });
});
const sound = computed(() => {
  if (props.uploadedAudio) return '업로드한 음원';
  if (props.audioMode === 'VOCAL') return 'AI 보컬';
  return props.audioMode === 'INSTRUMENTAL' ? 'AI 배경음악' : '무음';
});

function open(current: string) {
  revision.value = current;
  dialog.value?.showModal();
}
function approve() {
  if (!props.canConfirm || !revision.value) return;
  const accepted = revision.value;
  dialog.value?.close();
  emit('approve', accepted);
}
defineExpose({ open });
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="title"
    class="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-xl border border-white/15 bg-[#26262a] px-5 py-4 text-sm text-white backdrop:bg-black/70"
  >
    <h2 :id="title" class="mb-3 font-semibold">영상 생성 계획</h2>
    <p class="text-white/75">
      {{ videoProviderName(plan?.provider) }} · {{ sound }}
    </p>
    <p v-if="requests.length" class="mt-2">
      새 영상 요청 {{ requests.length }}건 ·
      {{
        plan?.newWork?.seconds ??
        requests.reduce((total, segment) => total + segment.renderSeconds, 0)
      }}초
    </p>
    <p v-else class="mt-2">저장된 작업을 이어서 진행해요.</p>
    <ol v-if="requests.length" class="mt-2 space-y-1 text-xs text-white/70">
      <li v-for="segment in requests" :key="segment.startSecond">
        {{ timecode(segment.startSecond) }}–{{ timecode(segment.endSecond) }} ·
        {{
          [...new Set(segment.shots.map(({ cutIndex }) => cutIndex + 1))]
            .map((index) => `컷 ${index}`)
            .join(', ')
        }}
      </li>
    </ol>
    <p v-if="plan?.newWork?.estimatedUsd != null" class="mt-2">
      영상 예상 정가 {{ usd.format(plan.newWork.estimatedUsd) }}
    </p>
    <div class="mt-4 flex justify-end gap-2">
      <button
        type="button"
        autofocus
        class="min-h-9 rounded-md px-3 text-white/75 hover:bg-white/10 focus-visible:outline-(--edit-accent)"
        @click="dialog?.close()"
      >
        취소
      </button>
      <button
        type="button"
        :disabled="!canConfirm"
        class="min-h-9 rounded-md bg-(--edit-accent) px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-45"
        @click="approve"
      >
        생성 시작
      </button>
    </div>
  </dialog>
</template>
