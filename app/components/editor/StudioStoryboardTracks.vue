<script setup lang="ts">
import { shallowRef, computed, toRefs } from 'vue';
import StudioClipProgress from '~/components/editor/StudioClipProgress.vue';
import StudioStoryboardLane from '~/components/editor/StudioStoryboardLane.vue';
import type { useStoryboardDraft } from '~/composables/editor/useStoryboardDraft';
import type { StudioEditorProps } from '~/types/studioEditor';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
import type { StudioTimeline } from '~/composables/editor/useStudioTimeline';
import type { StudioPhotos } from '~/composables/editor/useStudioPhotos';
import type { StudioGeneration } from '~/composables/editor/useStudioGeneration';
const props = defineProps<{
  project: Pick<
    StudioEditorProps,
    'url' | 'view' | 'saving' | 'uploading' | 'onSaveOrder'
  >;
  photos: StudioPhotos;
  generation: StudioGeneration;
  playback: StudioPlayback;
  timeline: StudioTimeline;
  storyboard: ReturnType<typeof useStoryboardDraft>;
  storyboardAvailable: boolean;
  storyboardScope: string;
  active: number;
  timelineThumbnail: (index: number) => string | undefined;
}>();
const emit = defineEmits<{ selectCut: [seconds: number] }>();
const { view, url, saving, uploading, onSaveOrder } = toRefs(props.project);
const { pictureTimeline } = props.timeline;
const { cuts, hasPhoto, photoSrc } = props.photos;
const { progress, videoPlan, busy } = props.generation;
const { draft, storyboardDirty, storyboardOrder } = props.storyboard;
const { seek, seekSource } = props.playback;
const storyboardLane = shallowRef<InstanceType<
  typeof StudioStoryboardLane
> | null>(null);
const timelineSegments = computed(() =>
  (videoPlan.value?.segments ?? []).map((segment, index) => {
    const fromCut = segment.shots[0].cutIndex + 1;
    const toCut = segment.shots[segment.shots.length - 1].cutIndex + 1;
    const cutRange =
      fromCut === toCut ? `컷 ${fromCut}` : `컷 ${fromCut}–${toCut}`;
    const label = `요청 ${index + 1} · ${segment.renderSeconds}초 · ${cutRange}`;
    return { segment, cutRange, label };
  })
);

defineExpose({ saveOrder: () => storyboardLane.value?.saveOrder() });
</script>
<template>
  <StudioStoryboardLane
    ref="storyboardLane"
    v-if="!busy && storyboardAvailable && view.scriptRevision"
    :key="url"
    :cuts="cuts"
    :revision="view.scriptRevision"
    :scope="storyboardScope"
    :active="active"
    :thumbnail="timelineThumbnail"
    :busy="saving || uploading || Boolean(draft)"
    :save="onSaveOrder"
    @seek="emit('selectCut', $event)"
    v-model:order="storyboardOrder"
  />
  <ol
    v-else-if="!pictureTimeline.view"
    class="mt-2 flex gap-0.5"
    aria-label="대본 장면 타임라인"
  >
    <li
      v-for="(cut, index) in cuts"
      :key="cut.startSecond"
      class="min-w-0 basis-0"
      :style="{ flexGrow: cut.endSecond - cut.startSecond }"
    >
      <button
        type="button"
        :aria-pressed="active === index"
        :title="cut.title"
        @click="seek(cut.startSecond)"
        class="relative flex h-12 w-full cursor-pointer items-end overflow-hidden rounded-sm border border-(--edit-separator) bg-[#34343a] bg-cover bg-center text-left aria-pressed:border-(--edit-accent) focus-visible:outline-2 focus-visible:outline-(--edit-accent)"
        :style="
          hasPhoto(index)
            ? { backgroundImage: `url(${photoSrc(index)})` }
            : undefined
        "
      >
        <StudioClipProgress
          v-if="busy"
          :progress="progress.cutProgress.get(index)"
        />
        <span
          class="w-full truncate bg-black/65 px-1.5 py-0.5 text-[10px] text-white"
          >{{ cut.title }}</span
        >
      </button>
    </li>
  </ol>
  <ol
    v-if="storyboardDirty"
    aria-label="변경한 시간표"
    class="mt-1 flex gap-0.5"
  >
    <li
      v-for="(index, slot) in storyboardOrder"
      :key="index"
      class="min-w-0 basis-0"
      :style="{
        flexGrow: cuts[index].endSecond - cuts[index].startSecond
      }"
    >
      <button
        type="button"
        @click="emit('selectCut', cuts[index].startSecond)"
        :aria-current="active === index"
        class="block h-7 w-full truncate rounded-sm bg-(--edit-accent)/15 px-1.5 text-left text-xs hover:bg-(--edit-accent)/25"
      >
        {{ cuts[index].endSecond - cuts[index].startSecond }}초 · 컷
        {{ slot + 1 }}
      </button>
    </li>
  </ol>
  <ol
    v-else-if="videoPlan && !view.localMode && !pictureTimeline.reordered"
    class="mt-1 flex gap-0.5"
    aria-label="영상 생성 요청 묶음"
  >
    <li
      v-for="{ segment, cutRange, label } in timelineSegments"
      :key="segment.startSecond"
      class="min-w-0 basis-0"
      :style="{
        flexGrow: segment.endSecond - segment.startSecond
      }"
    >
      <button
        type="button"
        :title="label"
        :aria-label="label"
        @click="seekSource(segment.startSecond)"
        class="block h-7 w-full cursor-pointer truncate rounded-sm bg-(--edit-accent)/15 px-1.5 text-left text-[11px] text-[CanvasText] hover:bg-(--edit-accent)/25 focus-visible:outline-(--edit-accent)"
      >
        {{ segment.renderSeconds }}초{{ ' '
        }}<span class="text-(--edit-secondary)">· {{ cutRange }}</span>
      </button>
    </li>
  </ol>
</template>
