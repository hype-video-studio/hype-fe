<script setup lang="ts">
import { computed, shallowRef, useId } from 'vue';
import GenerationTime from '~/components/editor/GenerationTime.vue';
import { planEstimate } from '~/utils/generation/generation-time';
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
const emit = defineEmits<{
  approve: [revision: string];
  inspectCut: [index: number];
}>();
const dialog = shallowRef<HTMLDialogElement | null>(null);
const title = useId();
const quote = shallowRef<{
  revision: string;
  plan: typeof props.plan;
  sound: string;
} | null>(null);
const quotedPlan = computed(() => quote.value?.plan);
const local = computed(() => quotedPlan.value?.provider === 'local-photo');
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 6
});
const requests = computed(() => {
  const current = quotedPlan.value;
  if (!current) return [];
  if (!current.segmentStatuses?.length) return current.segments;
  return current.segments.filter((_, index) => {
    const status = current.segmentStatuses?.[index];
    return status === 'WAITING' || status === 'FAILED';
  });
});
const sound = computed(() => {
  if (props.uploadedAudio) return '업로드한 음원';
  if (props.audioMode === 'VOCAL') return 'AI 보컬';
  return props.audioMode === 'INSTRUMENTAL' ? 'AI 배경음악' : '무음';
});

function open(current: string) {
  quote.value = { revision: current, plan: props.plan, sound: sound.value };
  dialog.value?.showModal();
}
function approve() {
  if (!props.canConfirm || !quote.value) return;
  const accepted = quote.value.revision;
  dialog.value?.close();
  emit('approve', accepted);
}
function inspectCut(index: number) {
  dialog.value?.close();
  emit('inspectCut', index);
}
defineExpose({ open });
</script>

<template>
  <dialog
    ref="dialog"
    @close="!dialog?.open && (quote = null)"
    :aria-labelledby="title"
    class="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-xl border border-white/15 bg-[#26262a] px-5 py-4 text-sm text-white backdrop:bg-black/70"
  >
    <h2 :id="title" class="mb-3 font-semibold">영상 생성 계획</h2>
    <p class="text-white/75">
      {{ videoProviderName(quotedPlan?.provider) }} · {{ quote?.sound }}
    </p>
    <p v-if="local" class="mt-2">{{ requests.length }}컷 · 30초 · 세로 FHD</p>
    <p v-else-if="requests.length" class="mt-2">
      새 영상 요청 {{ requests.length }}건 ·
      {{
        quotedPlan?.newWork?.seconds ??
        requests.reduce((total, segment) => total + segment.renderSeconds, 0)
      }}초
    </p>
    <p v-else class="mt-2">저장된 작업을 이어서 진행해요.</p>
    <ol v-if="requests.length" class="mt-2 space-y-1 text-xs text-white/70">
      <li
        v-for="segment in requests"
        :key="segment.startSecond"
        class="flex flex-wrap items-baseline gap-x-1.5"
      >
        <span
          >{{ timecode(segment.startSecond) }}–{{
            timecode(segment.endSecond)
          }}</span
        >
        <button
          v-for="index in new Set(
            segment.shots.map(({ cutIndex }) => cutIndex)
          )"
          :key="index"
          type="button"
          :aria-label="`컷 ${index + 1} 대본과 참조 사진 확인`"
          class="min-h-6 cursor-pointer rounded-sm px-1 text-white underline decoration-white/35 underline-offset-2 hover:decoration-white focus-visible:outline-system-blue"
          @click="inspectCut(index)"
        >
          컷 {{ index + 1 }}
        </button>
      </li>
    </ol>
    <p v-if="local" class="mt-2 text-[13px] leading-relaxed text-zinc-300">
      각 컷을 순서대로 천천히 확대해요.
      <span v-if="quotedPlan?.newAudio"
        >ACE-Step으로 30초 연주곡도 함께 만들어요.</span
      >
      이 작업은 무료예요.
    </p>
    <p v-else-if="quotedPlan?.estimatedTotalUsd != null" class="mt-2">
      이번 요청 예상 정가 {{ usd.format(quotedPlan.estimatedTotalUsd) }}
      <span v-if="quotedPlan.newAudio" class="text-xs text-white/70">
        · 새 음원 1건 포함
      </span>
    </p>
    <div v-else class="mt-2 space-y-1">
      <p v-if="quotedPlan?.newWork?.estimatedUsd != null">
        영상 예상 정가 {{ usd.format(quotedPlan.newWork.estimatedUsd) }}
      </p>
      <p v-else-if="requests.length">영상 요금 확인 필요</p>
      <p v-if="quotedPlan?.newAudio" class="text-xs text-white/70">
        새 음원 1건 ·
        {{
          quotedPlan.newAudio.estimatedUsd == null
            ? '음원 요금 확인 필요'
            : usd.format(quotedPlan.newAudio.estimatedUsd)
        }}
      </p>
    </div>
    <GenerationTime class="mt-3" :estimate="planEstimate(quotedPlan)" />
    <div class="mt-4 flex justify-end gap-2">
      <button
        type="button"
        autofocus
        class="min-h-9 rounded-md px-3 text-white/75 hover:bg-white/10 focus-visible:outline-system-blue"
        @click="dialog?.close()"
      >
        취소
      </button>
      <button
        type="button"
        :disabled="!canConfirm"
        class="min-h-9 rounded-md bg-system-blue px-3 text-xs font-semibold text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-45"
        @click="approve"
      >
        생성 시작
      </button>
    </div>
  </dialog>
</template>
