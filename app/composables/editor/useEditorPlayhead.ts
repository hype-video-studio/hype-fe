import { computed, type Ref } from 'vue';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import {
  timelineScriptSegments,
  type CaptionCue
} from '#shared/studio-timeline';
import type { StudioEditorProps } from '~/types/studioEditor';
import type { useStoryboardDraft } from './useStoryboardDraft';
import type { StudioPhotos } from './useStudioPhotos';
import type { StudioPlayback } from './useStudioPlayback';
import type { StudioTimeline } from './useStudioTimeline';

// Translate the playhead into source cuts and captions even after a split or reorder.
export function useEditorPlayhead(
  props: StudioEditorProps,
  storyboard: ReturnType<typeof useStoryboardDraft>,
  photos: StudioPhotos,
  playback: StudioPlayback,
  timeline: StudioTimeline,
  preparing: Ref<boolean>,
  trackFrames: Ref<number>,
  proposedCaptions: Ref<readonly CaptionCue[] | null | undefined>,
  displayCount: () => number | undefined
) {
  const { sourceTime, previewTime, draft } = storyboard;
  const { cuts, hasPhoto } = photos;
  const { time, audioFrame, currentPicture, previewScript } = playback;
  const {
    pictureTimeline,
    captions: { captionPreview, captionsEnabled }
  } = timeline;

  const sourceCutIndex = computed(() => {
    const source = currentPicture.value?.sourceFrame;
    if (source === undefined || !pictureTimeline.view) return undefined;
    const index = pictureTimeline.view.sourceCuts.findIndex(
      (cut) => cut.startFrame <= source && source < cut.endFrame
    );
    return index >= 0 ? index : undefined;
  });
  const scriptSegments = computed(() => {
    const clips = pictureTimeline.draft?.clips;
    const sources = pictureTimeline.view?.sourceCuts;
    if (
      !clips?.length ||
      !sources ||
      sources.length !== displayCount() ||
      props.view.scriptEditable ||
      (!pictureTimeline.reordered &&
        clips.length === sources.length &&
        sources[0]?.scriptIndex == null)
    )
      return undefined;
    return timelineScriptSegments(clips, sources);
  });
  const activeSegment = computed(() => {
    const frame = Math.min(audioFrame.value, trackFrames.value - 1);
    return scriptSegments.value?.findIndex(
      (segment) => segment.startFrame <= frame && frame < segment.endFrame
    );
  });

  const storyboardTime = computed(() => sourceTime(time.value));
  const active = computed(() => {
    return (
      sourceCutIndex.value ??
      Math.max(
        0,
        cuts.value.findLastIndex(
          (cut) => cut.startSecond <= storyboardTime.value
        )
      )
    );
  });

  const firstReadyPhoto = computed(() =>
    preparing.value && time.value === 0 && !hasPhoto(active.value)
      ? cuts.value.findIndex((_, index) => hasPhoto(index))
      : -1
  );
  const previewPhoto = computed(() =>
    firstReadyPhoto.value >= 0 ? firstReadyPhoto.value : active.value
  );

  const currentCue = computed(() =>
    (
      proposedCaptions.value ??
      (captionsEnabled.value ? captionPreview.value : [])
    ).find(
      (cue) =>
        cue.startFrame <= audioFrame.value && audioFrame.value < cue.endFrame
    )
  );
  const caption = computed(() => {
    if (previewScript.value) {
      const cut = cuts.value[previewPhoto.value];
      const edit = draft.value;
      return edit?.kind === 'cut' &&
        edit.values.startSecond === cut?.startSecond
        ? edit.values.title
        : cut?.title;
    }
    return currentCue.value?.text;
  });

  const snapTargets = computed(() => [
    ...(pictureTimeline.view
      ? pictureTimeline.positions.map(({ startFrame }) => startFrame)
      : cuts.value.map((cut) =>
          Math.round(previewTime(cut.startSecond) * fps)
        )),
    ...(pictureTimeline.draft?.markers.map((marker) => marker.frame) ?? []),
    trackFrames.value
  ]);

  return {
    storyboardTime,
    active,
    scriptSegments,
    activeSegment,
    previewPhoto,
    currentCue,
    caption,
    snapTargets
  };
}
