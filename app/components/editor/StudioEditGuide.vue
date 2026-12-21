<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  watch
} from 'vue';
import { MousePointer2, RotateCcw, SkipForward } from '@lucide/vue';
import { TOTAL_FRAMES } from '#shared/studio-audio';
import {
  buildPlan,
  type EditPlan,
  type EditStep
} from '~/utils/editor/assistant/plan';
import { scenes, type EditContext } from '~/utils/editor/assistant/context';

const props = defineProps<{
  base?: EditContext;
  plan: EditPlan | null;
  visible: boolean;
  desktop: boolean;
  replayable: boolean;
}>();
const emit = defineEmits<{ inspect: [frame: number] }>();
const showing = defineModel<EditPlan | null>('showing', { required: true });
const index = defineModel<number>('index', { required: true });
const host = shallowRef<HTMLElement>();
const enabled = shallowRef(true);
const reduced = shallowRef(false);
const cursor = shallowRef<{
  x: number;
  y: number;
  label: string;
  flip: boolean;
} | null>(null);
const highlight = shallowRef<{
  left: string;
  top: string;
  width: string;
  height: string;
} | null>(null);
const meter = shallowRef<number | null>(null);
const playback = shallowRef(0);
const running = computed(() => index.value >= 0);
const key = 'hype-edit-guide';
let timer = 0;
let release: (() => void) | undefined;
let previous: EditPlan | null = null;
let initial: number | null = null;
function stop() {
  window.clearTimeout(timer);
  release?.();
  release = undefined;
  index.value = -1;
  meter.value = null;
  cursor.value = null;
  highlight.value = null;
  showing.value = null;
}
function replay() {
  previous = null;
  playback.value++;
}
function toggle() {
  if (running.value) {
    if (initial !== null) emit('inspect', initial);
    stop();
    return;
  }
  enabled.value = !enabled.value;
  try {
    localStorage.setItem(key, enabled.value ? 'on' : 'off');
  } catch {
    /* This tab can still choose. */
  }
}
function interact(event: Event) {
  if (!running.value || !(event.target instanceof Element)) return;
  // A real timeline drag or click always takes precedence over the tour.
  if (!event.target.closest('[data-edit-chat]')) stop();
}
function skip(event: Event) {
  if (
    event instanceof KeyboardEvent &&
    (event.key !== 'Escape' || event.isComposing)
  )
    return;
  if (running.value) toggle();
}

onMounted(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const update = () => {
    reduced.value = motion.matches;
    if (motion.matches) stop();
  };
  update();
  try {
    enabled.value = localStorage.getItem(key) !== 'off';
  } catch {
    /* Use the default. */
  }
  motion.addEventListener('change', update);
  window.addEventListener('pointerdown', interact, true);
  window.addEventListener('resize', skip);
  window.addEventListener('keydown', skip);
  onBeforeUnmount(() => {
    stop();
    motion.removeEventListener('change', update);
    window.removeEventListener('pointerdown', interact, true);
    window.removeEventListener('resize', skip);
    window.removeEventListener('keydown', skip);
  });
});

function pause(ms: number) {
  return new Promise<void>((resolve) => {
    release = resolve;
    timer = window.setTimeout(resolve, ms);
  });
}

function lane(step: EditStep) {
  if (step.action.kind === 'VISUAL') return '[data-time-scale]';
  if (step.action.kind === 'SONG')
    return `[data-audio-drop-track="${step.action.clip.track}"],[data-audio-track="${step.action.clip.track}"]`;
  if (step.action.kind.includes('CAPTION')) return '[data-caption-lane]';
  if (['VOLUME', 'MUTE', 'MUSIC_IN', 'MUSIC_OUT'].includes(step.action.kind))
    return step.track === undefined
      ? '[data-audio-track]'
      : `[data-audio-track="${step.track}"]`;
  if (step.action.kind === 'ORIGINAL') return '[data-sound-tools]';
  return '[data-picture-clip]';
}

