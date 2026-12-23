import { describe, expect, it } from 'vitest';
import type { VideoPlan } from '#shared/studio';
import { profiles, type NativeTask, type WanProfile } from '~/utils/device/wan';
import {
  depthEstimate,
  depthPreviewEstimate,
  elapsedLabel,
  exportEstimate,
  googleEstimate,
  musicEstimate,
  photoEstimate,
  planEstimate,
  providerEstimate,
  rangeLabel,
  wanEstimate
} from '~/utils/generation/generation-time';

describe('generation time in the Hype editor', () => {
  it('distinguishes seconds, minutes, hours and time beyond the estimate', () => {
    expect(elapsedLabel(0)).toBe('0초');
    expect(elapsedLabel(120)).toBe('2분');
    expect(elapsedLabel(3723.8)).toBe('1시간 2분 3초');
    expect(rangeLabel(photoEstimate)).toBe('15~40초');
    expect(rangeLabel(photoEstimate, 15)).toBe('25초 이내');
    expect(rangeLabel(photoEstimate, 39)).toBe('1초 이내');
    expect(rangeLabel(photoEstimate, 40)).toBe('');
    expect(rangeLabel(photoEstimate, 90)).toBe('');
    expect(rangeLabel({ low: 59 * 60, high: 73 * 60 })).toBe('59분~1시간 13분');
    expect(rangeLabel({ low: 3, high: 92 })).toBe('2분 이내');
  });

  it('includes a planned soundtrack once, without charging time per photo', () => {
    const plan = { ...original, provider: 'local-photo', newAudio: null };
    expect(planEstimate(plan)).toEqual(photoEstimate);
    expect(
      planEstimate({ ...plan, newAudio: { provider: 'ace-step-local' } })
    ).toMatchObject({ low: 135, high: 220 });
  });

  const original: VideoPlan = {
    segments: [0, 1, 2].map((index) => ({
      startSecond: index * 10,
      endSecond: index * 10 + 10,
      renderSeconds: 10,
      shots: [
        { cutIndex: index, startSecond: index * 10, endSecond: index * 10 + 10 }
      ]
    })),
    maximumReferences: 5,
    maximumSeconds: 15,
    readySegments: 1,
    provider: 'agnes-video-2.5-flash',
    segmentStatuses: ['READY', 'SUBMITTED', 'WAITING']
  };
  it('uses the original provider plan, reusing finished clips and counting submitted clips once', () => {
    const plan = planEstimate(original)!;
    expect(plan).toEqual(providerEstimate(2, original.provider));
    expect(planEstimate({ ...original, segmentStatuses: undefined })).toEqual(
      plan
    );
    const audio = planEstimate({
      ...original,
      newAudio: { provider: 'ace-step' }
    })!;
    expect(audio.low - plan.low).toBe(musicEstimate(true, false).low);
    expect(
      planEstimate({
        ...original,
        segmentStatuses: ['READY', 'READY', 'READY']
      })!.high
    ).toBeLessThan(plan.low);
    expect(planEstimate(null)).toBeUndefined();
    expect(providerEstimate(undefined)).toBeUndefined();
  });
  it('separates playback from preview, full composition and export time', () => {
    expect(depthEstimate(0)).toBeUndefined();
    expect(rangeLabel(depthPreviewEstimate)).toBe('3~10초');
    expect(rangeLabel(exportEstimate(false))).toBe('3~15초');
    expect(rangeLabel(exportEstimate(true))).toBe('10~40초');
    expect(exportEstimate(true, 60)).toEqual({ low: 20, high: 80 });
    expect(exportEstimate(false, 0.5)).toEqual({ low: 1, high: 3 });
    expect(rangeLabel(exportEstimate(false), 3)).toBe('15초 이내');
    expect(depthEstimate(4)!.high).toBeGreaterThan(depthEstimate(1)!.high);
    expect(exportEstimate(true).high).toBeGreaterThan(
      exportEstimate(false).high
    );
  });
  it('uses local music measurements only for local synthesis', () => {
    expect(rangeLabel(musicEstimate(true, false))).toBe('2~3분');
    expect(musicEstimate(true, true, Number.NaN)).toEqual(
      musicEstimate(true, true)
    );
    expect(musicEstimate(true, true, 100).high).toBeGreaterThan(
      musicEstimate(true, false, 100).high
    );
    expect(musicEstimate(true, false, 133).note).toContain('2분 13초');
    expect(musicEstimate(false, false, 133)).toEqual(
      musicEstimate(false, false)
    );
  });
  it('limits the Google estimate to the selection or already submitted operation', () => {
    const cut = { billableSeconds: 10 };
    const single = googleEstimate([cut], 'OMNI_1080P')!;
    expect(single.note).toContain('추정치');
    expect(googleEstimate([], 'OMNI_720P')).toBeUndefined();
    expect(googleEstimate([], 'OMNI_720P', true)!.high).toBeLessThan(
      single.high
    );
    expect(googleEstimate([cut, cut], 'OMNI_1080P')!.high).toBeGreaterThan(
      single.high
    );
    expect(
      googleEstimate([{ billableSeconds: 5 }], 'OMNI_1080P')!.high
    ).toBeLessThan(single.high);
  });
  it('accounts for Wan profile, selection, duration and finishing only once per cut', () => {
    expect(wanEstimate(undefined, [4], false)).toBeUndefined();
    expect(wanEstimate('COMPACT', [], false)).toBeUndefined();
    for (const profile of Object.keys(profiles) as WanProfile[]) {
      const single = wanEstimate(profile, [5], false)!;
      const both = wanEstimate(profile, [5, 5], false)!;
      expect(single.low).toBeGreaterThan(0);
      expect(single.high).toBeGreaterThan(single.low);
      expect(both.high).toBeGreaterThan(single.high);
      expect(both.high).toBeLessThan(2 * single.high);
      expect(wanEstimate(profile, [10], true)!.high).toBeGreaterThan(
        wanEstimate(profile, [3], true)!.high
      );
    }
  });
  it('uses timing from the same Wan profile and replaces completed cuts with measured time', () => {
    const run: NativeTask = {
      id: 'example',
      requestId: 'sample',
      profile: 'COMPACT',
      finished: 1,
      phase: 'COMPLETE',
      started: 0,
      active: false,
      cuts: [1],
      shotTimes: [
        {
          index: 1,
          generationMillis: 60000,
          finishingMillis: 3000,
          enhanced: false
        }
      ]
    };
    expect(wanEstimate('DETAIL', [4], false, run)).toEqual(
      wanEstimate('DETAIL', [4], false)
    );
    const next = wanEstimate('COMPACT', [4], false, run)!;
    expect(next.note).toContain('최근 기록');
    const current = wanEstimate(
      'COMPACT',
      [4, 4],
      false,
      { ...run, cuts: [1, 2], phase: 'DENOISE', active: true },
      true
    )!;
    expect(current.low).toBe(next.low + 63);
    expect(current.high).toBe(next.high + 63);
    expect(current.note).toContain('완료된 컷');
  });
});
