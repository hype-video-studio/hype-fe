import { TOTAL_SECONDS } from './studio';

export type ExportResolution = 'HD' | 'FHD';
export const EDITOR_FPS = 24;
export const TOTAL_FRAMES = TOTAL_SECONDS * EDITOR_FPS;
export const MAX_AUDIO_CLIPS = 12;
export const MAX_EDIT_FRAMES = TOTAL_FRAMES * 4;
export const AUDIO_TRACKS = [0, 1] as const;
export type AudioTrack = (typeof AUDIO_TRACKS)[number];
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
  track?: AudioTrack | null;
  fadeInFrames?: number | null;
  fadeOutFrames?: number | null;
};
export type Arrangement = {
  revision: number;
  keepOriginal: boolean;
  clips: AudioClip[];
};
export type AudioView = { arrangement: Arrangement; media: AudioMedia[] };

export function sameAudioEdit(left: Arrangement, right: Arrangement) {
  return (
    left.keepOriginal === right.keepOriginal &&
    left.clips.length === right.clips.length &&
    left.clips.every((clip, index) => {
      const other = right.clips[index];
      return (
        clip.id === other.id &&
        clip.mediaId === other.mediaId &&
        clip.startFrame === other.startFrame &&
        clip.sourceInFrame === other.sourceInFrame &&
        clip.durationFrames === other.durationFrames &&
        clip.volume === other.volume &&
        clip.muted === other.muted &&
        audioTrack(clip) === audioTrack(other) &&
        (clip.fadeInFrames ?? 0) === (other.fadeInFrames ?? 0) &&
        (clip.fadeOutFrames ?? 0) === (other.fadeOutFrames ?? 0)
      );
    })
  );
}

export function endFrame(clip: AudioClip) {
  return clip.startFrame + clip.durationFrames;
}

export function matchingClip(
  clips: AudioClip[],
  frame: number,
  track: AudioTrack = 0
) {
  return clips.find(
    (clip) =>
      audioTrack(clip) === track &&
      frame >= clip.startFrame &&
      frame < endFrame(clip)
  );
}

export function audioTrack(clip: AudioClip) {
  return clip.track ?? 0;
}

export function clipVolume(clip: AudioClip, frame: number) {
  const offset = frame - clip.startFrame;
  const fadeIn = clip.fadeInFrames ?? 0;
  const fadeOut = clip.fadeOutFrames ?? 0;
  const envelope = Math.max(
    0,
    Math.min(
      1,
      fadeIn ? offset / fadeIn : 1,
      fadeOut ? (clip.durationFrames - offset) / fadeOut : 1
    )
  );
  return clip.muted ? 0 : (clip.volume * envelope) / 100;
}

export function fitAudioFades(clip: AudioClip) {
  const fadeInFrames = Math.min(clip.fadeInFrames ?? 0, clip.durationFrames);
  return {
    ...clip,
    fadeInFrames,
    fadeOutFrames: Math.min(
      clip.fadeOutFrames ?? 0,
      clip.durationFrames - fadeInFrames
    )
  };
}

export function sourceTime(clip: AudioClip, time: number) {
  return time + (clip.sourceInFrame - clip.startFrame) / EDITOR_FPS;
}

export function canPlace(
  clip: AudioClip,
  clips: AudioClip[],
  duration: number,
  timelineFrames = TOTAL_FRAMES
) {
  return (
    Number.isInteger(clip.startFrame) &&
    Number.isInteger(clip.sourceInFrame) &&
    Number.isInteger(clip.durationFrames) &&
    clip.startFrame >= 0 &&
    clip.sourceInFrame >= 0 &&
    clip.durationFrames > 0 &&
    endFrame(clip) <= timelineFrames &&
    clip.sourceInFrame + clip.durationFrames <= duration &&
    !clips.some(
      (other) =>
        other.id !== clip.id &&
        audioTrack(other) === audioTrack(clip) &&
        clip.startFrame < endFrame(other) &&
        other.startFrame < endFrame(clip)
    )
  );
}

export function audioMediaUrl(url: string, id: string) {
  return `${url}/audio-edit/media/${encodeURIComponent(id)}`;
}
