<script setup lang="ts">
import { shallowRef, onMounted } from 'vue';
import {
  Maximize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX
} from '@lucide/vue';
import { frameTimecode } from '~/utils/editor/frameTimecode';
import { tool } from '~/utils/editor/studioStyles';
defineProps<{
  time: number;
  playing: boolean;
  volume: number;
  canPreview: boolean;
  preparingPicture?: boolean;
}>();
const emit = defineEmits<{
  step: [frames: number];
  toggle: [];
  volume: [percent: number];
  fullscreen: [];
}>();
const mounted = shallowRef(false);
onMounted(() => {
  mounted.value = true;
});
const lastAudibleVolume = shallowRef(100);
function changeVolume(percent: number) {
  if (percent > 0) lastAudibleVolume.value = percent;
  emit('volume', percent);
}
</script>
<template>
  <div class="flex h-11 shrink-0 items-center justify-center gap-1 px-2">
    <span class="mr-auto text-xs tabular-nums">{{
      frameTimecode(time)
    }}</span><button
      type="button"
      :class="tool"
      aria-label="이전 프레임"
      @click="emit('step', -1)"
    >
      <SkipBack :size="14" /></button
    ><button
      type="button"
      :class="tool"
      :aria-label="playing ? '일시 정지' : '재생'"
      :disabled="!mounted || !canPreview || preparingPicture"
      @click="emit('toggle')"
    >
      <Pause v-if="playing" :size="16" /><Play v-else :size="16" /></button
    ><button
      type="button"
      :class="tool"
      aria-label="다음 프레임"
      @click="emit('step', 1)"
    >
      <SkipForward :size="14" />
    </button>
    <div class="group relative ml-auto flex items-center">
      <button
        type="button"
        :class="tool"
        aria-label="음소거"
        :aria-pressed="volume === 0"
        :disabled="!canPreview"
        @click="() => changeVolume(volume ? 0 : lastAudibleVolume)"
      >
        <VolumeX v-if="volume === 0" :size="16" /><template v-else
          ><Volume1 v-if="volume < 50" :size="16" /><Volume2 v-else :size="16"
        /></template>
      </button>
      <div
        class="invisible absolute right-0 bottom-full z-20 pb-1 group-hover:visible group-focus-within:visible lg:inset-y-0 lg:right-full lg:pb-0"
      >
        <div
          class="flex h-8 items-center rounded-full bg-surface-outer/95 px-3 shadow-sm"
        >
          <input
            aria-label="음량"
            :aria-valuetext="volume + '%'"
            type="range"
            :min="0"
            :max="100"
            :value="volume"
            :disabled="!canPreview"
            @input="
              (event) =>
                changeVolume(
                  (event.currentTarget as HTMLInputElement).valueAsNumber
                )
            "
            class="h-7 w-20 cursor-pointer accent-current focus-visible:outline-(--edit-accent)"
          />
        </div>
      </div>
    </div>
    <slot />
    <button
      type="button"
      :class="tool"
      aria-label="전체 화면"
      @click="emit('fullscreen')"
    >
      <Maximize :size="14" />
    </button>
  </div>
</template>
