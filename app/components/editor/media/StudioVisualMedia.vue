<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue';
import { Upload } from '@lucide/vue';
import { EDITOR_FPS } from '#shared/studio-audio';
import { useEditorClock } from '~/composables/editor/useEditorClock';
import {
  visualThumbnail,
  VISUAL_ASSET_DRAG,
  type VisualAsset,
  type VisualClip,
  type VisualDrag,
  type OverlayCorner,
  type OverlaySize,
  type VisualLayer
} from '#shared/studio-visual';

const { seconds: trackSeconds } = useEditorClock();
const props = defineProps<{
  assets: VisualAsset[];
  selected: VisualClip | null;
  url: string;
  scope: string;
  uploading: boolean;
  busy: boolean;
  error: string;
}>();
const emit = defineEmits<{
  upload: [files: File[]];
  place: [id: string, layer: VisualLayer];
  patch: [clip: VisualClip];
  remove: [id: string];
  dragging: [active: boolean];
}>();
const corners: { value: OverlayCorner; label: string }[] = [
  { value: 'TOP_LEFT', label: '왼쪽 위' },
  { value: 'TOP_RIGHT', label: '오른쪽 위' },
  { value: 'BOTTOM_LEFT', label: '왼쪽 아래' },
  { value: 'BOTTOM_RIGHT', label: '오른쪽 아래' }
];
const sizes: { value: OverlaySize; label: string }[] = [
  { value: 'SMALL', label: '작게' },
  { value: 'MEDIUM', label: '보통' },
  { value: 'LARGE', label: '크게' }
];
const form = ref<HTMLFormElement>();
const input = ref<HTMLInputElement | null>(null);
const active = ref<string | null>(null);
const details = ref<{ start: number; source: number; length: number } | null>(
  null
);
const button =
  'min-h-8 cursor-pointer rounded border border-(--edit-separator) px-2 text-xs hover:bg-white/10 focus-visible:outline-(--edit-accent) disabled:opacity-40';
const asset = computed(() =>
  props.assets.find((item) => item.id === props.selected?.assetId)
);
const seconds = (frame: number) => Number((frame / EDITOR_FPS).toFixed(3));

watch(
  () => props.selected,
  (clip) => {
    if (clip) active.value = clip.assetId;
    details.value = clip
      ? {
          start: seconds(clip.startFrame),
          source: seconds(clip.sourceInFrame),
          length: seconds(clip.durationFrames)
        }
      : null;
  },
  { immediate: true }
);

watch(
  () => props.selected?.id,
  async (id) => {
    if (!id) return;
    await nextTick();
    form.value?.scrollIntoView({ block: 'nearest' });
  }
);
function selectFile(event: Event) {
  const field = event.currentTarget as HTMLInputElement;
  if (field.files?.length) emit('upload', Array.from(field.files));
  field.value = '';
}
function start(event: DragEvent, id: string) {
  if (!event.dataTransfer || props.busy) return;
  const payload: VisualDrag = { id, scope: props.scope };
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(VISUAL_ASSET_DRAG, JSON.stringify(payload));
  emit('dragging', true);
}
function position(change: Partial<Pick<VisualClip, 'corner' | 'size'>>) {
  const item = props.selected;
  if (!item || props.busy || !form.value?.reportValidity()) return;
  patch({ ...item, ...change });
}
function patch(item = props.selected) {
  if (!details.value || !item) return;
  const { start, source, length } = details.value;
  emit('patch', {
    ...item,
    startFrame: Math.round(start * EDITOR_FPS),
    sourceInFrame: Math.round(source * EDITOR_FPS),
    durationFrames: Math.round(length * EDITOR_FPS)
  });
}
</script>

