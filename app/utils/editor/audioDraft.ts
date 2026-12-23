import {
  AUDIO_TRACKS,
  MAX_EDIT_FRAMES,
  MAX_AUDIO_CLIPS,
  canPlace,
  type Arrangement,
  type AudioClip,
  type AudioMedia
} from '#shared/studio-audio';

function validMix(clip: AudioClip) {
  const fadeIn = clip.fadeInFrames ?? 0;
  const fadeOut = clip.fadeOutFrames ?? 0;
  return (
    typeof clip.muted === 'boolean' &&
    Number.isInteger(clip.volume) &&
    clip.volume >= 0 &&
    clip.volume <= 100 &&
    (clip.track == null || AUDIO_TRACKS.includes(clip.track)) &&
    Number.isInteger(fadeIn) &&
    fadeIn >= 0 &&
    Number.isInteger(fadeOut) &&
    fadeOut >= 0 &&
    fadeIn + fadeOut <= clip.durationFrames
  );
}

export function parseAudioDraft(raw: string, sources: AudioMedia[]) {
  try {
    const item = JSON.parse(raw) as Arrangement | null;
    if (
      !item ||
      !Number.isSafeInteger(item.revision) ||
      item.revision < 0 ||
      typeof item.keepOriginal !== 'boolean' ||
      !Array.isArray(item.clips) ||
      item.clips.length > MAX_AUDIO_CLIPS
    )
      return null;
    const durations = new Map(
      sources.map((source) => [source.id, source.durationFrames])
    );
    const placed: AudioClip[] = [];
    for (const clip of item.clips) {
      if (
        !clip ||
        typeof clip.id !== 'string' ||
        !validMix(clip) ||
        placed.some((other) => other.id === clip.id) ||
        !canPlace(
          clip,
          placed,
          durations.get(clip.mediaId) ?? 0,
          MAX_EDIT_FRAMES
        )
      )
        return null;
      placed.push(clip);
    }
    return item;
  } catch {
    return null;
  }
}
