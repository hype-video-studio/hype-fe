import { describe, expect, it } from 'vitest';
import {
  timelineFrameAt,
  timelineScrollStep
} from '~/composables/editor/useTimelineDrag';
import { TOTAL_FRAMES } from '#shared/studio-audio';

describe('timeline pointer coordinates', () => {
  it('maps the scrolled, zoomed track to the 24 fps output clock', () => {
    const track = { left: -600, width: 2880 };
    expect(timelineFrameAt(120, track, [])).toBe(180);
    expect(timelineFrameAt(123, track, [])).toBe(181);
    expect(timelineFrameAt(0, { left: 20, width: 320 }, [])).toBe(0);
    expect(timelineFrameAt(340, { left: 20, width: 320 }, [])).toBe(
      TOTAL_FRAMES
    );
    expect(timelineFrameAt(1000, { left: 20, width: 320 }, [])).toBe(
      TOTAL_FRAMES
    );
    expect(timelineFrameAt(10, { left: 0, width: 0 }, [])).toBeNull();
  });

  it('snaps cuts and markers only inside the pointer tolerance', () => {
    const track = { left: 20, width: 720 };
    expect(timelineFrameAt(164 + 7, track, [144, 320])).toBe(144);
    expect(timelineFrameAt(164 + 8, track, [144, 320])).toBe(152);
    expect(timelineFrameAt(338, track, [144, 320])).toBe(320);
    expect(timelineFrameAt(338, track, [])).toBe(318);
    expect(timelineFrameAt(338, { left: 20, width: 1440 }, [144, 320])).toBe(
      159
    );
  });

  it('scrolls toward the nearest edge only while an edge is approached', () => {
    const area = { left: 24, width: 320 };
    expect(timelineScrollStep(180, area)).toBe(0);
    expect(timelineScrollStep(39, area)).toBeLessThan(0);
    expect(timelineScrollStep(325, area)).toBeGreaterThan(0);
    expect(timelineScrollStep(345, area)).toBeGreaterThan(
      timelineScrollStep(325, area)
    );
    expect(timelineScrollStep(-500, area)).toBe(
      -timelineScrollStep(1000, area)
    );
  });
});
