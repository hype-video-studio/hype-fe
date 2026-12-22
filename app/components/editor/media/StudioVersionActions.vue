<script setup lang="ts">
import { computed } from 'vue';
import { RotateCcw } from '@lucide/vue';
import GenerationTime from '~/components/editor/GenerationTime.vue';
import { videoProviderName, type StudioView } from '#shared/studio';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import { action } from '~/utils/editor/studioStyles';
import type { createMediaCards } from '~/utils/editor/mediaCards';
const props = defineProps<{
  versions: StudioVersions;
  status: StudioView['status'];
  generating: boolean;
  canRedo: boolean;
  selectedMedia: number;
  mediaCards: ReturnType<typeof createMediaCards>;
}>();
const emit = defineEmits<{ publish: [id: string]; confirm: [] }>();
const {
  viewingAttempt,
  displayedVersion,
  displayDefault,
  redoPlan,
  redo,
  requestCount,
  redoWork,
  redoEstimate
} = props.versions;
const selectedRedo = computed(() =>
  redoPlan.value?.clips.find((clip) => clip.index === props.selectedMedia)
);
const redoSelection = computed(() =>
  redo.value && redo.value.choice !== 'full'
    ? props.mediaCards[redo.value.choice.index]
    : undefined
);
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD'
});
const newRequestId = () => crypto.randomUUID();
</script>
<template>
  <div
    class="shrink-0 space-y-2 border-t border-(--edit-separator) px-3 py-2 text-xs"
  >
    <output v-if="viewingAttempt" class="block text-(--edit-secondary)">{{
      status === 'VIDEO_PENDING'
        ? '새 클립을 준비하고 있어요. 뷰어에서는 기본 영상을 재생해요.'
        : '새 버전 생성이 보류됐어요. 기본 영상은 계속 재생할 수 있어요.'
    }}</output><button
      v-if="displayedVersion && !displayDefault"
      :class="`${action} whitespace-nowrap`"
      type="button"
      aria-label="이 버전을 기본으로"
      :disabled="generating"
      @click="() => displayedVersion && emit('publish', displayedVersion.id)"
    >
      <span class="sm:hidden">기본으로</span>
      <span class="hidden sm:inline">이 버전을 기본으로</span></button
    ><template
      v-if="
        displayDefault &&
        redoPlan &&
        (status === 'COMPLETE' || status === 'VIDEO_FAILED')
      "
      ><div v-if="redo" class="space-y-2" aria-label="다시 만들기 범위">
        <p>
          {{
            redo.choice === 'full'
              ? '전체 영상'
              : `컷 ${redo.choice.cuts.map((index) => index + 1).join(', ')}`
          }}
          · {{ requestCount }}건 요청
          <span v-if="redoWork">· 요청 영상 길이 {{ redoWork.seconds }}초</span>
        </p>
        <GenerationTime :estimate="redoEstimate" />
        <p
          v-if="
            redoSelection &&
            redoWork &&
            redoWork.seconds > redoSelection.end - redoSelection.start
          "
          class="text-(--edit-secondary)"
        >
          선택한 클립 {{ redoSelection.end - redoSelection.start }}초와 연결
          구간을 함께 다시 만들어요.
        </p>
        <p
          v-if="redoWork?.estimatedUsd != null"
          class="text-(--edit-secondary)"
        >
          영상 예상 정가 {{ usd.format(redoWork.estimatedUsd) }}
        </p>
        <p class="break-words text-(--edit-secondary)">
          {{ videoProviderName(redoPlan.provider) }}
        </p>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            class="cursor-pointer px-2 py-1 text-(--edit-secondary)"
            @click="() => (redo = null)"
            :disabled="generating"
          >
            취소</button
          ><button
            type="button"
            :class="action"
            :disabled="!canRedo || !requestCount"
            @click="emit('confirm')"
          >
            새 버전 만들기
          </button>
        </div>
      </div>
      <template v-else
        ><button
          type="button"
          :class="`${action} w-full`"
          :disabled="!canRedo || !selectedRedo"
          @click="
            () =>
              selectedRedo &&
              (redo = {
                choice: selectedRedo,
                requestId: newRequestId()
              })
          "
        >
          <RotateCcw :size="13" aria-hidden="true" /> 선택 클립 다시 만들기
        </button>
        <p v-if="!redoPlan.available" class="text-(--edit-secondary)">
          영상 생성 서비스에 연결되면 다시 만들 수 있어요.
        </p>
        <template v-else
          ><p v-if="canRedo && !selectedRedo" class="text-(--edit-secondary)">
            이 클립의 기존 영상과 현재 모델을 함께 사용할 수 없어요.
          </p></template
        ><button
          type="button"
          class="cursor-pointer px-1 py-1 text-(--edit-secondary) underline-offset-4 hover:underline disabled:opacity-45"
          :disabled="!canRedo || !redoPlan.fullRequests"
          @click="
            () =>
              (redo = {
                choice: 'full',
                requestId: newRequestId()
              })
          "
        >
          전체 다시 만들기
        </button></template
      ></template
    >
  </div>
</template>
