import { describe, it, expect } from 'vitest';
import {
  capacityHint,
  chooseWan,
  fullFrameProfiles,
  defaultEnhancement,
  suggestWan,
  duration,
  elapsedTime,
  motionTop,
  manualMotion,
  motionText,
  motions,
  installedWanModels,
  isWanHd,
  profiles as settings,
  type WanProfile
} from '~/utils/device/wan';

describe('local motion settings', () => {
  it('distinguishes two installed Wan models from the presets available to run', () => {
    const machine = {
      gpu: 'GPU',
      memory: 8192,
      free: 4300,
      ram: 16000,
      available: 3800,
      problem: 'BUSY',
      profiles: [],
      installedProfiles: ['COMPACT', 'DETAIL', 'CINEMA'] as WanProfile[]
    };
    expect(installedWanModels(machine)).toEqual([
      'Wan 2.1 Fun 1.3B',
      'Wan 2.2 I2V A14B'
    ]);
    expect(chooseWan(machine.profiles, true)).toBeUndefined();
    expect(
      installedWanModels({
        ...machine,
        installedProfiles: undefined,
        profiles: ['COMPACT']
      })
    ).toEqual(['Wan 2.1 Fun 1.3B']);
    expect(installedWanModels()).toEqual([]);
  });
  it('stays within measured hardware limits even when quality is preferred', () => {
    const choices: WanProfile[] = ['COMPACT', 'DETAIL', 'CINEMA'];
    for (const quality of [false, true]) {
      expect(chooseWan([], quality)).toBeUndefined();
      expect(chooseWan(['COMPACT'], quality)).toBe('COMPACT');
    }
    expect(chooseWan(choices, false)).toBe('COMPACT');
    expect(chooseWan(choices, true)).toBe('CINEMA');
    expect(chooseWan(['COMPACT', 'DETAIL'], true)).toBe('DETAIL');
  });
  it('offers staged Wan 2.2 for quality and counts its weights only once', () => {
    const profiles: WanProfile[] = ['COMPACT', 'STAGED'];
    expect(chooseWan(profiles, false)).toBe('COMPACT');
    expect(chooseWan(profiles, true)).toBe('STAGED');
    const state = {
      gpu: 'RTX 2080',
      memory: 8192,
      free: 5950,
      ram: 16000,
      available: 5700,
      profiles,
      installedProfiles: ['CINEMA', 'STAGED'] as WanProfile[],
      problem: 'BUSY'
    };
    expect(installedWanModels(state)).toEqual(['Wan 2.2 I2V A14B']);
    expect(capacityHint(state)).toBe('여유 VRAM 5.9GB · 여유 RAM 5.9GB 필요');
  });
  it('explains the blocking resource before running motion', () => {
    const state = {
      gpu: 'GPU',
      memory: 8192,
      free: 6300,
      ram: 16000,
      available: 3800,
      profiles: [],
      load: 4,
      problem: 'BUSY'
    };
    expect(capacityHint(state)).toContain('RAM 4.6');
    expect(capacityHint({ ...state, free: 4300 })).toBe(
      '여유 VRAM 5.4GB · 여유 RAM 4.6GB 필요'
    );
    expect(capacityHint({ ...state, load: 75 })).toContain('GPU 사용률');
    expect(capacityHint({ ...state, problem: null })).toBe('');
  });
  it('favors a finished FHD shot in automatic mode and respects the speed preference', () => {
    const state = {
      profiles: [
        'COMPACT',
        'STAGED',
        'STAGED_HD',
        'STAGED_HD_45'
      ] as WanProfile[],
      enhancement: true
    };
    expect(suggestWan(state, 'auto')).toBe('STAGED');
    expect(suggestWan({ ...state, enhancement: false }, 'auto')).toBe(
      'COMPACT'
    );
    expect(suggestWan(state, 'fast')).toBe('COMPACT');
    expect(suggestWan({ ...state, enhancement: false }, 'quality')).toBe(
      'STAGED'
    );
    expect(
      suggestWan({ profiles: ['COMPACT'], enhancement: true }, 'auto')
    ).toBe('COMPACT');
    expect(suggestWan(state, 'off')).toBeUndefined();
    expect(suggestWan(undefined, 'auto')).toBeUndefined();
    expect(defaultEnhancement('auto')).toBe(true);
    expect(defaultEnhancement('quality')).toBe(true);
    expect(defaultEnhancement('fast')).toBe(false);
    expect(defaultEnhancement('off')).toBe(false);
  });
  it('keeps the full-width shot inside the area tool and shares the existing model', () => {
    const options: WanProfile[] = [
      'COMPACT',
      'STAGED',
      'STAGED_HD_45',
      'STAGED_FHD_AREA'
    ];
    expect(fullFrameProfiles(options)).toEqual([
      'COMPACT',
      'STAGED',
      'STAGED_HD_45'
    ]);
    expect(chooseWan(options, true)).toBe('STAGED');
    expect(chooseWan(options, false)).toBe('COMPACT');
    expect(chooseWan(['STAGED_FHD_AREA'], true)).toBeUndefined();
    expect(settings.STAGED_FHD_AREA.detail).toBe('1088×704 · 49프레임');
    expect(
      installedWanModels({
        gpu: 'GPU',
        memory: 8192,
        free: 7400,
        ram: 16000,
        available: 8100,
        problem: null,
        profiles: options
      })
    ).toEqual(['Wan 2.1 Fun 1.3B', 'Wan 2.2 I2V A14B']);
  });
  it('keeps the short high-resolution take opt-in when other profiles are available', () => {
    expect(chooseWan(['STAGED', 'STAGED_HD'], true)).toBe('STAGED');
    expect(chooseWan(['CINEMA', 'STAGED_HD'], true)).toBe('CINEMA');
    expect(chooseWan(['STAGED_HD'], false)).toBe('STAGED_HD');
  });
  it('distinguishes the two HD takes without suggesting a second download', () => {
    const profiles: WanProfile[] = ['STAGED_HD_45', 'STAGED', 'STAGED_HD'];
    const machine = {
      gpu: 'GPU',
      free: 7000,
      memory: 8000,
      ram: 16000,
      available: 6600,
      profiles,
      problem: null
    };
    expect(chooseWan(profiles, true)).toBe('STAGED');
    expect(chooseWan(profiles, false)).toBe('STAGED');
    expect(installedWanModels(machine)).toEqual(['Wan 2.2 I2V A14B']);
    expect(profiles.filter(isWanHd)).toEqual(['STAGED_HD_45', 'STAGED_HD']);
    expect(settings.STAGED_HD_45.detail).toContain('45프레임');
    expect(settings.STAGED_HD.detail).toContain('29프레임');
  });
  it('shows the server duration in seconds with a readable total for longer jobs', () => {
    expect(elapsedTime(231, true)).toBe('1초 미만');
    expect(elapsedTime(10420, true)).toBe('10초');
    expect(elapsedTime(1088611)).toBe('1,089초');
    expect(elapsedTime(1088611, true)).toBe('18분 9초 (1,089초)');
    expect(elapsedTime(3599600, true)).toBe('1시간 (3,600초)');
    expect(elapsedTime(6052100, true)).toBe('1시간 40분 52초 (6,052초)');
  });

  it('keeps the whole bright area visible and aligned on the FHD portrait', () => {
    expect(motionTop(-1)).toBe(0);
    expect(motionTop(50)).toBe(654);
    expect(motionTop(80)).toBe(1046);
    expect(motionTop(101)).toBe(1308);
    for (let i = 0; i <= 100; i++) {
      expect(motionTop(i) % 2).toBe(0);
      expect(motionTop(i) + 612).toBeLessThanOrEqual(1920);
    }
  });

  it('keeps the camera fixed in the assisted modes and preserves custom instructions', () => {
    expect(motions[manualMotion].name).toBe('직접 입력');
    expect(
      motionText(manualMotion, 'area', '  A small wave travels left.  ')
    ).toBe('A small wave travels left.');
    expect(motionText(manualMotion, 'steady')).toBe('');
    expect(motionText(0, 'full')).toMatch(/camera movement/);
    for (const frame of ['area', 'steady'] as const) {
      for (let i = 0; i < manualMotion; i++) {
        const result = motionText(i, frame, 'Keep my own instruction.');
        expect(result).not.toMatch(/camera push|camera movement|Keep my own/);
        expect(result.length).toBeGreaterThan(32);
        expect(result.length).toBeLessThanOrEqual(400);
      }
    }
  });

  it('shows total elapsed minutes for long local jobs', () => {
    expect(duration(0)).toBe('0:00');
    expect(duration(123)).toBe('2:03');
    expect(duration(3660)).toBe('61:00');
  });
});
