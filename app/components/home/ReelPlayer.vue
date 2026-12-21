<script setup lang="ts">
import { ref, computed } from 'vue';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  X,
  Clapperboard
} from '@lucide/vue';
defineProps<{ working: boolean; sampleEditing: boolean }>();
defineEmits<{ sample: [] }>();
const player = ref<HTMLVideoElement>();
const dialog = ref<HTMLDialogElement>();
function preview() {
  dialog.value?.showModal();
  if (player.value?.paused) void toggle();
}
function close() {
  player.value?.pause();
  dialog.value?.close();
}
const at = ref(0),
  running = ref(false),
  muted = ref(true),
  error = ref('');
const percent = computed(() => Math.min(100, (at.value / 30) * 100));
const positions = [
  '문무대왕릉',
  '대릉원',
  '첨성대',
  '교촌마을',
  '불국사',
  '동궁과 월지',
  '월정교'
];
const location = computed(
  () =>
    positions[
      [0, 4.38, 8.75, 13.13, 15.63, 20, 24.38].findLastIndex(
        (t) => t <= at.value
      )
    ]
);
async function toggle() {
  const v = player.value;
  if (!v) return;
  if (!v.paused) {
    v.pause();
    return;
  }
  try {
    error.value = '';
    await v.play();
  } catch {
    error.value = '샘플을 열 수 없어요. 다시 재생해 주세요.';
  }
}
function seek(e: Event) {
  const value = Number((e.target as HTMLInputElement).value);
  if (player.value) player.value.currentTime = value;
  at.value = value;
}
async function fullscreen() {
  const v = player.value;
  if (!v) return;
  try {
    if (v.requestFullscreen) await v.requestFullscreen();
    else v.controls = true;
  } catch {
    v.controls = true;
  }
}
</script>
<template>
  <section aria-label="경주 촬영 샘플" class="absolute inset-0">
    <button
      type="button"
      aria-label="경주 샘플 재생"
      aria-haspopup="dialog"
      @click="preview"
      class="absolute inset-0 grid size-full place-items-center rounded-2xl focus-visible:outline-offset-[-4px]"
    >
      <span
        class="grid size-11 place-items-center rounded-full border border-white/25 bg-black/50 text-white backdrop-blur opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"
        ><Play class="size-4 translate-x-px fill-current"
      /></span>
    </button>
    <dialog
      ref="dialog"
      class="fixed inset-0 m-auto max-h-[95dvh] w-[min(840px,95vw)] overflow-y-auto rounded-2xl border border-white/10 p-3 shadow-xl sm:p-5"
      aria-labelledby="reel-title"
      @close="player?.pause()"
    >
      <div class="mb-3 flex items-center justify-between">
        <h2 class="font-semibold" id="reel-title">경주, 바다에서 월정교까지</h2>
        <button
          type="button"
          class="grid size-9 place-items-center rounded-full hover:bg-white/10"
          aria-label="샘플 닫기"
          @click="close"
        >
          <X :size="18" />
        </button>
      </div>
      <div
        class="relative isolate aspect-video w-full overflow-hidden rounded-2xl bg-black"
      >
        <video
          ref="player"
          class="size-full object-contain"
          poster="/edit/cover.jpg"
          :src="'/edit/gyeongju.mp4'"
          playsinline
          preload="none"
          :muted="muted"
          @play="running = true"
          @pause="running = false"
          @timeupdate="at = player?.currentTime ?? 0"
          aria-label="경주 여행 영상"
        />
        <button
          type="button"
          :aria-label="running ? '경주 샘플 일시 정지' : '경주 샘플 재생'"
          @click="toggle"
          class="group absolute inset-0 grid size-full place-items-center rounded-2xl focus-visible:outline-offset-[-4px]"
        >
          <span
            class="grid size-14 place-items-center rounded-full border border-white/60 bg-[#101013b8] text-white shadow-lg backdrop-blur-sm motion-safe:transition-transform group-hover:scale-105 sm:size-16"
            :class="
              running
                ? 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                : ''
            "
            ><Pause v-if="running" :size="22" fill="currentColor" /><Play
              v-else
              class="ml-1"
              :size="23"
              fill="currentColor"
          /></span>
        </button>
        <div
          class="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-linear-to-t from-black/80 to-transparent px-4 pt-8 pb-3 text-sm font-medium text-white"
        >
          <span class="flex items-center gap-2 text-xs sm:text-sm"
            ><Clapperboard class="max-sm:hidden" :size="15" /><span
              class="max-sm:hidden"
              aria-hidden="true"
              >경주 /</span
            >{{ location }}</span
          >
          <div class="pointer-events-auto flex items-center gap-2">
            <span class="text-xs tabular-nums whitespace-nowrap"
              >00:{{ String(Math.floor(at)).padStart(2, '0') }} / 00:30</span
            >
            <button
              type="button"
              class="grid size-8 place-items-center"
              :aria-label="muted ? '샘플 소리 켜기' : '샘플 음소거'"
              @click="muted = !muted"
            >
              <VolumeX v-if="muted" :size="18" /><Volume2 v-else :size="18" />
            </button>
            <button
              type="button"
              aria-label="샘플 전체 화면"
              class="grid size-8 place-items-center"
              @click="fullscreen"
            >
              <Maximize :size="17" />
            </button>
          </div>
        </div>
      </div>
      <div
        class="relative mt-2 h-10 w-full overflow-hidden rounded-md focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sky-200 bg-[url('/edit/strip.jpg')] bg-[length:100%_100%]"
        :style="{ '--played': percent + '%' }"
      >
        <div
          class="absolute inset-0 bg-black/40 [clip-path:inset(0_0_0_var(--played))]"
        ></div>
        <div
          class="absolute inset-0 [background:repeating-linear-gradient(to_right,transparent_0_calc(6.6667%_-_2px),#17171c_calc(6.6667%_-_2px)_6.6667%)]"
        ></div>
        <div
          class="absolute inset-y-0 w-[3px] bg-pink-400 shadow-[0_0_5px_#000]"
          :style="{ left: 'min(calc(100% - 3px), var(--played))' }"
        ></div>
        <input
          class="absolute inset-0 size-full cursor-pointer opacity-0"
          type="range"
          min="0"
          max="30"
          step="0.04"
          aria-label="경주 샘플 재생 위치"
          :aria-valuetext="`${Math.floor(at)}초 / 30초 · ${location}`"
          :value="at"
          @input="seek"
        />
      </div>
      <div class="mt-2 flex items-center justify-between gap-3 text-xs">
        <a
          href="/edit/gyeongju-credits.txt"
          target="_blank"
          rel="noopener"
          class="text-slate-400 underline underline-offset-4"
          >촬영·음악 출처</a
        >
        <button
          v-if="sampleEditing"
          type="button"
          :disabled="working"
          class="min-h-9 text-sm font-semibold text-sky-200 hover:underline"
          @click="
            close();
            $emit('sample');
          "
        >
          이 샘플로 편집 연습
        </button>
      </div>
      <p v-if="error" role="alert" class="text-red-300">{{ error }}</p>
    </dialog>
  </section>
</template>
<style scoped>
div:has(> input[type='range']:focus-visible) {
  outline: 2px solid var(--focus);
  outline-offset: 3px;
}
</style>
