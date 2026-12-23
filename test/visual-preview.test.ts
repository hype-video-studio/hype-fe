import { expect, it } from 'vitest';
import {
  pictureAt,
  picturePositions,
  pictureOpacity
} from '../shared/studio-timeline';
import {
  OVERLAY_CORNERS,
  OVERLAY_SIZES,
  placeVisual,
  visualStyle,
  validGeometry
} from '../shared/studio-visual';

it('aligns new overlays above the subtitle band while preserving older positioning', () => {
  const asset = {
    id: 'source',
    kind: 'PHOTO' as const,
    name: 'image.jpg',
    durationFrames: 720
  };
  const visual = placeVisual(asset, 'first', 'OVERLAY', 0);
  expect(visualStyle({ ...visual, corner: null }).top).toBe('1.875%');
  expect(visualStyle(visual).top).toBe('12.03125%');
  for (const corner of OVERLAY_CORNERS)
    for (const size of OVERLAY_SIZES) {
      const item = visualStyle({ ...visual, corner, size });
      expect(
        parseFloat(item.top ?? '0') + parseFloat(item.height)
      ).toBeLessThan(74);
      expect(parseFloat(item.bottom ?? '0')).toBe(
        corner.startsWith('BOTTOM') ? 27.03125 : 0
      );
    }
  expect(validGeometry({ ...visual, size: '999' as never })).toBe(false);
});
it('computes the same fade edges and reordered source frame as the encoder', () => {
  const cuts = picturePositions([
    {
      id: 'a',
      cutIndex: 1,
      sourceInFrame: 480,
      sourceOutFrame: 720,
      fadeInFrames: 12,
      fadeOutFrames: 4
    },
    { id: 'b', cutIndex: 0, sourceInFrame: 0, sourceOutFrame: 480 }
  ]);
  for (const [frame, expected] of [
    [0, 0],
    [6, 0.5],
    [18, 1],
    [237, 0.5],
    [239, 0],
    [240, 1]
  ]) {
    expect(pictureOpacity(pictureAt(cuts, frame))).toBe(expected);
  }
  expect(pictureAt(cuts, 239)?.sourceFrame).toBe(719);
  expect(pictureAt(cuts, 240)?.sourceFrame).toBe(0);
});
