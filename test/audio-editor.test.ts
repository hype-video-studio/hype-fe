import { parseAudioDraft } from '~/utils/editor/audioDraft';
import { describe, expect, it } from 'vitest';
import {
  canPlace,
  clipVolume,
  fitAudioFades,
  matchingClip,
  sourceTime,
  type AudioClip
} from '../shared/studio-audio';

const music: AudioClip = {
  id: 'first',
  mediaId: 'song',
  startFrame: 48,
  sourceInFrame: 24,
  durationFrames: 96,
  volume: 70,
  muted: false
};

describe('audio timeline', () => {
  it('uses half-open frame ranges when seeking and positions the source', () => {
    expect(matchingClip([music], 47)).toBeUndefined();
    expect(matchingClip([music], 48)).toBe(music);
    expect(matchingClip([music], 144)).toBeUndefined();
    expect(sourceTime(music, 4)).toBe(3);
  });

  it('allows adjacency, rejects a one-frame overlap and rejects source overrun', () => {
    const next = { ...music, id: 'second', startFrame: 144 };
    expect(canPlace(next, [music], 120)).toBe(true);
    expect(canPlace({ ...next, startFrame: 143 }, [music], 120)).toBe(false);
    expect(canPlace(next, [music], 119)).toBe(false);
    expect(canPlace({ ...next, startFrame: 700 }, [music], 120)).toBe(false);
  });
  it('allows simultaneous clips on separate tracks and applies fades at integer frame boundaries', () => {
    const nested: AudioClip = {
      ...music,
      id: 'secondary',
      track: 1,
      fadeInFrames: 48,
      fadeOutFrames: 24
    };
    expect(canPlace(nested, [music], 960)).toBe(true);
    expect(canPlace({ ...nested, track: 0 }, [music], 960)).toBe(false);
    expect(matchingClip([music, nested], 75, 1)).toBe(nested);
    expect(clipVolume(nested, 48)).toBe(0);
    expect(clipVolume(nested, 72)).toBe(0.35);
    expect(clipVolume(nested, 132)).toBe(0.35);
    expect(fitAudioFades({ ...nested, durationFrames: 12 })).toEqual({
      ...nested,
      durationFrames: 12,
      fadeInFrames: 12,
      fadeOutFrames: 0
    });
  });
});

describe('recovered audio drafts', () => {
  const restore = (...clips: AudioClip[]) =>
    parseAudioDraft(
      JSON.stringify({ revision: 1, keepOriginal: true, clips }),
      [{ id: 'song', name: 'Song', durationFrames: 120 }]
    );

  it('checks source lengths, duplicate ids and track overlaps', () => {
    expect(restore(music)?.clips).toEqual([music]);
    expect(restore({ ...music, mediaId: 'missing' })).toBeNull();
    expect(restore(music, { ...music, track: 1 })).toBeNull();
    expect(restore(music, { ...music, id: 'two' })).toBeNull();
    expect(
      restore(music, { ...music, id: 'two', track: 1 })?.clips
    ).toHaveLength(2);
  });

  it('rejects broken mix settings before they reach playback', () => {
    expect(restore({ ...music, volume: 101 })).toBeNull();
    expect(restore({ ...music, fadeInFrames: -1 })).toBeNull();
    expect(
      restore({ ...music, fadeInFrames: 50, fadeOutFrames: 47 })
    ).toBeNull();
    expect(
      restore({ ...music, fadeInFrames: 50, fadeOutFrames: 46 })
    ).not.toBeNull();
    expect(parseAudioDraft('{', [])).toBeNull();
  });
});
