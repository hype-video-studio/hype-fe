import { describe, expect, it } from 'vitest';
import {
  describeMix,
  projectCredits,
  timeSpan
} from '../app/utils/exportDetails';
import type { Arrangement, AudioClip } from '../shared/studio-audio';
const clip: AudioClip = {
  id: 'one',
  mediaId: 'song',
  startFrame: 48,
  sourceInFrame: 0,
  durationFrames: 96,
  volume: 65,
  muted: false
};
const edit: Arrangement = { keepOriginal: true, revision: 3, clips: [clip] };
const assets = [{ id: 'song', durationFrames: 200, name: '바람' }];
describe('export review', () => {
  it('distinguishes silent sources, muted additions and missing original sound', () => {
    const mix = describeMix(edit, assets, false);
    expect(mix.tracks[0]?.name).toBe('바람');
    expect(mix.gaps).toEqual(['0–2초', '6–30초']);
    expect(mix.overlaps).toEqual([]);
    expect(
      describeMix(
        {
          ...edit,
          keepOriginal: false,
          clips: [
            { ...clip, muted: true },
            { ...clip, volume: 0 }
          ]
        },
        assets,
        true
      ).silent
    ).toBe(true);
    expect(describeMix({ ...edit, clips: [] }, assets, true).silent).toBe(
      false
    );
  });
  it('merges overlapping tracks and leaves no gap between adjacent cuts', () => {
    const tracks = [
      clip,
      { ...clip, id: 'two', startFrame: 144 },
      { ...clip, id: 'third', track: 1 as const, startFrame: 120 }
    ];
    const mix = describeMix({ ...edit, clips: tracks }, assets, false);
    expect(mix.gaps).toEqual(['0–2초', '10–30초']);
    expect(mix.overlaps).toEqual(['5–9초']);
    const layered = describeMix({ ...edit, clips: tracks }, assets, true);
    expect(layered.gaps).toEqual([]);
    expect(layered.overlaps).toEqual(['2–10초']);
    expect(timeSpan(1, 25)).toBe('0.04–1.04초');
  });
  it('only lists sourced works and separates the sample credits file', () => {
    const cut = {
      place: '경주',
      title: '아침',
      scene: '거리',
      motion: '정지',
      lyric: null,
      startSecond: 0,
      endSecond: 5,
      continuePrevious: false
    };
    const photo = {
      url: 'test',
      sourceUrl: 'https://example.com/a.jpg',
      license: '공공누리 제1유형',
      credit: '한국관광공사'
    };
    const credits = projectCredits({
      title: '산책',
      musicStyle: null,
      cuts: [
        { ...cut, photo },
        { ...cut, photo },
        {
          ...cut,
          photo: { ...photo, sourceUrl: '/edit/gyeongju-credits.txt' }
        },
        { ...cut, photo: { ...photo, sourceUrl: null } },
        { ...cut, photo: { ...photo, origin: 'UPLOAD' } }
      ]
    });
    expect(credits).toEqual({
      sample: true,
      items: [
        '경주\n한국관광공사 · 공공누리 제1유형\nhttps://example.com/a.jpg'
      ]
    });
  });
});
