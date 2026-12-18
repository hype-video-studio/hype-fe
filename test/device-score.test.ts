import { describe, it, expect } from 'vitest';
import { sampleRate } from '~/utils/device/presets';
import { compose } from '~/utils/device/score';
import { TOTAL_SECONDS } from '#shared/studio';

describe('local backing tracks', () => {
  it('produces timed stereo with fades and headroom, repeatable from a seed', () => {
    const config = { index: 1, seed: 109, percussion: true };
    const audio = compose(config);
    expect(audio.length).toBe(sampleRate * TOTAL_SECONDS * 2);
    let peak = 0;
    let width = 0;
    for (let i = 0; i < audio.length; i += 2) {
      peak = Math.max(peak, Math.abs(audio[i]), Math.abs(audio[i + 1]));
      width += Math.abs(audio[i] - audio[i + 1]);
    }
    expect(peak).toBeLessThanOrEqual(0.881);
    expect(peak).toBeGreaterThan(0.2);
    expect(width).toBeGreaterThan(100);
    expect(Math.abs(audio[0]) + Math.abs(audio.at(-1)!)).toBe(0);
    expect(
      Buffer.from(audio.buffer).equals(Buffer.from(compose(config).buffer))
    ).toBe(true);
    expect(
      Buffer.from(audio.buffer).equals(
        Buffer.from(compose({ ...config, percussion: false }).buffer)
      )
    ).toBe(false);
  });
});
