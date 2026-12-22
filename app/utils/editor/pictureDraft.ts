import { TOTAL_FRAMES } from '#shared/studio-audio';
import {
  MAX_PICTURE_CLIPS,
  MAX_PICTURE_FADE_FRAMES,
  MAX_TIMELINE_MARKERS,
  normalizeCaptionTrack,
  type PictureArrangement
} from '#shared/studio-timeline';
import { MAX_VISUAL_PLACEMENTS, validGeometry } from '#shared/studio-visual';

export function parsePictureDraft(
  raw: string,
  cutCount: number
): PictureArrangement | null {
  try {
    const edit: PictureArrangement = JSON.parse(raw);
    const {
      clips,
      markers,
      revision,
      captions,
      captionsEnabled,
      visuals = []
    } = edit;
    if (
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      !Array.isArray(clips) ||
      !clips.length ||
      clips.length > MAX_PICTURE_CLIPS ||
      !Array.isArray(markers) ||
      markers.length > MAX_TIMELINE_MARKERS ||
      !Array.isArray(visuals) ||
      visuals.length > MAX_VISUAL_PLACEMENTS ||
      (captionsEnabled != null && typeof captionsEnabled !== 'boolean')
    )
      return null;

    // A valid edit covers every source frame exactly once, in any playback order.
    let end = 0;
    const ids = new Set<string>();
    for (const clip of clips.toSorted(
      (a, b) => a.sourceInFrame - b.sourceInFrame
    )) {
      const { id, cutIndex, sourceInFrame, sourceOutFrame } = clip;
      const fadeIn = clip.fadeInFrames ?? 0;
      const fadeOut = clip.fadeOutFrames ?? 0;
      if (
        typeof id !== 'string' ||
        !id ||
        ids.has(id) ||
        ![cutIndex, sourceOutFrame, fadeIn, fadeOut].every(Number.isInteger) ||
        cutIndex < 0 ||
        cutIndex >= cutCount ||
        sourceInFrame !== end ||
        fadeIn < 0 ||
        fadeIn > MAX_PICTURE_FADE_FRAMES ||
        fadeOut < 0 ||
        fadeOut > MAX_PICTURE_FADE_FRAMES ||
        sourceOutFrame - end <= fadeIn + fadeOut
      )
        return null;
      end = sourceOutFrame;
      ids.add(id);
    }
    if (end !== TOTAL_FRAMES) return null;
    if (
      markers.some(
        ({ frame, label }) =>
          !Number.isInteger(frame) ||
          frame < 0 ||
          frame > TOTAL_FRAMES ||
          typeof label !== 'string' ||
          !label.trim() ||
          label.length > 50
      )
    )
      return null;
    if (
      visuals.some((item) => !validGeometry(item)) ||
      visuals.some(
        ({ id, assetId, layer, startFrame, sourceInFrame, durationFrames }) =>
          typeof id !== 'string' ||
          typeof assetId !== 'string' ||
          (layer !== 'OVERLAY' && layer !== 'REPLACEMENT') ||
          ![startFrame, sourceInFrame, durationFrames].every(
            Number.isInteger
          ) ||
          startFrame < 0 ||
          sourceInFrame < 0 ||
          durationFrames < 1 ||
          startFrame + durationFrames > TOTAL_FRAMES
      )
    )
      return null;
    if (captions != null) normalizeCaptionTrack(captions);
    return edit;
  } catch {
    return null;
  }
}
