import { type Ref, shallowRef, computed, watch } from 'vue';
import { type Script, type StudioView } from '#shared/studio';
import { useCaptionForm } from '~/composables/editor/useCaptionForm';
import type { SoundSource } from '~/utils/device/audio';
import {
  EDITOR_FPS as fps,
  TOTAL_FRAMES,
  audioMediaUrl
} from '#shared/studio-audio';
import {
  captionFileName,
  captionsFile,
  timelineCaptions,
  normalizeCaptionTrack,
  CAPTION_MEDIA_DRAG,
  type CaptionDrag,
  type CaptionCue
} from '#shared/studio-timeline';
import { visualDropFrame } from '#shared/studio-visual';
import type { AudioEditor } from '~/composables/editor/useAudioEditor';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
export function useStudioCaptions(
  props: { url: string; script: Script | null; view: StudioView },
  versions: StudioVersions,
  playback: StudioPlayback,
  pictureTimeline: PictureTimeline,
  audioEditor: AudioEditor,
  timelineBusy: Ref<boolean>,
  historyTrack: Ref<'picture' | 'audio'>,
  openCaptionEditor: () => void
) {
  const { timelineEndpoint, versionQuery, effectiveVersion } = versions;
  const { seek, recordedSound } = playback;
  const captionVisible = shallowRef(true);
  const speechSources = computed<SoundSource[]>(() => {
    const sources: SoundSource[] = [];
    if (recordedSound.value || props.view.uploadedAudio) {
      const retimed = pictureTimeline.positions.some(
        ({ clip }) => clip.playFrames != null
      );
      sources.push({
        label: recordedSound.value
          ? '영상의 현장음 · 편집 순서'
          : '원본 오디오 · 편집 순서',
        url: props.url + '/video' + versionQuery.value,
        // A re-timed cut must use the server's pitch-preserving audio. Its
        // output clock is already in edit order, so do not trim it twice.
        ...(retimed && {
          prepare: playback.preparePicture,
          signature: playback.pictureSignature.value
        }),
        spans: pictureTimeline.positions.map(
          ({ clip, startFrame, endFrame }) => ({
            startFrame,
            sourceInFrame: clip.sourceInFrame,
            durationFrames: endFrame - startFrame
          })
        )
      });
    }
    for (const media of audioEditor.media) {
      const spans = audioEditor.draft.clips
        .filter(
          (clip) => clip.mediaId === media.id && !clip.muted && clip.volume > 0
        )
        .map(({ sourceInFrame, startFrame, durationFrames }) => ({
          sourceInFrame,
          startFrame,
          durationFrames
        }));
      sources.push({
        label: media.name + (spans.length ? ' · 배치한 구간' : ' · 처음부터'),
        url: audioMediaUrl(props.url, media.id),
        spans
      });
    }
    return sources;
  });
  const projectPlaces = computed(() =>
    Array.from(
      new Set(props.script?.cuts.map((c) => c.place).filter(Boolean) ?? [])
    )
  );
  const captionCues = computed(
    () =>
      pictureTimeline.draft?.captions ??
      timelineCaptions(
        pictureTimeline.draft?.clips ?? [],
        pictureTimeline.view?.sourceCuts ?? []
      )
  );
  const {
    form: captionForm,
    changed: captionChanged,
    preview: captionPreview,
    error: captionError,
    flush: flushCaption
  } = useCaptionForm(
    () => timelineEndpoint.value,
    () => captionCues.value,
    () => pictureTimeline.draft?.durationFrames
  );
  function applyCaption() {
    if (!captionForm.value) return true;
    if (
      pictureTimeline.conflict ||
      timelineBusy.value ||
      !pictureTimeline.draft
    )
      return false;
    if (flushCaption(updateCaptions)) return true;
    openCaptionEditor();
    return false;
  }
  const captionsEnabled = computed(
    () => pictureTimeline.draft?.captionsEnabled !== false
  );
  const captionTrack = computed(() =>
    captionsEnabled.value ? captionCues.value : []
  );
  const captionPlacementError = shallowRef('');
  watch(timelineEndpoint, () => {
    captionPlacementError.value = '';
  });
  function updateCaptions(captions: CaptionCue[] | null) {
    historyTrack.value = 'picture';
    captionPlacementError.value = '';
    pictureTimeline.edit({ captions });
  }

  function toggleCaptions() {
    historyTrack.value = 'picture';
    captionPlacementError.value = '';
    const enabled = !captionsEnabled.value;
    pictureTimeline.edit({ captionsEnabled: enabled });
    if (enabled) captionVisible.value = true;
  }

  function startCaptionDrag(event: DragEvent, cue: CaptionCue) {
    if (
      timelineBusy.value ||
      pictureTimeline.conflict ||
      !event.dataTransfer ||
      !timelineEndpoint.value
    )
      return;
    const payload: CaptionDrag = {
      startFrame: cue.startFrame,
      scope: timelineEndpoint.value
    };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(CAPTION_MEDIA_DRAG, JSON.stringify(payload));
  }

  function acceptsCaption(event: DragEvent) {
    return (
      !timelineBusy.value &&
      !pictureTimeline.conflict &&
      captionsEnabled.value &&
      event.dataTransfer?.types.includes(CAPTION_MEDIA_DRAG)
    );
  }
  function allowCaptionDrop(event: DragEvent) {
    if (!event.dataTransfer || !acceptsCaption(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }
  function dropCaption(event: DragEvent) {
    if (!event.dataTransfer || !acceptsCaption(event)) return;
    event.preventDefault();
    const frame = visualDropFrame(event, pictureTimeline.draft?.durationFrames);
    if (frame === null) return;
    try {
      const payload: CaptionDrag = JSON.parse(
        event.dataTransfer.getData(CAPTION_MEDIA_DRAG)
      );
      if (payload.scope !== timelineEndpoint.value) return;
      const cue = captionTrack.value.find(
        (item) => item.startFrame === payload.startFrame
      );
      if (!cue) return;
      const startFrame = Math.min(
        frame,
        (pictureTimeline.draft?.durationFrames ?? TOTAL_FRAMES) -
          (cue.endFrame - cue.startFrame)
      );
      if (startFrame === cue.startFrame) return;
      const endFrame = startFrame + cue.endFrame - cue.startFrame;
      updateCaptions(
        normalizeCaptionTrack(
          captionTrack.value.map((item) =>
            item === cue ? { ...item, startFrame, endFrame } : item
          ),
          pictureTimeline.draft?.durationFrames
        )
      );
      seek(startFrame / fps);
    } catch (error) {
      if (!(error instanceof SyntaxError))
        captionPlacementError.value = (error as Error).message;
    }
  }

  function downloadCaptions() {
    if (!applyCaption() || !captionTrack.value.length) return;
    const captions = captionsFile(captionTrack.value);
    const url = URL.createObjectURL(new Blob([captions], { type: 'text/vtt' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = captionFileName(
      props.script?.title ?? '',
      effectiveVersion.value
    );
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    captionForm,
    captionChanged,
    captionCues,
    captionError,
    captionPlacementError,
    captionPreview,
    captionVisible,
    captionTrack,
    captionsEnabled,
    applyCaption,
    updateCaptions,
    toggleCaptions,
    startCaptionDrag,
    allowCaptionDrop,
    dropCaption,
    downloadCaptions,
    speechSources,
    projectPlaces
  };
}
