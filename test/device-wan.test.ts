import { describe, it, expect } from 'vitest';
import { chooseWan, duration, type WanProfile } from '~/utils/device/wan';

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
  it('shows total elapsed minutes for long local jobs', () => {
    expect(duration(0)).toBe('0:00');
    expect(duration(123)).toBe('2:03');
    expect(duration(3660)).toBe('61:00');
  });
});