// The pointer is a decorative overlay scoped to this workspace. Never move focus or dispatch mouse events.
function point(
  root: HTMLElement,
  step: EditStep,
  position: number,
  label: string,
  scene = false
) {
  const target = props.desktop
    ? scene
      ? '[data-picture-clip]'
      : lane(step)
    : '[data-edit-step]';
  const items = Array.from(root.querySelectorAll<HTMLElement>(target));
  const isPicture = target === '[data-picture-clip]';
  const sceneIndex = props.base
    ? scenes(props.base).findIndex((s) => step.frame < s.end)
    : 0;
  const row = props.desktop
    ? (items[isPicture ? sceneIndex : 0] ??
      root.querySelector<HTMLElement>('[data-time-scale]'))
    : items[position];
  if (!row) return;
  const viewport = row.closest<HTMLElement>(
    '[data-timeline-viewport], [data-edit-log]'
  );
  const bounds = root.getBoundingClientRect();
  if (viewport) {
    const visible = viewport.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    if (box.bottom > visible.bottom - 4)
      viewport.scrollTop += box.bottom - visible.bottom + 6;
    else if (box.top < visible.top + 2)
      viewport.scrollTop += box.top - visible.top - 4;
  }
  if (viewport && props.desktop) {
    const visible = viewport.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    const x = isPicture
      ? box.left
      : box.left + (step.frame / TOTAL_FRAMES) * box.width;
    if (x < visible.left || x > visible.right - 8)
      viewport.scrollLeft += x - visible.left - visible.width / 5;
  }
  const rect = row.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const clip = viewport?.getBoundingClientRect() ?? bounds;
  const range = props.desktop && !isPicture && target !== '[data-sound-tools]';
  const start = range ? step.action.start / TOTAL_FRAMES : 0;
  const end = range ? step.action.end / TOTAL_FRAMES : 1;
  const left = Math.max(clip.left, rect.left + start * rect.width);
  const right = Math.min(clip.right, rect.left + end * rect.width);
  if (right <= left) return;
  // On phones, point to the row's inspect button without obscuring the user's text.
  const x =
    (props.desktop
      ? left + Math.min((right - left) * 0.65, 128)
      : Math.max(left, right - 24)) - bounds.left;
  const y = rect.top - bounds.top + rect.height * (props.desktop ? 0.56 : 0.42);
  cursor.value = { x, y, label, flip: x > bounds.width - 232 };
  highlight.value = {
    left: left - bounds.left + 'px',
    top: rect.top - bounds.top + 'px',
    width: Math.max(3, right - left) + 'px',
    height: rect.height + 'px'
  };
}

