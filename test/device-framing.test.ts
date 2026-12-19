import { expect, it } from 'vitest';
import {
  frameTransform,
  selectedFrames,
  type FrameChoice
} from '~/utils/device/framing';

it('sends only the selected, decoded photos in storyboard order', () => {
  const choice: FrameChoice = {
    index: 3,
    position: 60,
    move: 'PULL',
    available: true,
    ready: true,
    included: true
  };
  const data: FrameChoice[] = [
    choice,
    { ...choice, index: 1, position: 0, move: 'RIGHT' },
    { ...choice, index: 2, available: false },
    { ...choice, index: 4, ready: false },
    { ...choice, index: 0, included: false }
  ];
  expect(selectedFrames(data)).toEqual([
    { index: 1, position: 0, move: 'RIGHT' },
    { index: 3, position: 60, move: 'PULL' }
  ]);
  expect(data[0].index).toBe(3);
});

it('matches the crop endpoints and clamps the browser preview to the cut', () => {
  expect(frameTransform('PUSH', -1)).toBe('scale(1)');
  expect(frameTransform('PULL', 2)).toBe('scale(1)');
  expect(frameTransform('STILL', 0.2)).toBe('none');
  const s = frameTransform('PUSH', 1);
  expect(Number(s.slice(6, -1))).toBeCloseTo(1 / 0.93);
  expect(frameTransform('PULL', 0)).toBe(s);
  expect(frameTransform('LEFT', 0)).toBe(frameTransform('RIGHT', 1));
  expect(frameTransform('RIGHT', 0)).toBe(frameTransform('LEFT', 1));
  expect(frameTransform('RIGHT', 1)).toMatch(/^translateX\(-4\.34/);
  expect(frameTransform('LEFT', 1)).toMatch(/^translateX\(4\.34/);
});
