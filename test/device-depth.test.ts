import { it, expect } from 'vitest';
import {
  compactDepth,
  encodeDepth,
  PHOTO_WIDTH,
  PHOTO_HEIGHT
} from '~/utils/device/depth';
it('compresses relative inverse depth without letting extreme highlights dominate', () => {
  const surface = Float32Array.from(
    { length: PHOTO_WIDTH * PHOTO_HEIGHT },
    (_, i) => Math.floor(i / PHOTO_WIDTH)
  );
  surface[surface.length - 1] = 100000;
  const map = compactDepth(surface);
  expect(map).toHaveLength(144 * 256);
  expect(map[0]).toBe(0);
  expect(map[map.length / 2]).toBeGreaterThan(119);
  expect(map[map.length / 2]).toBeLessThan(135);
  expect(map.at(-1)).toBe(255);
  expect(Buffer.from(encodeDepth(map), 'base64').equals(Buffer.from(map))).toBe(
    true
  );
});
it('handles flat surfaces and rejects invalid depth', () => {
  const input = new Float32Array(PHOTO_WIDTH * PHOTO_HEIGHT);
  expect(compactDepth(input).at(-1)).toBe(128);
  input[30] = NaN;
  expect(() => compactDepth(input)).toThrow('Invalid depth value');
  expect(() => compactDepth(new Float32Array(1))).toThrow(
    'Unexpected depth grid'
  );
});
