import { describe, expect, it } from 'vitest';
import {
  locationRanges,
  inspectLayout,
  describeMix,
  projectCredits,
  timeSpan
} from '../app/utils/editor/exportDetails';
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
it('follows recorded sound across video trims and cuts while additions stay at their timeline position', () => {
  const source = [{ startSecond: 10, endSecond: 20, sourceSound: true }];
  const moved = locationRanges(source, [
    { id: '2', cutIndex: 1, sourceInFrame: 240, sourceOutFrame: 350 },
    { id: '3', cutIndex: 1, sourceInFrame: 350, sourceOutFrame: 600 },
    { id: '1', cutIndex: 0, sourceInFrame: 0, sourceOutFrame: 240 },
    { id: '4', cutIndex: 2, sourceInFrame: 600, sourceOutFrame: 720 }
  ]);
  expect(moved).toEqual([{ start: 0, end: 240 }]);
  expect(describeMix(edit, assets, true, moved)).toMatchObject({
    gaps: ['10–30초'],
    location: ['0–10초'],
    overlaps: ['2–6초']
  });
  expect(
    describeMix({ ...edit, keepOriginal: false }, assets, true, moved)
  ).toMatchObject({ gaps: ['0–2초', '6–30초'], location: [] });
});
it('flags long captions, legacy positions and potential title collisions at specific frames', () => {
  const item = {
    id: 'a',
    assetId: 'v',
    layer: 'OVERLAY' as const,
    corner: 'BOTTOM_LEFT' as const,
    startFrame: 24,
    durationFrames: 60,
    sourceInFrame: 0,
    size: 'LARGE' as const
  };
  const cue = {
    startFrame: 30,
    endFrame: 120,
    text: '첫째 줄\n둘째 줄\n셋째 줄'
  };
  expect(inspectLayout([{ ...cue, text: '짧게' }], [item], false)).toEqual([]);
  expect(inspectLayout([cue], [item], true)).toMatchObject([
    { frame: 24, end: 36 },
    { frame: 30, end: 84 }
  ]);
  expect(
    inspectLayout([cue], [{ ...item, startFrame: 90 }], false)
  ).toMatchObject([{ frame: 90, end: 120 }]);
  expect(
    inspectLayout([cue], [{ ...item, durationFrames: 6 }], false)[0].reason
  ).toMatch(/읽을 시간/);
  expect(
    inspectLayout([], [{ ...item, corner: null }], false)[0].reason
  ).toContain('오른쪽 위');
});
