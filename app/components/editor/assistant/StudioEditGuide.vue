<script setup lang="ts">
import StudioEditEffects from './StudioEditEffects.vue';
import { useEditorClock } from '~/composables/editor/useEditorClock';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  watch
} from 'vue';
import { MousePointer2, RotateCcw, SkipForward } from '@lucide/vue';

import {
  buildPlan,
  type EditPlan,
  type EditStep
} from '~/utils/editor/assistant/plan';
import { scenes, type EditContext } from '~/utils/editor/assistant/context';

const { frames: trackFrames } = useEditorClock();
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
const locating = shallowRef(false);
const changed = shallowRef(false);
const sceneNumber = shallowRef(1);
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
  changed.value = false;
  locating.value = false;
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
  if (step.action.kind === 'CANVAS') return '[data-preview-screen]';
  if (step.action.kind === 'VISUAL') return '[data-time-scale]';
  if (step.action.kind === 'SONG')
    return `[data-audio-drop-track="${step.action.clip.track}"],[data-audio-track="${step.action.clip.track}"]`;
  if (step.action.kind.includes('CAPTION')) return '[data-caption-lane]';
  if (['VOLUME', 'MUTE', 'MUSIC_IN', 'MUSIC_OUT'].includes(step.action.kind))
    return step.track === undefined
      ? '[data-audio-track]'
      : `[data-audio-track="${step.track}"]`;
  if (step.action.kind === 'ORIGINAL' || step.action.kind === 'MIX')
    return '[data-sound-tools]';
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
    ? scenes(props.base).findIndex(
        (s) =>
          (step.action.kind === 'REMOVE_RANGE'
            ? step.action.start
            : step.frame) < s.end
      )
    : 0;
  sceneNumber.value = Math.max(1, sceneIndex + 1);
  locating.value = scene;
  changed.value = false;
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
      : box.left + (step.frame / trackFrames.value) * box.width;
    if (x < visible.left || x > visible.right - 8)
      viewport.scrollLeft += x - visible.left - visible.width / 5;
  }
  const rect = row.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const clip = viewport?.getBoundingClientRect() ?? bounds;
  const range = props.desktop && !isPicture && target !== '[data-sound-tools]';
  const start = range ? step.action.start / trackFrames.value : 0;
  const end = range ? step.action.end / trackFrames.value : 1;
  const left = Math.max(clip.left, rect.left + start * rect.width);
  const right = Math.min(clip.right, rect.left + end * rect.width);
  if (right <= left) return;
  // On phones, point to the row's inspect button without obscuring the user's text.
  const x =
    (props.desktop
      ? left + Math.min((right - left) * 0.65, 128)
      : Math.max(left, right - 24)) - bounds.left;
  const y = rect.top - bounds.top + rect.height * (props.desktop ? 0.56 : 0.42);
  cursor.value = { x, y, label, flip: x > bounds.width - 234 };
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
    emit('inspect', first.frame);
    await nextTick();
    if (!alive()) return;
    point(workspace, first, 0, `${(scene?.index ?? 0) + 1}번 장면 확인`, true);
    await pause(860);
    // Keep long title/transition batches replayable without making the user
    // watch 80 individual cues. Each stop shows the actual cumulative edit.
    const count = Math.min(8, plan.steps.length);
    for (let stopIndex = 0; stopIndex < count; stopIndex++) {
      const i =
        count === 1
          ? 0
          : Math.round((stopIndex * (plan.steps.length - 1)) / (count - 1));
      const step = plan.steps[i]!;
      if (!alive()) return;
      index.value = i;
      initial = null;
      if (
        i === 0 ||
        step.action.start > 0 ||
        step.action.end < trackFrames.value
      )
        emit('inspect', step.frame);
      await nextTick();
      if (!alive()) return;
      meter.value =
        step.action.kind === 'VOLUME' && /^\d+%$/.test(step.before)
          ? parseInt(step.before, 10)
          : null;
      point(workspace, step, i, step.title);
      await pause(555);
      if (!alive()) return;
      showing.value =
        i === plan.steps.length - 1
          ? plan
          : buildPlan(
              base,
              plan.steps.slice(0, i + 1).map((s) => s.action)
            );
      changed.value = true;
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
      await pause(plan.steps.length > 4 ? 700 : 1190);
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
    class="truncate font-medium text-system-blue-contrast tabular-nums"
    :class="{ 'pl-1 !text-zinc-200': !desktop }"
  >
    {{ index + 1 }}/{{ plan.steps.length }} ·
    {{ !desktop && cursor?.label ? cursor.label : plan.steps[index]?.title }}
  </span>
  <button
    v-if="plan && replayable && !running && !reduced && enabled"
    type="button"
    aria-label="편집 과정 다시 보기"
    title="편집 과정 다시 보기"
    class="ml-auto grid size-8 cursor-pointer place-items-center rounded-lg text-system-blue-contrast hover:bg-white/10"
    @click="replay"
  >
    <RotateCcw :size="14" aria-hidden="true" />
  </button>
  <button
    ref="host"
    type="button"
    class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-xs text-zinc-300 hover:bg-white/10 disabled:cursor-default disabled:opacity-60"
    :class="{ '!text-system-blue-contrast': enabled && !reduced }"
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
    <StudioEditEffects
      v-if="plan?.steps[index]"
      :cursor="cursor"
      :highlight="highlight"
      :desktop="desktop"
      :scene="sceneNumber"
      :locating="locating"
      :step="plan.steps[index]!"
      :index="index"
      :count="plan.steps.length"
      :changed="changed"
      :meter="meter"
    />
  </Teleport>
</template>
