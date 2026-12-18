import { describe, it, expect } from 'vitest';
import {
  capacityHint,
  chooseWan,
  duration,
  type WanProfile
} from '~/utils/device/wan';

describe('local motion settings', () => {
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
    expect(capacityHint({ ...state, free: 4300 })).toContain('VRAM 5.4');
    expect(capacityHint({ ...state, load: 75 })).toContain('GPU 사용률');
    expect(capacityHint({ ...state, problem: null })).toBe('');
  });
  it('shows total elapsed minutes for long local jobs', () => {
    expect(duration(0)).toBe('0:00');
    expect(duration(123)).toBe('2:03');
    expect(duration(3660)).toBe('61:00');
  });
});
