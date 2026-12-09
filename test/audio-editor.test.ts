import { describe, expect, it } from 'vitest';
import {
  canPlace,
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
});
