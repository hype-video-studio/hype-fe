<script setup lang="ts">
import { inject, shallowRef } from 'vue';
import { gridKey, type Placement, type Axis } from '../../utils/resizeGrid';

const props = defineProps<Placement & { type: Axis; label: string }>();
const grid = inject(gridKey)!;
const drag = shallowRef<{
  initial: number[];
  start: number;
  id: number;
} | null>(null);
const boundary = () => props[props.type] ?? 1;
const coordinate = (event: PointerEvent) =>
  props.type === 'column' ? event.clientX : event.clientY;
function startDrag(event: PointerEvent) {
  if (event.button !== 0) return;
  event.preventDefault();
  const el = event.currentTarget as HTMLElement;
  el.focus();
  el.setPointerCapture(event.pointerId);
  drag.value = {
    id: event.pointerId,
    initial: grid.sizes(props.type),
    start: coordinate(event)
  };
}
function moveDrag(event: PointerEvent) {
  if (drag.value?.id === event.pointerId)
    grid.move(
      props.type,
      boundary(),
      drag.value.initial,
      coordinate(event) - drag.value.start
    );
}
function resizeWithKeyboard(event: KeyboardEvent) {
  if (event.key === 'F6') {
    event.preventDefault();
    const el = event.currentTarget as HTMLElement;
    const siblings = Array.from(
      el.parentElement!.querySelectorAll<HTMLElement>(
        '[role="separator"][aria-orientation="' +
          el.getAttribute('aria-orientation') +
          '"]'
      )
    );
    siblings[
      (siblings.indexOf(el) + (event.shiftKey ? -1 : 1) + siblings.length) %
        siblings.length
    ]?.focus();
    return;
  }
  const direction = (
    props.type === 'column'
      ? ['ArrowLeft', 'ArrowRight']
      : ['ArrowUp', 'ArrowDown']
  ).indexOf(event.key);
  if (direction < 0 && event.key !== 'Home' && event.key !== 'End') return;
  event.preventDefault();
  const initial = grid.sizes(props.type);
  const step = initial.reduce((sum, n) => sum + n, 0) * 0.05;
  grid.move(
    props.type,
    boundary(),
    initial,
    event.key === 'Home'
      ? -Infinity
      : event.key === 'End'
        ? Infinity
        : direction
          ? step
          : -step
  );
}
</script>
<template>
  <div
    role="separator"
    :aria-label="props.label"
    :class="props.type === 'column' ? 'cursor-col-resize' : 'cursor-row-resize'"
    :aria-valuenow="grid.metrics(props.type, boundary()).now"
    :aria-valuemin="grid.metrics(props.type, boundary()).min"
    :aria-valuemax="grid.metrics(props.type, boundary()).max"
    @dblclick="grid.reset(props.type, boundary())"
    :tabindex="0"
    :aria-orientation="props.type === 'column' ? 'vertical' : 'horizontal'"
    :style="{
      gridColumn: props.type === 'column' ? String(boundary() * 2) : '1 / -1',
      gridRow:
        props.type === 'row'
          ? String(boundary() * 2)
          : `1 / ${(props.rowSpan ?? 1) * 2 + 1}`,
      touchAction: 'none'
    }"
    @pointerdown="startDrag"
    @pointermove="moveDrag"
    @lostpointercapture="drag = null"
    @keydown="resizeWithKeyboard"
  />
</template>
