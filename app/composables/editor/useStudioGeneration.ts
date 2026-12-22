import { isTextCard } from '#shared/studio';
import { getClipProgress } from '~/utils/editor/clipProgress';
import { type Ref, shallowRef, onMounted, computed, watch } from 'vue';
import { useGenerationTimer } from '~/composables/useGenerationTimer';
import {
  photoMovieEstimate,
  planEstimate,
  type TimeEstimate
} from '~/utils/generation/generation-time';
import type { useStoryboardDraft } from '~/composables/editor/useStoryboardDraft';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import type { StudioPhotos } from '~/composables/editor/useStudioPhotos';
import type { StudioEditorProps } from '~/types/studioEditor';
export function useStudioGeneration(
  props: StudioEditorProps,
  versions: StudioVersions,
  photos: StudioPhotos,
  storyboard: ReturnType<typeof useStoryboardDraft>,
  preparing: Ref<boolean>
) {
  const {
    complete,
    displayedVersion,
    viewingAttempt,
    redo,
    redoEstimate,
    attempt,
    renders
  } = versions;
  const { cuts, missing, unassignedPhotos, unsupportedLocalPhotos } = photos;
  const { draft, storyboardDirty } = storyboard;
  const editorReady = shallowRef(false);
  onMounted(() => {
    editorReady.value = true;
  });
  const review = computed(
    () => props.view.status === 'REVIEW' || props.view.status === 'VIDEO_FAILED'
  );
  const audioRecoverable = computed(
    () => props.view.audioRecoverable ?? review.value
  );
  const busy = computed(
    () =>
      !preparing.value &&
      (props.generating || props.view.status === 'VIDEO_PENDING')
  );
  const photoVideoPending = computed(
    () =>
      props.view.localMode &&
      busy.value &&
      (!complete.value || props.view.status === 'VIDEO_FAILED')
  );
  const retryCards = computed(
    () =>
      props.view.localMode &&
      props.view.status === 'REVIEW' &&
      editable.value &&
      !preparing.value &&
      !draft.value &&
      !storyboardDirty.value &&
      Boolean(props.view.scriptRevision) &&
      unassignedPhotos.value === 0 &&
      cuts.value.some((cut) => isTextCard(cut.photo?.url))
  );
  const videoPlan = computed(() =>
    props.view.scriptEditable && missing.value > 0 ? null : props.view.videoPlan
  );
  const mediaSegments = computed(
    () =>
      displayedVersion.value?.segments ??
      (videoPlan.value?.provider === 'local-photo'
        ? undefined
        : videoPlan.value?.segments)
  );
  const progress = computed(() =>
    getClipProgress({
      view: props.view,
      segments: mediaSegments.value,
      version: displayedVersion.value,
      viewingAttempt: viewingAttempt.value,
      submitting: busy.value && props.generating,
      photoVideoPending: Boolean(photoVideoPending.value),
      cutCount: cuts.value.length
    })
  );
  const cannotGroup = computed(
    () =>
      !props.view.localMode &&
      props.view.scriptEditable &&
      missing.value === 0 &&
      props.view.videoPlan === null
  );
  const editable = computed(
    () => props.view.scriptEditable && !busy.value && !props.uploading
  );
  // Keep the approved workload fixed while the server marks individual clips ready.
  // A reloaded page knows what remains, but not the original time of submission.
  const runningEstimate = shallowRef<TimeEstimate>();
  const generationElapsed = useGenerationTimer(() => busy.value);
  watch(
    busy,
    (running) => {
      runningEstimate.value = !running
        ? undefined
        : photoVideoPending.value
          ? photoMovieEstimate(
              !props.view.uploadedAudio &&
                props.selection.audioMode === 'INSTRUMENTAL'
            )
          : redo.value
            ? redoEstimate.value
            : planEstimate(videoPlan.value);
    },
    { immediate: true }
  );

  const renderingIndices = computed(() =>
    attempt.value
      ? (renders.value?.replacedSegments ?? [])
      : (videoPlan.value?.segments.map((_, index) => index) ?? [])
  );
  const renderedClips = computed(
    () =>
      renderingIndices.value.filter(
        (index) => videoPlan.value?.segmentStatuses?.[index] === 'READY'
      ).length
  );
  const generationPercent = computed(() => {
    const indices = renderingIndices.value;
    if (!indices.length) return 0;
    const plan = videoPlan.value;
    const total = indices.reduce(
      (sum, index) =>
        sum +
        (plan?.segmentProgress?.[index] ??
          (plan?.segmentStatuses?.[index] === 'READY' ? 100 : 0)),
      0
    );
    return Math.floor(total / indices.length);
  });
  const generatedMusic = computed(
    () => !props.view.uploadedAudio && props.selection.audioMode !== 'SILENT'
  );
  const lyrics = computed(
    () => props.selection.audioMode === 'VOCAL' && generatedMusic.value
  );
  const missingLyrics = computed(
    () =>
      Boolean(props.script) &&
      lyrics.value &&
      cuts.value.every((cut) => !cut.lyric?.trim())
  );
  const generationRevision = computed(
    () => props.view.videoRevision ?? props.view.scriptRevision
  );
  const showVideoAction = computed(
    () =>
      !preparing.value &&
      !!props.script &&
      props.view.status !== 'SCRIPT_FAILED' &&
      (!complete.value || props.view.status === 'VIDEO_FAILED')
  );
  const compareVideoActions = computed(
    () => props.view.localMode && showVideoAction.value && !busy.value
  );
  const canGenerate = computed(
    () =>
      Boolean(generationRevision.value) &&
      editorReady.value &&
      !draft.value &&
      !storyboardDirty.value &&
      review.value &&
      (!props.view.scriptEditable || missing.value === 0) &&
      !cannotGroup.value &&
      !unsupportedLocalPhotos.value &&
      (props.view.localMode ||
        !missingLyrics.value ||
        Boolean(props.view.videoRevision)) &&
      !busy.value &&
      !props.uploading &&
      !props.saving &&
      !props.recovering
  );

  return {
    review,
    audioRecoverable,
    busy,
    preparing,
    photoVideoPending,
    retryCards,
    videoPlan,
    mediaSegments,
    progress,
    cannotGroup,
    editable,
    runningEstimate,
    generationElapsed,
    renderingIndices,
    renderedClips,
    generationPercent,
    generatedMusic,
    lyrics,
    missingLyrics,
    generationRevision,
    showVideoAction,
    compareVideoActions,
    canGenerate
  };
}
export type StudioGeneration = ReturnType<typeof useStudioGeneration>;
