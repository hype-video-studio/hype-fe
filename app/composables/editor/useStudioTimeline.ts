import { useStudioCaptions } from './useStudioCaptions';
import { shallowRef, computed, watch } from 'vue';
import { type Script, type StudioView } from '#shared/studio';
import type StudioExportReview from '~/components/editor/StudioExportReview.vue';
import { useVisualMedia } from '~/composables/editor/useVisualMedia';
import { type ExportResolution } from '#shared/studio-audio';
import type { AudioEditor } from '~/composables/editor/useAudioEditor';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
export function useStudioTimeline(
  props: { url: string; script: Script | null; view: StudioView },
  versions: StudioVersions,
  playback: StudioPlayback,
  pictureTimeline: PictureTimeline,
  audioEditor: AudioEditor,
  openCaptionEditor: () => void
) {
  const { timelineEndpoint, effectiveVersion } = versions;
  const { stopPlayback } = playback;
  const selectedPicture = shallowRef<string | null>(null);
  const selectedAudio = shallowRef<string | null>(null);
  const draggingAudio = shallowRef(false);
  const visualEndpoint = computed(() =>
    timelineEndpoint.value ? props.url + '/timeline/media' : null
  );
  const visualMedia = useVisualMedia(() => visualEndpoint.value);
  const mobileMusic = shallowRef<HTMLDivElement | null>(null);
  const timelineViewport = shallowRef<HTMLDivElement | null>(null);
  const exporting = shallowRef(false);
  const savingTimeline = shallowRef(false);
  const historyTrack = shallowRef<'picture' | 'audio'>('picture');
  watch(
    () => audioEditor.ready && !pictureTimeline.loading,
    (ready) => {
      if (ready && audioEditor.dirty && !pictureTimeline.dirty)
        historyTrack.value = 'audio';
    }
  );
  const activeHistory = computed(() =>
    historyTrack.value === 'audio' && audioEditor.ready
      ? audioEditor
      : pictureTimeline
  );
  // A single conversation turn can change both independent history stacks. Keep the
  // next undo/redo together only while both entries are still at the top.
  const pairedHistory = shallowRef<'undo' | 'redo' | null>(null);
  watch(
    [() => pictureTimeline.draft, () => audioEditor.draft],
    () => {
      pairedHistory.value = null;
    },
    { flush: 'sync' }
  );
  function stepHistory(direction: 'undo' | 'redo') {
    if (timelineBusy.value) return;
    if (pairedHistory.value !== direction) {
      activeHistory.value[direction]();
      return;
    }
    const allowed = direction === 'undo' ? 'canUndo' : 'canRedo';
    if (
      !pictureTimeline[allowed] ||
      !audioEditor[allowed] ||
      pictureTimeline.loading
    )
      return;
    pictureTimeline[direction]();
    audioEditor[direction]();
    pairedHistory.value = direction === 'undo' ? 'redo' : 'undo';
  }
  const timelineHistory = computed(() => ({
    canUndo:
      pairedHistory.value === 'undo'
        ? pictureTimeline.canUndo && audioEditor.canUndo
        : activeHistory.value.canUndo,
    canRedo:
      pairedHistory.value === 'redo'
        ? pictureTimeline.canRedo && audioEditor.canRedo
        : activeHistory.value.canRedo,
    undo: () => stepHistory('undo'),
    redo: () => stepHistory('redo')
  }));
  const timelineBusy = computed(
    () =>
      exporting.value ||
      savingTimeline.value ||
      pictureTimeline.saving ||
      visualMedia.uploading ||
      Boolean(audioEditor.operation)
  );

  const captions = useStudioCaptions(
    props,
    versions,
    playback,
    pictureTimeline,
    audioEditor,
    timelineBusy,
    historyTrack,
    openCaptionEditor
  );
  const { captionChanged, applyCaption } = captions;
  const canSavePicture = computed(
    () =>
      (pictureTimeline.dirty || captionChanged.value) &&
      !pictureTimeline.conflict
  );
  const canSaveAudio = computed(
    () => audioEditor.dirty && !audioEditor.conflict
  );
  async function saveTimeline() {
    if (timelineBusy.value || !applyCaption()) return;
    const endpoint = timelineEndpoint.value;
    savingTimeline.value = true;
    try {
      if (canSavePicture.value && !(await pictureTimeline.persist())) return;
      if (endpoint === timelineEndpoint.value && canSaveAudio.value) {
        await audioEditor.commit();
      }
    } finally {
      savingTimeline.value = false;
    }
  }

  const exportReview = shallowRef<InstanceType<typeof StudioExportReview>>();
  function readyToExport() {
    return (
      !timelineBusy.value &&
      audioEditor.ready &&
      !pictureTimeline.loading &&
      applyCaption()
    );
  }
  function reviewExport() {
    if (!readyToExport()) return;
    stopPlayback();
    exportReview.value?.show();
  }
  async function downloadEdit(
    burnCaptions: boolean,
    bundle: boolean,
    resolution: ExportResolution
  ) {
    if (!readyToExport()) return;
    exporting.value = true;
    const source = timelineEndpoint.value;
    const version = effectiveVersion.value ?? null;
    try {
      const picture = pictureTimeline.draft
        ? await pictureTimeline.persist()
        : null;
      if (
        source !== timelineEndpoint.value ||
        (pictureTimeline.draft && !picture)
      )
        return;
      const saved = await audioEditor.commit({
        version,
        burnCaptions,
        resolution,
        bundle,
        timelineRevision: picture?.revision
      });
      if (saved) exportReview.value?.close();
    } finally {
      exporting.value = false;
    }
  }

  return {
    captions,
    pictureTimeline,
    audioEditor,
    visualEndpoint,
    visualMedia,
    selectedPicture,
    selectedAudio,
    draggingAudio,
    mobileMusic,
    timelineViewport,
    historyTrack,
    timelineHistory,
    pairedHistory,
    canSavePicture,
    canSaveAudio,
    timelineBusy,
    savingTimeline,
    saveTimeline,
    exporting,
    exportReview,
    reviewExport,
    downloadEdit
  };
}
export type StudioTimeline = ReturnType<typeof useStudioTimeline>;
