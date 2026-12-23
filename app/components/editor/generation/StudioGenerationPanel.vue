<script setup lang="ts">
import { useVideoQuota } from '~/composables/useVideoQuota';

import { shallowRef, useId, toRefs } from 'vue';
import { LoaderCircle } from '@lucide/vue';
import VideoGeneration from './VideoGeneration.vue';
import StudioVideoAction from './StudioVideoAction.vue';
import GenerationTime from '~/components/editor/GenerationTime.vue';
import { timecode } from '#shared/studio';
import StudioGenerationReview from './StudioGenerationReview.vue';
import { action } from '~/utils/editor/studioStyles';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import type { StudioPhotos } from '~/composables/editor/useStudioPhotos';
import type { StudioEditorProps } from '~/types/studioEditor';
import type { StudioGeneration } from '~/composables/editor/useStudioGeneration';
const props = defineProps<{
  project: Pick<
    StudioEditorProps,
    | 'url'
    | 'view'
    | 'script'
    | 'selection'
    | 'generating'
    | 'error'
    | 'saving'
    | 'uploading'
    | 'recovering'
    | 'onGenerate'
    | 'onRetryScript'
    | 'onRetryPhotos'
    | 'onRecover'
  >;
  generation: StudioGeneration;
  versions: StudioVersions;
  photos: StudioPhotos;
  desktop: boolean;
  mobileJobs: HTMLDivElement | null;
  draft: boolean;
  storyboardDirty: boolean;
  saveError: string;
  hasMusicTracks: boolean;
}>();
const emit = defineEmits<{
  inspectCut: [index: number];
  versionReady: [id: string];
  pause: [];
}>();
const notice = defineModel<string>('notice', { required: true });
const {
  url,
  view,
  script,
  selection,
  generating,
  error,
  saving,
  uploading,
  recovering,
  onRetryScript,
  onRetryPhotos,
  onRecover
} = toRefs(props.project);
const { complete, attempt, displayDefault, versionQuery } = props.versions;
const {
  cuts,
  photoSrc,
  resetPhotoFailures,
  unreadablePhotos,
  readyCards,
  materials,
  unassignedPhotos,
  missing,
  preparationPercent,
  preparationLabel,
  photoRecovery,
  unsupportedLocalPhotos
} = props.photos;
const {
  review,
  audioRecoverable,
  busy,
  preparing,
  photoVideoPending,
  retryCards,
  videoPlan,
  cannotGroup,
  editable,
  runningEstimate,
  generationElapsed,
  renderingIndices,
  renderedClips,
  generationPercent,
  generatedMusic,
  missingLyrics,
  generationRevision,
  showVideoAction,
  compareVideoActions,
  canGenerate
} = props.generation;
const { message: quotaMessage, used } = useVideoQuota(
  () => !busy.value && (showVideoAction.value || !!view.value.canGenerateShots)
);
const editHintId = useId();
const generationReview = shallowRef<InstanceType<
  typeof StudioGenerationReview
