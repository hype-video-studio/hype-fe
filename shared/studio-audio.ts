import { TOTAL_SECONDS } from './studio';

export const EDITOR_FPS = 24;
export const TOTAL_FRAMES = TOTAL_SECONDS * EDITOR_FPS;
export const AUDIO_MEDIA_DRAG = 'application/x-hype-audio-media';
export const AUDIO_CLIP_DRAG = 'application/x-hype-audio-clip';

export type AudioMedia = { id: string; name: string; durationFrames: number };
export type AudioClip = {
  id: string;
  mediaId: string;
  startFrame: number;
  sourceInFrame: number;
  durationFrames: number;
  volume: number;
  muted: boolean;
};
export type Arrangement = {
  revision: number;
  keepOriginal: boolean;
  clips: AudioClip[];
};
export type AudioView = { arrangement: Arrangement; media: AudioMedia[] };

export function endFrame(clip: AudioClip) {
  return clip.startFrame + clip.durationFrames;
}

export function matchingClip(clips: AudioClip[], frame: number) {
  return clips.find(
    (clip) => frame >= clip.startFrame && frame < endFrame(clip)
  );
}

export function sourceTime(clip: AudioClip, time: number) {
  return time + (clip.sourceInFrame - clip.startFrame) / EDITOR_FPS;
}

export function canPlace(
  clip: AudioClip,
  clips: AudioClip[],
  duration: number
) {
  return (
    Number.isInteger(clip.startFrame) &&
    Number.isInteger(clip.sourceInFrame) &&
    Number.isInteger(clip.durationFrames) &&
    clip.startFrame >= 0 &&
    clip.sourceInFrame >= 0 &&
    clip.durationFrames > 0 &&
    endFrame(clip) <= TOTAL_FRAMES &&
    clip.sourceInFrame + clip.durationFrames <= duration &&
    !clips.some(
      (other) =>
        other.id !== clip.id &&
        clip.startFrame < endFrame(other) &&
        other.startFrame < endFrame(clip)
    )
  );
}

export function audioMediaUrl(url: string, id: string) {
  return `${url}/audio-edit/media/${encodeURIComponent(id)}`;
}
