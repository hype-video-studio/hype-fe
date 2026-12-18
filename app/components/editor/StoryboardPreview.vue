<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import type { ScriptCut } from '#shared/studio';

const props = defineProps<{
  cut: ScriptCut;
  source: string;
  time: number;
  clock: number;
  running: boolean;
  audio: string | null;
  volume: number;
}>();
defineEmits<{ failure: [] }>();
const sound = ref<HTMLAudioElement>();
const ratio = computed(() =>
  Math.max(
    0,
    Math.min(
      1,
      (props.time - props.cut.startSecond) /
        (props.cut.endSecond - props.cut.startSecond)
    )
  )
);
function sync() {
  const player = sound.value;
  if (!player) return;
  if (!props.running || !props.volume) {
    player.pause();
    return;
  }
  player.volume =
    (props.volume / 100) * Math.min(1, Math.max(0, 30 - props.clock));
  if (
    player.readyState &&
    Number.isFinite(player.duration) &&
    player.duration > 0
  ) {
    const t = props.clock % player.duration;
    if (!player.seeking && Math.abs(player.currentTime - t) > 0.15)
      player.currentTime = t;
  }
  if (player.paused) void player.play().catch(() => {});
}
watch(
  [
    () => props.running,
    () => props.clock,
    () => props.volume,
    () => props.audio,
    sound
  ],
  sync,
  { flush: 'post' }
);
onBeforeUnmount(() => sound.value?.pause());
</script>
<template>
  <div
    class="absolute top-1/2 left-1/2 aspect-[9/16] w-[min(100cqw,56.25cqh)] -translate-x-1/2 -translate-y-1/2 overflow-hidden bg-black"
  >
    <div
      class="absolute inset-0"
      :style="{ transform: 'scale(' + (1 + 0.035 * ratio) + ')' }"
    >
      <img
        aria-hidden="true"
        alt=""
        :src="source"
        class="absolute inset-0 size-full scale-125 object-cover opacity-70 blur-[2cqh]"
      />
      <img
        :src="source"
        :alt="cut.place + ' 장면'"
        class="absolute inset-0 size-full object-contain"
        @error="$emit('failure')"
      />
    </div>
    <span
      v-if="
        cut.photo &&
        !cut.photo.origin &&
        !cut.photo.url.startsWith('urn:hype:card:')
      "
      class="absolute bottom-[4%] left-[4%] rounded-sm bg-black/55 px-1 text-[clamp(7px,1.3cqh,12px)] text-white"
      >{{ cut.photo.credit }} · {{ cut.photo.license }}</span
    >
  </div>
  <audio
    v-if="audio"
    :key="audio"
    ref="sound"
    :src="audio"
    preload="metadata"
    loop
    crossorigin="use-credentials"
    @loadedmetadata="sync"
  />
</template>
