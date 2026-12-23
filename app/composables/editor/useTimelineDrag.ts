import { onBeforeUnmount, shallowRef, watch } from 'vue';
import { TOTAL_FRAMES } from '#shared/studio-audio';
import { snapPictureFrame } from '#shared/studio-timeline';

type Track = Pick<DOMRect, 'left' | 'width'>;

export function timelineFrameAt(
  x: number,
  track: Track,
  targets: number[],
  frames = TOTAL_FRAMES
) {
  if (track.width <= 0) return null;
  const progress = Math.max(0, Math.min(1, (x - track.left) / track.width));
  const frame = Math.round(progress * frames);
  return snapPictureFrame(
    frame,
    targets,
    Math.ceil((7 * frames) / track.width)
  );
}

export function timelineScrollStep(x: number, track: Track) {
  const edge = Math.min(32, track.width / 4);
  const left = x - track.left;
  const right = track.width - left;
  if (Math.min(left, right) >= edge) return 0;
  return (
    Math.sign(left - right) *
    Math.min(18, Math.ceil((edge - Math.min(left, right)) / 2))
  );
}

type Drag = {
  move: (x: number, y: number) => void;
  drop?: () => void;
  end?: () => void;
  threshold?: number;
};

// Read the track bounds again after scrolling so a zoomed timeline stays under
// the pointer even when the finger is held still at the edge of the viewport.
export function useTimelineDrag() {
  const dragging = shallowRef(false);
  let cancel: (() => void) | undefined;
  onBeforeUnmount(() => cancel?.());

  function start(event: PointerEvent, drag: Drag) {
    if (cancel || !event.isPrimary || event.button !== 0) return false;
    const target = event.currentTarget as HTMLElement;
    const viewport = target.closest<HTMLElement>('[data-timeline-viewport]');
    const id = event.pointerId;
    const { clientX: origin } = event;
    let x = origin;
    let y = event.clientY;
    let raf = 0;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    target.setPointerCapture(id);
    event.preventDefault();
    dragging.value = !drag.threshold;

    function update() {
      raf = 0;
      if (viewport && viewport.scrollWidth > viewport.clientWidth) {
        const step = timelineScrollStep(x, viewport.getBoundingClientRect());
        const before = viewport.scrollLeft;
        viewport.scrollLeft += step;
        if (viewport.scrollLeft !== before) raf = requestAnimationFrame(update);
      }
      drag.move(x, y);
    }
    function move(e: PointerEvent) {
      if (e.pointerId !== id) return;
      x = e.clientX;
      y = e.clientY;
      if (!dragging.value && Math.abs(x - origin) < (drag.threshold ?? 0))
        return;
      dragging.value = true;
      if (!raf) raf = requestAnimationFrame(update);
    }
    function finish() {
      listeners.abort();
      cancelAnimationFrame(raf);
      if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
      dragging.value = false;
      cancel = undefined;
      drag.end?.();
    }
    function release(e: PointerEvent) {
      if (e.pointerId !== id) return;
      try {
        if (e.type === 'pointerup' && dragging.value) {
          drag.move(e.clientX, e.clientY);
          drag.drop?.();
        }
      } finally {
        finish();
      }
    }
    cancel = finish;
    target.addEventListener('pointermove', move, options);
    target.addEventListener('pointerup', release, options);
    target.addEventListener('pointercancel', release, options);
    target.addEventListener('lostpointercapture', release, options);
    window.addEventListener('blur', finish, options);
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') finish();
      },
      options
    );
    return true;
  }
  return { dragging, start, cancel: () => cancel?.() };
}

// Keep native desktop and media-library drops. Touch browsers often reserve
// native dragging for long-press menus, so reorder horizontally by pointer.
export function useTimelineCutDrag<T>(
  scope: () => string,
  disabled: () => boolean,
  move: (item: T, slot: number) => void
) {
  const slot = shallowRef<number | null>(null);
  const drag = useTimelineDrag();
  watch([scope, disabled], drag.cancel);

  function grab(event: PointerEvent, item: T) {
    if (event.pointerType === 'mouse' || disabled()) return;
    const button = event.currentTarget as HTMLButtonElement;
    const lane = button.closest('ol');
    if (!lane) return;
    drag.start(event, {
      threshold: 5,
      move(x, y) {
        const bounds = lane.getBoundingClientRect();
        if (y < bounds.top - 16 || y > bounds.bottom + 16) {
          slot.value = null;
          return;
        }
        const clips = lane.querySelectorAll(':scope > li > button');
        const before = Array.from(clips).findIndex((node) => {
          const box = node.getBoundingClientRect();
          return x < box.left + box.width / 2;
        });
        slot.value = before < 0 ? clips.length : before;
      },
      drop() {
        if (!disabled() && slot.value !== null) move(item, slot.value);
      },
      end() {
        slot.value = null;
      }
    });
  }
  return { slot, grab };
}
