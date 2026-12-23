import { TOTAL_FRAMES, MAX_EDIT_FRAMES } from '#shared/studio-audio';
import {
  MAX_PICTURE_CLIPS,
  clipFrames,
  pictureDuration,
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

    const frames = edit.durationFrames ?? TOTAL_FRAMES;
    if (
      !Number.isSafeInteger(frames) ||
      frames < 1 ||
      frames > MAX_EDIT_FRAMES ||
      pictureDuration(clips) !== frames ||
      (edit.canvas != null &&
        !['PORTRAIT', 'LANDSCAPE', 'SQUARE'].includes(edit.canvas))
    )
      return null;
    // Only edits with a declared output length can omit source frames.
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
        ![
          cutIndex,
          sourceInFrame,
          sourceOutFrame,
          clipFrames(clip),
          fadeIn,
          fadeOut
        ].every(Number.isInteger) ||
        cutIndex < 0 ||
        cutIndex >= cutCount ||
        (edit.durationFrames == null &&
          (sourceInFrame !== end ||
            clipFrames(clip) !== sourceOutFrame - sourceInFrame)) ||
        sourceInFrame < end ||
        sourceOutFrame > TOTAL_FRAMES ||
        sourceOutFrame <= sourceInFrame ||
        clipFrames(clip) > (sourceOutFrame - sourceInFrame) * 4 ||
        sourceOutFrame - sourceInFrame > clipFrames(clip) * 4 + 2 ||
        fadeIn < 0 ||
        fadeIn > MAX_PICTURE_FADE_FRAMES ||
        fadeOut < 0 ||
        fadeOut > MAX_PICTURE_FADE_FRAMES ||
        clipFrames(clip) <= fadeIn + fadeOut
      )
        return null;
      end = sourceOutFrame;
      ids.add(id);
    }
    if (edit.durationFrames == null && end !== TOTAL_FRAMES) return null;
    if (
      markers.some(
        ({ frame, label }) =>
          !Number.isInteger(frame) ||
          frame < 0 ||
          frame > frames ||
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
          startFrame + durationFrames > frames
      )
    )
      return null;
    if (captions != null) normalizeCaptionTrack(captions, frames);
    return edit;
  } catch {
    return null;
  }
}
