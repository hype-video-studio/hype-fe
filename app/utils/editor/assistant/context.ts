import {
  EDITOR_FPS as fps,
  TOTAL_FRAMES,
  endFrame,
  type Arrangement,
  type AudioMedia
} from '#shared/studio-audio';
import {
  picturePositions,
  timelineCaptions,
  type PictureArrangement,
  type PictureSourceCut
} from '#shared/studio-timeline';
import type { VisualAsset } from '#shared/studio-visual';
import type { EditInput, FrameRange } from '#shared/edit-assistant';

export type EditState = { picture: PictureArrangement; audio: Arrangement };
export type EditContext = EditState & {
  title?: string;
  frame: number;
  sources: PictureSourceCut[];
  media: AudioMedia[];
  assets?: VisualAsset[];
  selectedAudio: string | null;
};

export const whole = { start: 0, end: TOTAL_FRAMES };
export const wholeFor = (ctx: EditState) => ({
  start: 0,
  end: ctx.picture.durationFrames ?? TOTAL_FRAMES
});
export const at = (start: number) => ({ start, end: start + 1 });
export const seconds = (frame: number) =>
  Number((frame / fps).toFixed(2)) + '초';
export const overlaps = (a: FrameRange, b: FrameRange) =>
  a.start < b.end && b.start < a.end;

export function scenes(context: EditContext) {
  return picturePositions(context.picture.clips).map(
    ({ clip, startFrame, endFrame }, index) => ({
      start: startFrame,
      end: endFrame,
      index,
      title: context.sources[clip.cutIndex]?.title ?? `${index + 1}번 장면`
    })
  );
}

export function cues(context: EditContext) {
  return (
    context.picture.captions ??
    timelineCaptions(context.picture.clips, context.sources)
  );
}

// Keep URLs, account identifiers, original media and unrelated conversations out of AI requests.
export function suggestionInput(
  message: string,
  context: EditContext
): EditInput {
  const { frame, audio, picture } = context;
  return {
    message,
    frame,
    ...(picture.durationFrames != null && {
      durationFrames: picture.durationFrames
    }),
    cuts: scenes(context).map(({ title, end }) => ({
      end,
      title: title.slice(0, 60)
    })),
    music: audio.clips.map((clip) => ({
      start: clip.startFrame,
      end: endFrame(clip),
      volume: clip.volume,
      muted: clip.muted
    })),
    original: audio.keepOriginal,
    captionsOn: picture.captionsEnabled !== false,
    caption:
      cues(context).find(
        (cue) => cue.startFrame <= frame && frame < cue.endFrame
      )?.text ?? null
  };
}