watch(
  [() => props.plan, () => props.visible, playback],
  async ([plan, visible], _, cleanup) => {
    stop();
    const base = props.base;
    if (!plan) {
      previous = null;
      return;
    }
    if (!visible || !base || plan === previous || !plan.steps.length) return;
    previous = plan;
    const first = plan.steps[0]!;
    const workspace = host.value?.closest<HTMLElement>('[data-edit-workspace]');
    if (!enabled.value || reduced.value || !workspace) {
      emit('inspect', first.frame);
      return;
    }
    initial = first.frame;
    let cancelled = false;
    cleanup(() => {
      cancelled = true;
      stop();
    });
    const alive = () => !cancelled && cursor.value !== null && props.visible;
    const box = workspace.getBoundingClientRect();
    const start = host.value!.getBoundingClientRect();
    showing.value = { picture: base.picture, audio: base.audio, steps: [] };
    index.value = 0;
    cursor.value = {
      x: start.left - box.left + 15,
      y: start.top - box.top,
      label: '',
      flip: true
    };
    await nextTick();
    if (!alive()) return;
    await pause(70);
    if (!alive()) return;
    const scene = scenes(base).find((s) => first.frame < s.end);
    point(workspace, first, 0, `${(scene?.index ?? 0) + 1}번 장면 확인`, true);
    await pause(540);
    for (const [i, step] of plan.steps.entries()) {
      if (!alive()) return;
      index.value = i;
      initial = null;
      if (i === 0 || step.action.start > 0 || step.action.end < TOTAL_FRAMES)
        emit('inspect', step.frame);
      await nextTick();
      if (!alive()) return;
      meter.value =
        step.action.kind === 'VOLUME' && /^\d+%$/.test(step.before)
          ? parseInt(step.before, 10)
          : null;
      point(workspace, step, i, step.title);
      await pause(430);
      if (!alive()) return;
      showing.value =
        i === plan.steps.length - 1
          ? plan
          : buildPlan(
              base,
              plan.steps.slice(0, i + 1).map((s) => s.action)
            );
      if (cursor.value) {
        const level = meter.value !== null && step.action.kind === 'VOLUME';
        if (step.action.kind === 'VOLUME') meter.value = step.action.value;
        cursor.value = {
          ...cursor.value,
          label: level
            ? `음악 ${step.before} → ${step.after}`
            : step.title + ' · ' + step.after
        };
      }
      await pause(plan.steps.length > 4 ? 500 : 790);
    }
    if (alive()) stop();
  }
);
defineExpose({ stop });
</script>
<template>
  <span
    v-if="running && plan"
    role="status"
    class="truncate font-medium text-[#a3d5ff]"
    :class="{ 'rounded-md bg-[#0c5bb2] px-2 py-1 !text-white': !desktop }"
  >
    {{ index + 1 }}/{{ plan.steps.length }} ·
    {{ !desktop && cursor?.label ? cursor.label : plan.steps[index]?.title }}
  </span>
  <button
    v-if="plan && replayable && !running && !reduced && enabled"
    type="button"
    aria-label="편집 과정 다시 보기"
    title="편집 과정 다시 보기"
    class="ml-auto grid size-8 cursor-pointer place-items-center rounded-lg text-sky-200 hover:bg-white/10"
    @click="replay"
  >
    <RotateCcw :size="14" aria-hidden="true" />
  </button>
  <button
    ref="host"
    type="button"
    class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-xs text-zinc-300 hover:bg-white/10 disabled:cursor-default disabled:opacity-60"
    :class="{ '!text-[#a0d1ff]': enabled && !reduced }"
    :disabled="reduced"
    :aria-pressed="running ? undefined : enabled && !reduced"
    :title="
      reduced
        ? '기기의 동작 줄이기 설정이 켜져 있어요'
        : running
          ? '편집 과정 건너뛰기 (Esc)'
          : '편집 과정 보여주기'
    "
    @click="toggle"
  >
    <SkipForward v-if="running" :size="14" aria-hidden="true" /><MousePointer2
      v-else
      :size="14"
      aria-hidden="true"
    />
    {{
      running
        ? '건너뛰기'
        : enabled && !reduced
          ? '과정 보기 켬'
          : '과정 보기 끔'
    }}
  </button>
  <Teleport v-if="cursor && host" :to="host.closest('[data-edit-workspace]')!">
    <div
      aria-hidden="true"
      data-edit-guide
      class="pointer-events-none absolute inset-0 z-50 overflow-hidden select-none"
    >
      <div
        v-if="highlight"
        :style="highlight"
        class="absolute rounded-md border-2 border-[#71c8ff] bg-sky-400/20 shadow-[0_0_18px_#379bff60] transition-all duration-300 ease-in-out"
      >
        <div
          v-if="meter !== null"
          data-edit-level
          class="absolute inset-x-1 bottom-0.5 h-1 rounded-full bg-slate-950/60"
        >
          <div
            :style="{ transform: 'scaleX(' + meter / 100 + ')' }"
            class="h-full origin-left rounded-full bg-cyan-200 transition-transform duration-500 ease-out"
          />
        </div>
      </div>
      <div
        class="absolute left-0 top-0 transition-transform duration-[410ms] ease-[cubic-bezier(.25,.7,.23,1)]"
        :style="{
          transform: 'translate3d(' + cursor.x + 'px,' + cursor.y + 'px,0)'
        }"
      >
        <span
          class="absolute -left-2 -top-2 size-4 rounded-full bg-sky-200/55 motion-safe:animate-ping"
        />
        <MousePointer2
          :size="27"
          :stroke-width="1.7"
          fill="#1476e0"
          class="-translate-x-[4px] -translate-y-[4px] text-white drop-shadow-md"
        />
        <span
          v-if="desktop && cursor.label"
          :class="cursor.flip ? 'right-7' : 'left-4'"
          class="absolute bottom-8 flex max-w-[204px] items-center gap-1.5 rounded-lg border border-sky-200/40 bg-[#0c5bb2] px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-md"
        >
          <span class="shrink-0 text-blue-100"
            >{{ index + 1 }}/{{ plan?.steps.length }}</span
          >
          <span class="truncate">{{ cursor.label }}</span>
        </span>
      </div>
    </div>
  </Teleport>
</template>