> | null>(null);
function showGenerationReview() {
  if (quotaMessage.value || !canGenerate.value || !generationRevision.value)
    return;
  emit('pause');
  generationReview.value?.open(generationRevision.value);
}
function approveGeneration(revision: string) {
  if (revision !== generationRevision.value) {
    notice.value = '영상 계획이 바뀌었어요. 새 계획을 확인해 주세요.';
  } else if (!quotaMessage.value && canGenerate.value) {
    props.project.onGenerate(revision);
  }
}
</script>
<template>
  <div
    data-script-footer
    class="max-h-[55%] shrink-0 space-y-2 overflow-y-auto overscroll-contain px-3"
    :class="
      complete && !desktop ? '' : 'border-t border-(--edit-separator) py-2'
    "
  >
    <div v-if="preparing || (review && missing > 0)" class="space-y-1.5 py-1.5">
      <div
        class="flex items-center justify-between gap-2 text-xs text-(--edit-secondary)"
      >
        <span class="inline-flex items-center gap-2"
          ><LoaderCircle
            v-if="preparing"
            :size="13"
            class="shrink-0 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />{{ preparationLabel }}</span
        ><span class="font-medium tabular-nums text-[CanvasText]"
          >{{ preparationPercent }}%</span
        >
      </div>
      <progress
        aria-label="대본과 사진 준비"
        :max="100"
        :value="preparationPercent"
        :aria-valuetext="`${preparationLabel}, ${preparationPercent}%`"
        class="block h-1 w-full appearance-none overflow-hidden rounded-full bg-white/10 [&::-moz-progress-bar]:bg-system-blue [&::-webkit-progress-bar]:bg-white/10 [&::-webkit-progress-value]:bg-system-blue motion-safe:[&::-webkit-progress-value]:transition-[width]"
      />
    </div>
    <p
      v-if="view.status === 'SCRIPT_FAILED' && !generating && !error"
      role="alert"
      class="text-xs text-red-300"
    >
      {{
        view.errorCode === 'SCRIPT_RESPONSE_UNCERTAIN'
          ? '이전 대본 요청의 결과를 확인할 수 없어요. 다시 시도하면 새 요청이 전송돼요.'
          : '대본을 만들지 못했어요.'
      }}
    </p>
    <output
      v-if="saving && !draft"
      class="block text-xs text-(--edit-secondary)"
      >변경 사항 저장 중…</output
    ><template v-else
      ><div
        v-if="unassignedPhotos > 0 && editable && !preparing"
        class="flex flex-wrap items-baseline justify-between gap-1 text-xs"
      >
        <output
          >참조 이미지가 필요한 컷 <span>{{ unassignedPhotos }}</span>개</output
        ><button
          v-if="!draft && !storyboardDirty && script"
          type="button"
          :disabled="photoRecovery?.retry === false"
          class="cursor-pointer text-system-blue-contrast underline underline-offset-4 disabled:cursor-default disabled:opacity-50"
          @click="onRetryPhotos()"
        >
          이미지 다시 준비
        </button>
        <p
          v-if="photoRecovery"
          role="status"
          class="w-full text-(--edit-secondary)"
        >
          {{ photoRecovery.message }}
        </p>
        <p
          v-if="
            view.localMode &&
            photoRecovery?.retry !== false &&
            view.errorCode !== 'IMAGE_RESPONSE_UNCERTAIN'
          "
          class="w-full text-(--edit-secondary)"
        >
          실제 사진을 찾지 못하면 OpenAI 생성 비용이 발생할 수 있어요.
        </p>
      </div>
      <div
        v-else-if="retryCards"
        class="flex flex-wrap items-baseline justify-between gap-1 text-xs"
      >
        <p class="text-(--edit-secondary)">
          실제 사진을 찾지 못하면 OpenAI 생성 비용이 발생할 수 있어요.
        </p>
        <button
          type="button"
          class="cursor-pointer text-system-blue-contrast underline underline-offset-4"
          @click="onRetryPhotos(true)"
        >
          글자 카드 대신 사진 찾기
        </button>
      </div>
      <template v-else
        ><div
          v-if="!preparing && unreadablePhotos > 0"
          class="flex flex-wrap items-baseline justify-between gap-1 text-xs"
        >
          <output>사진을 불러오지 못한 컷 {{ unreadablePhotos }}개</output
          ><button
            type="button"
            class="cursor-pointer text-system-blue-contrast underline underline-offset-4"
            @click="resetPhotoFailures"
          >
            사진 다시 불러오기
          </button>
        </div>
        <template v-else
          ><output
            v-if="notice"
            class="block text-xs text-(--edit-secondary)"
            >{{ notice }}</output
          ></template
        ></template
      ></template
    >
    <p
      v-if="
        !view.localMode &&
        missingLyrics &&
        editable &&
        !draft &&
        view.videoRevision
      "
      class="text-xs text-(--edit-secondary)"
    >
      가사를 비우면 허밍이 들어간 노래로 만들어요.
    </p>
    <p v-if="draft" :id="editHintId" class="text-xs text-(--edit-secondary)">
      대본을 저장하거나 수정을 취소한 뒤 영상을 만들 수 있어요.
    </p>
    <p v-if="cannotGroup" class="text-xs text-(--edit-secondary)">
      현재 영상 모델의 한도 안에서 컷을 묶을 수 없어요.
    </p>
    <p
      v-if="unsupportedLocalPhotos && editable"
      class="text-xs text-(--edit-secondary)"
    >
      이 서버에서는 AI 이미지와 업로드 사진을 영상 모델에 전달할 수 없어요. 공개
      HTTPS 이미지 경로가 필요해요.
    </p>
    <p
      v-if="!view.localMode && !!videoPlan?.continuityBreaks?.length && review"
      class="text-xs text-(--edit-secondary)"
    >
      {{ videoPlan.continuityBreaks.map(timecode).join(' · ') }}에서 영상 요청이
      나뉘어요.
    </p>
    <GenerationTime
      v-if="busy && runningEstimate && view.errorCode !== 'QUEUE_FULL'"
      :estimate="runningEstimate"
      :label="photoVideoPending ? '전체 합성 예상 시간' : '남은 구간 예상 시간'"
      :elapsed="generationElapsed"
    />
    <output
      v-if="photoVideoPending"
      class="block text-sm text-system-blue-contrast"
      >{{
        generatedMusic
          ? '이 PC에서 연주곡과 FHD 영상을 만들고 있어요…'
          : '이 PC에서 사진을 FHD 영상으로 합치고 있어요…'
      }}</output
    >
    <output v-else-if="busy" class="block text-xs text-(--edit-secondary)"
      ><span v-if="renderingIndices.length > 0" class="mb-1 block tabular-nums"
        >{{ attempt ? '새 클립' : '영상' }} {{ renderedClips }} /{{ ' '
        }}{{ renderingIndices.length }} 완료 · {{ generationPercent }}%</span
      ><progress
        v-if="renderingIndices.length > 0"
        :value="generationPercent"
        max="100"
        aria-label="영상 클립 진행률"
        class="mb-1 block h-1 w-full accent-system-blue"
      />{{
        view.errorCode === 'QUEUE_FULL'
          ? videoPlan && videoPlan.readySegments === videoPlan.segments.length
            ? '음악 모델 대기열이 가득 찼어요. 자리가 나면 이어서 요청해요.'
            : '영상 모델 대기열이 가득 찼어요. 자리가 나면 이어서 요청해요.'
          : view.totalAssets > 0 && view.readyAssets >= view.totalAssets
            ? '영상 파일을 합치는 중이에요.'
            : view.errorCode === 'RESULT_RETRY'
              ? '접수된 작업의 결과 확인을 다시 시도하고 있어요.'
              : videoPlan?.segmentStatuses?.includes('SUBMITTED')
                ? '영상 모델에서 생성 결과를 기다리는 중이에요.'
                : view.totalAssets > 0 &&
                    videoPlan &&
                    videoPlan.readySegments === videoPlan.segments.length
                  ? '음악을 생성하는 중이에요.'
                  : view.status === 'VIDEO_PENDING'
                    ? '생성 요청을 접수했어요. 영상 모델에 전달할 차례를 기다리고 있어요.'
                    : '영상 생성 요청을 보내는 중이에요.'
      }}</output
    >
    <p
      v-if="
        error ||
        (!draft && saveError) ||
        (!view.localMode && view.status === 'VIDEO_FAILED') ||
        view.status === 'VIDEO_UNCERTAIN'
      "
      role="alert"
      class="text-xs text-red-300"
    >
      {{
        error ||
        (!draft && saveError) ||
        (view.status === 'VIDEO_UNCERTAIN'
          ? '외부 모델의 접수 여부를 확인할 수 없어요.'
          : view.errorCode === 'MUSIC_FAILED'
            ? '음악 생성을 완료하지 못했어요. 무음이나 MP3를 선택해 이어서 만들 수 있어요.'
            : view.errorCode === 'VIDEO_QUOTA_EXHAUSTED'
              ? '무료 영상 할당량을 다 썼어요. 완성된 클립은 저장되어 있어요.'
              : '영상 생성을 완료하지 못했어요.')
      }}
    </p>
    <details
      v-if="
        view.status === 'VIDEO_UNCERTAIN' &&
        view.videoRevision &&
        !audioRecoverable
      "
      class="text-xs text-(--edit-secondary)"
    >
      <summary class="cursor-pointer">외부 요청 확인</summary>
      <p class="mt-1">
        제공자 작업 내역에서 해당 요청이 접수되지 않았음을 확인한 경우에만
        선택해 주세요.
      </p>
      <button
        type="button"
        class="mt-2 min-h-8 cursor-pointer text-system-blue-contrast underline underline-offset-4"
        :disabled="recovering"
        @click="onRecover"
      >
        미접수 확인
      </button>
    </details>
    <p
      v-if="view.localMode && review && script && !draft && !busy && !notice"
      class="text-[13px] leading-relaxed text-(--edit-secondary)"
    >
      <span
        v-if="view.status === 'VIDEO_FAILED'"
        class="mb-1 block text-system-blue-contrast"
      >
        {{
          view.errorCode === 'LOCAL_COMPOSE_FAILED'
            ? '영상을 합치지 못했어요. 사진과 음원, 저장 공간을 확인한 뒤 다시 시도해 주세요.'
            : view.errorCode === 'MUSIC_FAILED'
              ? '연주곡을 만들지 못했어요. 메모리를 확인하거나 무음 또는 내 MP3로 바꿔 주세요.'
              : '이전 생성이 중단됐어요. 저장된 사진을 사용해 이 PC에서 이어서 만들 수 있어요.'
        }}
      </span>
      <span v-if="view.creation?.scriptSource === 'openai'"
        >OpenAI 대본 ·
      </span>
      {{ materials }} · 30초 ·
      {{
        view.uploadedAudio
          ? '내 MP3'
          : generatedMusic
            ? 'AI 연주곡 생성 예정'
            : '원본 무음'
      }}<span v-if="hasMusicTracks"> · 음악 트랙은 편집본에 포함돼요.</span
      ><span v-if="readyCards && editable" class="block"
        >이전 글자 카드는 사진 후보에서 교체하거나 내 사진을 올릴 수
        있어요.</span
      >
    </p>
    <div class="flex flex-wrap justify-end gap-2">
      <template v-if="view.status === 'SCRIPT_FAILED' && !preparing">
        <p
          v-if="view.localMode && view.creation?.openAiScript === false"
          role="alert"
          class="text-sm text-amber-200"
        >
          대본 작성 서비스에 연결할 수 없어요. 연결 후 새로고침해 주세요.
        </p>
        <button v-else :class="action" type="button" @click="onRetryScript()">
          대본 다시 시도
        </button>
      </template>
      <p
        v-if="view.localMode && view.canGenerateShots && !displayDefault"
        class="text-xs leading-relaxed text-(--edit-secondary)"
      >
        이 버전에 AI 효과를 적용하려면 먼저 기본으로 설정해 주세요.
      </p>
      <p v-if="quotaMessage" role="status" class="text-sm text-zinc-300">
        {{ quotaMessage }}
      </p>
      <StudioVideoAction
        v-if="compareVideoActions"
        mode="photos"
        :score="generatedMusic"
        :retry="view.status === 'VIDEO_FAILED'"
        :hint="draft ? editHintId : undefined"
        :disabled="!!quotaMessage || !canGenerate"
        @click="showGenerationReview"
      />
      <VideoGeneration
        v-if="
          view.localMode &&
          displayDefault &&
          view.scriptRevision &&
          script &&
          (view.canGenerateShots ?? (review || view.canCopyStoryboard))
        "
        :key="url + (view.generationRevision ?? view.scriptRevision)"
        :compare="!!compareVideoActions"
        :score="generatedMusic && !complete"
        @version-ready="emit('versionReady', $event)"
        :endpoint="url"
        :revision="view.generationRevision ?? view.scriptRevision"
        :photo-source="photoSrc"
        :mobile-jobs="mobileJobs"
        :original="complete ? url + '/video' + versionQuery : undefined"
        :cuts="cuts"
        :disabled="
          used ||
          !!draft ||
          storyboardDirty ||
          busy ||
          saving ||
          uploading ||
          preparing
        "
        @pause="emit('pause')"
      />
      <slot />
      <button
        v-if="showVideoAction && !compareVideoActions"
        :class="action"
        type="button"
        @click="showGenerationReview"
        :aria-describedby="draft ? editHintId : undefined"
        :disabled="!!quotaMessage || !canGenerate"
        :aria-busy="busy"
      >
        <LoaderCircle
          v-if="busy"
          class="size-4 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />{{
          busy
            ? '영상 만드는 중'
            : view.status === 'VIDEO_FAILED'
              ? '영상 다시 시도'
              : '영상 생성'
        }}
      </button>
      <StudioGenerationReview
        ref="generationReview"
        :plan="videoPlan"
        :audio-mode="selection.audioMode"
        :uploaded-audio="view.uploadedAudio"
        :can-confirm="!quotaMessage && canGenerate"
        @approve="approveGeneration"
        @inspect-cut="emit('inspectCut', $event)"
      />
    </div>
  </div>
</template>
