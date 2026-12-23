<script setup lang="ts">
import { provide, ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { gridKey, type Axis, type Track } from '../../utils/resizeGrid';

const props = defineProps<{ columns: Track[]; rows: Track[] }>();
const element = ref<HTMLElement>();
const custom = ref<Partial<Record<Axis, number[]>>>({});
watch(
  () => props.columns,
  () => {
    delete custom.value.column;
  }
);
watch(
  () => props.rows,
  () => {
    delete custom.value.row;
  }
);
const tracks = (axis: Axis) => (axis === 'column' ? props.columns : props.rows);
function sizes(axis: Axis) {
  if (!element.value) return [];
  const style = getComputedStyle(element.value);
  return (
    axis === 'column' ? style.gridTemplateColumns : style.gridTemplateRows
  )
    .split(' ')
    .filter((_, i) => i % 2 === 0)
    .map(parseFloat);
}
function move(axis: Axis, boundary: number, initial: number[], delta: number) {
  const next = initial.slice();
  const direction = delta >= 0 ? 1 : -1;
  const grow = direction > 0 ? boundary - 1 : boundary;
  let remaining = Math.abs(delta);
  for (
    let i = grow + direction;
    i >= 0 && i < next.length && remaining > 0;
    i += direction
  ) {
    const amount = Math.min(
      remaining,
      Math.max(0, next[i]! - tracks(axis)[i]!.minSize)
    );
    next[i]! -= amount;
    next[grow]! += amount;
    remaining -= amount;
  }
  custom.value[axis] = next;
}
const measured = ref({ width: 0, height: 0 });
onMounted(() => {
  const observer = new ResizeObserver(([entry]) => {
    if (entry)
      measured.value = {
        width: entry.contentRect.width,
        height: entry.contentRect.height
      };
  });
  observer.observe(element.value!);
  onBeforeUnmount(() => observer.disconnect());
});
function metrics(axis: Axis, boundary: number) {
  const items = tracks(axis);
  const total =
    (axis === 'column' ? measured.value.width : measured.value.height) -
    (items.length - 1) * 8;
  const current = custom.value[axis] ?? sizes(axis);
  const sum = current.reduce((a, b) => a + b, 0);
  const percent = (px: number) =>
    total > 0 ? Math.round((px * 100000) / total) / 1000 : 0;
  const index = boundary - 1;
  return {
    now: sum ? Math.round((current[index]! / sum) * 100000) / 1000 : 0,
    min: percent(items[index]!.minSize),
    max:
      100 -
      percent(
        items.reduce((sum, t, i) => sum + (i === index ? 0 : t.minSize), 0)
      )
  };
}
function reset(axis: Axis, boundary: number) {
  const items = tracks(axis);
  const index =
    items[boundary - 1]?.defaultSize !== undefined ? boundary - 1 : boundary;
  const preferred = items[index]?.defaultSize;
  if (preferred === undefined) return;
  const initial = sizes(axis);
  const desired =
    typeof preferred === 'number'
      ? preferred
      : (parseFloat(preferred) * initial.reduce((a, b) => a + b, 0)) / 100;
  move(
    axis,
    boundary,
    initial,
    (desired - initial[index]!) * (index === boundary ? -1 : 1)
  );
}
provide(gridKey, { sizes, move, reset, metrics });
function template(axis: Axis) {
  const items = tracks(axis);
  const available =
    (axis === 'column' ? measured.value.width : measured.value.height) -
    (items.length - 1) * 8;
  if (
    !custom.value[axis] &&
    available > 0 &&
    items.some((item) => typeof item.defaultSize === 'number')
  ) {
    const percentages = items.map(({ defaultSize }) =>
      typeof defaultSize === 'number'
        ? (defaultSize / available) * 100
        : parseFloat(defaultSize ?? '0')
    );
    const remainder = 100 - percentages.reduce((sum, n) => sum + n, 0);
    return items
      .map(
        (item, i) =>
          `minmax(${item.minSize}px,${(item.defaultSize === undefined ? remainder : percentages[i]!).toFixed(3)}fr)`
      )
      .join(' auto ');
  }
  return items
    .map(({ defaultSize, minSize }, i) => {
      if (custom.value[axis])
        return `minmax(${minSize}px,${custom.value[axis]![i]}fr)`;
      if (typeof defaultSize === 'number') return defaultSize + 'px';
      if (items.some((t) => typeof t.defaultSize === 'number')) {
        if (!defaultSize) return 'minmax(' + minSize + 'px,1fr)';
        const fraction = parseFloat(defaultSize) / 100;
        return `max(${minSize}px,calc(${defaultSize} - ${(items.length - 1) * 8 * fraction}px))`;
      }
      return `minmax(${minSize}px,${parseFloat(defaultSize ?? '1')}fr)`;
    })
    .join(' auto ');
}
</script>
<template>
  <div
    ref="element"
    data-grid="true"
    class="grid size-full touch-none overflow-hidden"
    :style="{
      gridTemplateColumns: template('column'),
      gridTemplateRows: template('row')
    }"
  >
    <slot />
  </div>
</template>
