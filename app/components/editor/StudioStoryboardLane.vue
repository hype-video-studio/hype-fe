<script setup lang="ts">
import { ArrowLeft, ArrowRight } from '@lucide/vue';
import { computed, onMounted, shallowRef, watch } from 'vue';
import type { Script } from '#shared/studio';
import {
  moveSelection,
  STORYBOARD_MEDIA_DRAG,
  type StoryboardMediaDrag
} from '#shared/studio-timeline';

const props = defineProps<{
  cuts: Script['cuts'];
  revision: string;
  scope: string;
  active: number;
  thumbnail: (index: number) => string | undefined;
  busy: boolean;
  save: (order: number[], revision: string) => Promise<string | null>;
}>();
const emit = defineEmits<{
  seek: [seconds: number];
}>();
const selected = shallowRef<number | null>(null);
const order = defineModel<number[]>('order', { required: true });
const dropSlot = shallowRef<number | null>(null);
const error = shallowRef('');
const ready = shallowRef(false);
onMounted(() => {
  ready.value = true;
});
const dirty = computed(() => order.value.some((cut, index) => cut !== index));
const current = computed(() =>
  selected.value === null ? -1 : order.value.indexOf(selected.value)
);
const button =
  'inline-flex min-h-7 items-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-(--edit-accent) disabled:opacity-40';

function clearSelection() {
  selected.value = null;
  error.value = '';
}
function reset() {
  const index = selected.value;
  clearSelection();
  order.value = props.cuts.map((_, index) => index);
  emit('seek', props.cuts[index ?? props.active].startSecond);
}
watch(() => props.revision, clearSelection);

function move(index: number, slot: number) {
  moveCuts([index], slot);
}
function moveCuts(indices: number[], slot: number) {
  if (props.busy || !indices.every((index) => order.value.includes(index)))
    return;
  const next = moveSelection(order.value, indices, slot);
  if (next === order.value) return;
  order.value = next;
  selected.value = indices[0];
  emit('seek', props.cuts[indices[0]].startSecond);
  error.value = '';
}
async function saveOrder() {
  if (!dirty.value || props.busy) return;
  error.value = (await props.save(order.value, props.revision)) ?? '';
}
defineExpose({ saveOrder });
function startDrag(event: DragEvent, index: number) {
  if (props.busy || !event.dataTransfer) return;
  const payload: StoryboardMediaDrag = { scope: props.scope, indices: [index] };
  event.dataTransfer.setData(STORYBOARD_MEDIA_DRAG, JSON.stringify(payload));
  event.dataTransfer.effectAllowed = 'move';
}
function targetSlot(event: DragEvent, index: number) {
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return index + Number(event.clientX >= bounds.left + bounds.width / 2);
}
function allowDrop(event: DragEvent, index: number) {
  if (props.busy || !event.dataTransfer?.types.includes(STORYBOARD_MEDIA_DRAG))
    return;
  event.preventDefault();
  dropSlot.value = targetSlot(event, index);
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
}
function endDrag() {
  dropSlot.value = null;
}
function drop(event: DragEvent, index: number) {
  if (props.busy || !event.dataTransfer?.types.includes(STORYBOARD_MEDIA_DRAG))
    return;
  event.preventDefault();
  try {
    const payload: StoryboardMediaDrag = JSON.parse(
      event.dataTransfer.getData(STORYBOARD_MEDIA_DRAG)
    );
    if (payload?.scope === props.scope && Array.isArray(payload.indices))
      moveCuts(payload.indices, targetSlot(event, index));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  } finally {
    endDrag();
  }
}
</script>

<template>
  <section aria-label="대본 순서 편집">
    <ol class="mt-2 flex gap-0.5" aria-label="대본 장면 타임라인">
      <li
        v-for="(index, slot) in order"
        :key="index"
        class="relative min-w-0 basis-0"
        :style="{ flexGrow: cuts[index].endSecond - cuts[index].startSecond }"
        @dragover="allowDrop($event, slot)"
        @dragleave="endDrag"
        @drop="drop($event, slot)"
      >
        <button
          type="button"
          :aria-pressed="selected === index"
          :aria-current="active === index ? 'true' : undefined"
          :aria-label="`${slot + 1}번째 대본 컷 · ${cuts[index].title}`"
          :title="cuts[index].title"
          :draggable="ready && !busy"
          :disabled="!ready"
          class="relative flex h-12 w-full cursor-grab items-end overflow-hidden rounded-sm border border-(--edit-separator) bg-[#34343a] bg-cover bg-center text-left aria-current:border-(--edit-accent)/70 aria-pressed:border-(--edit-accent) focus-visible:outline-2 focus-visible:outline-(--edit-accent)"
          :style="
            thumbnail(index)
              ? { backgroundImage: `url(${thumbnail(index)})` }
              : undefined
          "
          @click="
            selected = index;
            emit('seek', cuts[index].startSecond);
          "
          @dragstart="startDrag($event, index)"
          @dragend="endDrag"
          @keydown.alt.left.prevent="move(index, slot - 1)"
          @keydown.alt.right.prevent="move(index, slot + 2)"
        >
          <span
            class="w-full truncate bg-black/65 px-1.5 py-0.5 text-[10px] text-white"
            >{{ cuts[index].title }}</span
          >
        </button>
        <span
          v-if="
            dropSlot === slot ||
            (slot === order.length - 1 && dropSlot === order.length)
          "
          aria-hidden="true"
          class="pointer-events-none absolute -inset-y-0.5 z-10 w-0.5 bg-(--edit-accent)"
          :class="dropSlot === order.length ? 'right-0' : 'left-0'"
        />
      </li>
    </ol>
    <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        :class="button"
        :disabled="busy || current <= 0"
        aria-label="대본 컷 앞으로 이동"
        @click="selected !== null && move(selected, current - 1)"
      >
        <ArrowLeft :size="13" aria-hidden="true" />
      </button>
      <button
        type="button"
        :class="button"
        :disabled="busy || current < 0 || current >= order.length - 1"
        aria-label="대본 컷 뒤로 이동"
        @click="selected !== null && move(selected, current + 2)"
      >
        <ArrowRight :size="13" aria-hidden="true" />
      </button>
      <button
        type="button"
        :class="button + ' ml-auto'"
        :disabled="busy || !dirty"
        @click="reset"
      >
        취소
      </button>
      <button
        type="button"
        :class="button"
        :disabled="busy || !dirty"
        @click="saveOrder"
      >
        대본 순서 저장
      </button>
    </div>
    <p v-if="error" role="alert" class="mt-1 text-xs text-red-300">
      {{ error }}
    </p>
  </section>
</template>
