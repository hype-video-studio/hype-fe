<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX
} from '@lucide/vue';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import { frameAtTime } from '#shared/studio-timeline';
import { frameTimecode } from '~/utils/editor/frameTimecode';

const props = defineProps<{
  time: number;
  duration: number;
  playing: boolean;
  volume: number;
  canPreview: boolean;
  preparingPicture?: boolean;
}>();
const emit = defineEmits<{
  step: [frames: number];
  toggle: [];
  volume: [percent: number];
  seek: [seconds: number];
}>();
const overlay = shallowRef<HTMLElement>();
const fullscreen = shallowRef(false);
const idle = shallowRef(false);
const disabled = computed(() => !props.canPreview || props.preparingPicture);
const frames = computed(() => Math.round(props.duration * fps));
const frame = computed(() => Math.min(frames.value, frameAtTime(props.time)));
const lastAudibleVolume = shallowRef(100);
let timer: ReturnType<typeof setTimeout> | undefined;

function reveal() {
  clearTimeout(timer);
  idle.value = false;
  if (props.playing)
    timer = setTimeout(() => {
      idle.value = true;
    }, 2400);
}
watch(() => props.playing, reveal);
function clickVideo(event: PointerEvent) {
  const showOnly = event.pointerType === 'touch' && idle.value;
  reveal();
  if (!showOnly && !disabled.value) emit('toggle');
}
function syncFullscreen() {
  fullscreen.value =
    document.fullscreenElement === overlay.value?.parentElement;
  reveal();
}
function toggleFullscreen() {
  const screen = overlay.value?.parentElement;
  if (!screen) return;
  if (fullscreen.value) void document.exitFullscreen().catch(() => {});
  else void screen.requestFullscreen?.().catch(() => {});
}
onMounted(() => {
  syncFullscreen();
  document.addEventListener('fullscreenchange', syncFullscreen);
});
onBeforeUnmount(() => {
  clearTimeout(timer);
  document.removeEventListener('fullscreenchange', syncFullscreen);
});
function changeVolume(percent: number) {
  if (percent > 0) lastAudibleVolume.value = percent;
  emit('volume', percent);
}
</script>
<template>
  <div
    ref="overlay"
    class="player @container absolute inset-0 text-white"
    :class="{ 'is-idle': idle }"
    @pointermove="$event.pointerType === 'mouse' && reveal()"
    @focusin="reveal"
    @click.self="clickVideo"
  >
    <div
      class="controls absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 via-black/55 via-45% to-transparent px-2 pt-8 motion-safe:transition-opacity motion-safe:duration-200 @min-[400px]:px-4"
      @pointerdown="reveal"
      @click.self="clickVideo"
    >
      <div
        class="group/seek relative mx-1 flex h-5 items-center rounded-full"
        :style="{ '--played': (frame / (frames || 1)) * 100 + '%' }"
      >
        <div
          class="pointer-events-none relative h-[3px] w-full rounded-full bg-white/35 group-focus-within/seek:h-[5px] group-hover/seek:h-[5px]"
        >
          <div
            class="absolute inset-y-0 left-0 w-(--played) rounded-full bg-system-blue"
          />
          <span
            class="absolute top-1/2 left-(--played) size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow group-hover/seek:scale-125 motion-safe:transition-transform"
          />
        </div>
        <input
          type="range"
          min="0"
          :max="frames"
          :value="frame"
          :disabled="disabled"
          aria-label="미리보기 재생 위치"
          :aria-valuetext="frameTimecode(time)"
          class="absolute inset-y-0 -inset-x-2 h-full w-[calc(100%+16px)] cursor-pointer opacity-0"
          @input="
            emit(
              'seek',
              ($event.currentTarget as HTMLInputElement).valueAsNumber / fps
            )
          "
        />
      </div>
      <div class="flex items-center @min-[440px]:gap-1">
        <button
          type="button"
          :aria-label="playing ? '일시 정지' : '재생'"
          :disabled="disabled"
          @click="emit('toggle')"
        >
          <Pause v-if="playing" :size="18" fill="currentColor" />
          <Play v-else :size="18" fill="currentColor" />
        </button>
        <button
          type="button"
          aria-label="이전 프레임"
          title="이전 프레임"
          :disabled="disabled"
          @click="emit('step', -1)"
        >
          <SkipBack :size="15" fill="currentColor" />
        </button>
        <button
          type="button"
          aria-label="다음 프레임"
          title="다음 프레임"
          :disabled="disabled"
          @click="emit('step', 1)"
        >
          <SkipForward :size="15" fill="currentColor" />
        </button>
        <span
          class="mr-auto px-1 text-[11px] font-medium whitespace-nowrap tabular-nums @min-[400px]:px-2 @min-[400px]:text-xs"
          :title="frameTimecode(time)"
        >
          {{ frameTimecode(time).slice(3)
          }}<span class="hidden text-white/65 @min-[360px]:inline">
            / {{ frameTimecode(duration).slice(3) }}</span
          >
        </span>
        <div class="group relative flex items-center">
          <button
            type="button"
            aria-label="음소거"
            :aria-pressed="volume === 0"
            :disabled="!canPreview"
            @click="changeVolume(volume ? 0 : lastAudibleVolume)"
          >
            <VolumeX v-if="!volume" :size="18" />
            <Volume1 v-else-if="volume < 50" :size="18" />
            <Volume2 v-else :size="18" />
          </button>
          <div
            class="invisible absolute bottom-full left-1/2 -translate-x-1/2 pb-5 group-hover:visible group-focus-within:visible"
          >
            <div
              class="flex items-center rounded-full border border-white/15 bg-black/80 px-3 shadow-lg backdrop-blur-md"
            >
              <input
                aria-label="음량"
                :aria-valuetext="volume + '%'"
                type="range"
                min="0"
                max="100"
                :value="volume"
                :disabled="!canPreview"
                @input="
                  changeVolume(
                    ($event.currentTarget as HTMLInputElement).valueAsNumber
                  )
                "
                class="h-8 w-20 cursor-pointer accent-white"
              />
            </div>
          </div>
        </div>
        <slot />
        <button
          v-if="overlay?.parentElement?.requestFullscreen"
          type="button"
          :aria-label="fullscreen ? '전체 화면 종료' : '전체 화면'"
          @click="toggleFullscreen"
        >
          <Minimize v-if="fullscreen" :size="17" />
          <Maximize v-else :size="17" />
        </button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.player {
  cursor: pointer;
}
.controls {
  cursor: default;
  padding-bottom: max(6px, env(safe-area-inset-bottom));
}
.controls :deep(button) {
  display: grid;
  place-items: center;
  width: clamp(32px, 8cqw, 40px);
  height: clamp(32px, 8cqw, 40px);
  border-radius: 50%;
  cursor: pointer;
}
.controls :deep(button:enabled:hover) {
  background: rgb(255 255 255 / 16%);
}
.controls :deep(button:disabled) {
  cursor: default;
  opacity: 0.4;
}
.controls
  :deep(button[aria-pressed='true'][aria-label='자막 미리보기']:enabled) {
  color: var(--color-system-blue-contrast);
}
.controls :deep(button:focus-visible),
.controls div:has(> input:focus-visible) {
  outline: 2px solid white;
  outline-offset: 1px;
}
.is-idle:not(:has(:focus-visible, :active)) {
  cursor: none;
}
.is-idle:not(:has(:focus-visible, :active)) .controls {
  opacity: 0;
  pointer-events: none;
}
</style>
