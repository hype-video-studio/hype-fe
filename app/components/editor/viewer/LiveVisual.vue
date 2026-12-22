<script setup lang="ts">
import { useEditorClock } from '~/composables/editor/useEditorClock';

import { computed, ref, watch, onBeforeUnmount } from 'vue';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import {
  visualStyle,
  visualThumbnail,
  type VisualAsset,
  type VisualClip
} from '#shared/studio-visual';
const { frames: trackFrames } = useEditorClock();
const props = defineProps<{
  asset: VisualAsset;
  layer: VisualClip;
  url: string;
  frame: number;
  playing: boolean;
}>();
const emit = defineEmits<{ fail: [] }>();
const movie = ref<HTMLVideoElement>();
const url = computed(
  () => props.url + '/' + encodeURIComponent(props.asset.id) + '/content'
);
const offset = computed(
  () => Math.min(trackFrames.value - 1, props.frame) - props.layer.startFrame
);
const active = computed(
  () => offset.value >= 0 && offset.value < props.layer.durationFrames
);
// Only mount sources close to the playhead. Each source is normalized, muted and owned by this project.
const near = computed(
  () => offset.value >= -fps && offset.value < props.layer.durationFrames + fps
);
function sync() {
  const player = movie.value;
  if (!player) return;
  const running = active.value && props.playing;
  if (!running) player.pause();
  const target =
    (props.layer.sourceInFrame +
      Math.min(props.layer.durationFrames - 1, Math.max(0, offset.value)) +
      0.25) /
    fps;
  if (
    player.readyState >= 1 &&
    (!player.seeking || !running) &&
    Math.abs(player.currentTime - target) > (running ? 2.5 : 0.35) / fps
  )
    player.currentTime = target;
  if (running && player.paused && !player.ended)
    void player.play().catch(() => {});
}
watch([movie, offset, () => props.playing, () => props.layer], sync, {
  flush: 'post'
});
onBeforeUnmount(() => movie.value?.pause());
</script>
<template>
  <template v-if="near">
    <img
      v-if="asset.kind === 'PHOTO'"
      v-show="active"
      :src="url"
      alt=""
      :style="visualStyle(layer)"
      class="absolute object-contain"
      @error="emit('fail')"
    />
    <video
      v-else
      ref="movie"
      v-show="active"
      muted
      playsinline
      crossorigin="use-credentials"
      preload="auto"
      :src="url"
      :poster="visualThumbnail(props.url, asset.id)"
      @loadedmetadata="sync"
      @canplay="sync"
      @error="emit('fail')"
      :style="visualStyle(layer)"
      class="absolute object-contain"
    />
  </template>
</template>
