<script setup lang="ts">
import { type Placement } from '../../utils/resizeGrid';

const props = defineProps<Placement>();
</script>
<template>
  <div
    data-cell="true"
    :style="{
      overflow: 'auto',
      minHeight: 0,
      minWidth: 0,
      gridColumn: `${1 + 2 * (props.column ?? 0)} / span ${2 * (props.columnSpan ?? 1) - 1}`,
      gridRow: `${1 + 2 * (props.row ?? 0)} / span ${2 * (props.rowSpan ?? 1) - 1}`
    }"
  >
    <slot />
  </div>
</template>
