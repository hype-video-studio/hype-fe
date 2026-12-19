import { describe, it, expect } from 'vitest';
import {
  capacityHint,
  chooseWan,
  defaultEnhancement,
  duration,
  elapsedTime,
  installedWanModels,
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
  it('preselects extra processing only on the cinematic profiles', () => {
    expect(defaultEnhancement()).toBe(false);
    expect(defaultEnhancement('COMPACT')).toBe(false);
    expect(defaultEnhancement('DETAIL')).toBe(false);
    expect(defaultEnhancement('STAGED')).toBe(true);
    expect(defaultEnhancement('CINEMA')).toBe(true);
  });
  it('shows the server duration in seconds with a readable total for longer jobs', () => {
    expect(elapsedTime(231, true)).toBe('1초 미만');
    expect(elapsedTime(10420, true)).toBe('10초');
    expect(elapsedTime(1088611)).toBe('1,089초');
    expect(elapsedTime(1088611, true)).toBe('18분 9초 (1,089초)');
    expect(elapsedTime(3599600, true)).toBe('1시간 (3,600초)');
    expect(elapsedTime(6052100, true)).toBe('1시간 40분 52초 (6,052초)');
  });

  it('shows total elapsed minutes for long local jobs', () => {
    expect(duration(0)).toBe('0:00');
    expect(duration(123)).toBe('2:03');
    expect(duration(3660)).toBe('61:00');
  });
});