<template>
  <section
    class="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3 text-xs"
    aria-label="내 미디어 보관함"
  >
    <input
      ref="input"
      aria-label="사진 또는 영상 파일"
      type="file"
      multiple
      accept=".jpg,.jpeg,.png,.mp4"
      tabindex="-1"
      class="sr-only"
      @change="selectFile"
    />
    <button
      type="button"
      :class="button + ' inline-flex items-center gap-1.5'"
      :disabled="busy || uploading"
      @click="input?.click()"
    >
      <Upload :size="13" aria-hidden="true" />
      {{ uploading ? '올리는 중…' : '사진·영상 올리기' }}
    </button>
    <p v-if="error" role="alert" class="text-red-300">{{ error }}</p>
    <p v-if="!assets.length && !uploading" class="text-(--edit-secondary)">
      JPG·PNG·MP4를 미디어에 올리세요.
    </p>
    <ul v-else class="space-y-2" aria-label="업로드한 사진과 영상">
      <li v-for="item in assets" :key="item.id">
        <button
          type="button"
          :aria-pressed="active === item.id"
          :draggable="!busy"
          class="flex w-full cursor-grab items-center gap-2 rounded border border-transparent p-1 text-left aria-pressed:border-(--edit-accent) focus-visible:outline-(--edit-accent)"
          @click="active = item.id"
          @dragstart="start($event, item.id)"
          @dragend="emit('dragging', false)"
        >
          <img
            :src="visualThumbnail(url, item.id)"
            alt=""
            draggable="false"
            class="size-12 shrink-0 rounded bg-black/25 object-cover"
          />
          <span class="min-w-0"
            ><span class="block truncate">{{ item.name }}</span
            ><span class="text-(--edit-secondary)">{{
              item.kind === 'PHOTO'
                ? '사진'
                : `영상 · ${seconds(item.durationFrames)}초`
            }}</span></span
          >
        </button>
        <div v-if="active === item.id" class="mt-1 flex flex-wrap gap-1">
          <button
            type="button"
            :class="button"
            :disabled="busy"
            @click="emit('place', item.id, 'REPLACEMENT')"
          >
            컷 위에 배치
          </button>
          <button
            type="button"
            :class="button"
            :disabled="busy"
            @click="emit('place', item.id, 'OVERLAY')"
          >
            겹쳐 놓기
          </button>
        </div>
      </li>
    </ul>
    <form
      data-timeline-edit
      v-if="selected && asset && details"
      class="space-y-2 rounded border border-(--edit-separator) p-2"
      aria-label="배치 편집"
      ref="form"
      @submit.prevent="patch()"
    >
      <p class="font-medium">
        {{ asset.name }} ·
        {{ selected.layer === 'OVERLAY' ? '겹친 미디어' : '컷 위 배치' }}
      </p>
      <template v-if="selected.layer === 'OVERLAY'">
        <fieldset class="grid grid-cols-2 gap-1" :disabled="busy">
          <legend class="mb-1.5 text-[13px] text-(--edit-secondary)">
            화면 위치
          </legend>
          <button
            type="button"
            v-for="opt in corners"
            :key="opt.value"
            :class="[
              button,
              'aria-pressed:border-system-blue aria-pressed:bg-system-blue/15 aria-pressed:text-system-blue-contrast'
            ]"
            :aria-pressed="selected.corner === opt.value"
            @click="position({ corner: opt.value })"
          >
            {{ opt.label }}
          </button>
        </fieldset>
        <p class="leading-relaxed text-(--edit-secondary)">
          {{
            selected.corner
              ? '뷰어에서 글자 영역을 켜고 겹치는 곳을 확인해 보세요.'
              : '기존 배치 · 오른쪽 위 모서리'
          }}
        </p>
        <fieldset class="grid grid-cols-3 gap-1" :disabled="busy">
          <legend class="mb-1.5 text-[13px] text-(--edit-secondary)">
            화면 크기
          </legend>
          <button
            v-for="opt in sizes"
            :key="opt.value"
            :class="[
              button,
              'aria-pressed:border-system-blue aria-pressed:bg-system-blue/15 aria-pressed:text-system-blue-contrast'
            ]"
            type="button"
            :aria-pressed="(selected.size ?? 'MEDIUM') === opt.value"
            @click="position({ size: opt.value })"
          >
            {{ opt.label }}
          </button>
        </fieldset>
      </template>
      <div class="flex flex-wrap gap-2">
        <label class="grid gap-0.5"
          >시작(초)<input
            v-model.number="details.start"
            type="number"
            min="0"
            :max="trackSeconds"
            step="any"
            required
            class="w-17 rounded border border-(--edit-separator) bg-black/20 p-1"
        /></label>
        <label v-if="asset.kind === 'VIDEO'" class="grid gap-0.5"
          >원본 시작(초)<input
            v-model.number="details.source"
            type="number"
            min="0"
            max="30"
            step="any"
            required
            class="w-17 rounded border border-(--edit-separator) bg-black/20 p-1"
        /></label>
        <label class="grid gap-0.5"
          >길이(초)<input
            v-model.number="details.length"
            type="number"
            min="0"
            max="30"
            step="any"
            required
            class="w-17 rounded border border-(--edit-separator) bg-black/20 p-1"
        /></label>
      </div>
      <div class="flex flex-wrap gap-1">
        <button type="submit" :class="button" :disabled="busy">적용</button>
        <button
          type="button"
          :class="button"
          :disabled="busy"
          @click="emit('remove', selected.id)"
        >
          타임라인에서 제거
        </button>
      </div>
    </form>
  </section>
</template>
