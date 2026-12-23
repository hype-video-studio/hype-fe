import { TOTAL_FRAMES } from '#shared/studio-audio';
import { VISUAL_ASSET_DRAG, VISUAL_CLIP_DRAG } from '#shared/studio-visual';

export function visualDropFrame(
  event: DragEvent,
  timelineFrames = TOTAL_FRAMES
) {
  const { left, width } = (
    event.currentTarget as HTMLElement
  ).getBoundingClientRect();
  if (!width) return null;
  return Math.max(
    0,
    Math.min(
      timelineFrames - 1,
      Math.floor(((event.clientX - left) * timelineFrames) / width)
    )
  );
}

export function hasVisualDrag(event: DragEvent) {
  return (
    event.dataTransfer?.types.some(
      (type) => type === VISUAL_ASSET_DRAG || type === VISUAL_CLIP_DRAG
    ) ?? false
  );
}
