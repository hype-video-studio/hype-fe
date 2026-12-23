<script setup lang="ts">
import { useVideoQuota } from '~/composables/useVideoQuota';

import StudioMediaList from './StudioMediaList.vue';
import { createMediaCards } from '~/utils/editor/mediaCards';
import { shallowRef, computed, toRefs } from 'vue';
import { FolderOpen } from '@lucide/vue';
import { type MobileTool } from '~/components/editor/MobileStudioNav.vue';
import StudioAudioMedia from './StudioAudioMedia.vue';
import StudioCaptionMedia from './StudioCaptionMedia.vue';
import StudioScriptCaptions from './StudioScriptCaptions.vue';
import StudioPictureMedia from './StudioPictureMedia.vue';
import StudioVisualMedia from './StudioVisualMedia.vue';
import type { useStoryboardDraft } from '~/composables/editor/useStoryboardDraft';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import {
  PICTURE_MEDIA_DRAG,
  STORYBOARD_MEDIA_DRAG,
  type PictureMediaDrag,
  type StoryboardMediaDrag
} from '#shared/studio-timeline';
import StudioVersionActions from './StudioVersionActions.vue';
import type { StudioEditorProps, MediaTab } from '~/types/studioEditor';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
import type { StudioTimeline } from '~/composables/editor/useStudioTimeline';
import type { StudioVisuals } from '~/composables/editor/useStudioVisuals';
import type { StudioPhotos } from '~/composables/editor/useStudioPhotos';
import type { StudioGeneration } from '~/composables/editor/useStudioGeneration';
const props = defineProps<{
  toolsHost: HTMLElement | null;
  toolsOpen: boolean;
  sceneScript: StudioEditorProps['script'];
  project: Pick<
    StudioEditorProps,
    | 'url'
    | 'view'
    | 'script'
    | 'generating'
    | 'saving'
    | 'uploading'
    | 'recovering'
    | 'onRedo'
    | 'onVersionPick'
    | 'onPublishVersion'
  >;
  generation: StudioGeneration;
  timeline: StudioTimeline;
  playback: StudioPlayback;
  versionState: StudioVersions;
  photos: StudioPhotos;
  visuals: StudioVisuals;
  storyboard: ReturnType<typeof useStoryboardDraft>;
  desktop: boolean;
  active: number;
  storyboardAvailable: boolean;
  storyboardScope: string;
  scriptCaptions: boolean;
  captionTools: boolean;
  originalLabel: string | null;
  timelineThumbnail: (index: number) => string | undefined;
  revealAudioTrack: (
    clipId?: string,
    preferDropTarget?: boolean
  ) => Promise<void>;
}>();
const emit = defineEmits<{
  openCaptions: [];
  editScriptCaption: [index: number];
}>();
const mediaTab = defineModel<MediaTab>('tab', { required: true });
const mobileTool = defineModel<MobileTool>('mobileTool', { required: true });
const chosenMedia = defineModel<number | null>('selection', { required: true });
const { url, view, script, generating, saving } = toRefs(props.project);
const {
  audioEditor,
  pictureTimeline,
  timelineBusy,
  savingTimeline,
  historyTrack,
  selectedAudio,
  draggingAudio,
  selectedPicture,
  visualMedia,
  visualEndpoint
} = props.timeline;
const {
  captionChanged,
  captionForm,
  applyCaption,
  captionCues,
  speechSources,
  projectPlaces,
  captionsEnabled,
  toggleCaptions,
  captionError,
  captionPlacementError,
  updateCaptions
} = props.timeline.captions;
const {
  selectedVisual,
  visualError,
  uploadVisuals,
  placeVisualAsset,
  updateVisual,
  removeVisual,
  draggingVisual
} = props.visuals;
const {
  renders,
  versions,
  attempt,
  published,
  currentPreview,
  displayedVersion,
  viewingAttempt,
  displayDefault,
  redo,
  redoPlan,
  requestCount,
  previewVersion,
  timelineEndpoint
} = props.versionState;
const { cuts, hasPhoto, photoSrc, photoStage, markPhotoFailed } = props.photos;
const {
  currentPicture,
  video,
  audioFrame,
  playing,
  time,
  seek,
  stopPlayback,
  seekSource
} = props.playback;
const { draft, storyboardOrder, storyboardDirty, conflicts, sourceTime } =
  props.storyboard;
const { mediaSegments, progress, videoPlan, busy, editable, preparing } =
  props.generation;
const detail = computed(
  () => view.value.production === true && view.value.status === 'COMPLETE'
);
const tabs = computed(() => {
  const result: { id: MediaTab; label: string }[] = [
    { id: 'video', label: '영상' }
  ];
  if (pictureTimeline.view || referenceMediaAvailable.value)
    result.push({
      id: 'cut',
      label: detail.value ? '장면' : props.storyboardAvailable ? '사진' : '컷'
    });
  if (!detail.value && audioEditor.available)
    result.push({ id: 'audio', label: '음악' });
  if (!detail.value && props.captionTools)
    result.push({ id: 'caption', label: '자막 편집' });
  if (pictureTimeline.view) result.push({ id: 'visual', label: '내 미디어' });
  if (detail.value && !mediaSegments.value?.length)
    return result.filter((tab) => tab.id !== 'video');
  return result;
});
function selectTab(tab: MediaTab) {
  if (tab === 'caption') {
    emit('openCaptions');
    return;
  }
  mediaTab.value = tab;
  historyTrack.value = tab === 'audio' ? 'audio' : 'picture';
  if (tab === 'audio') void props.revealAudioTrack();
}
const failedThumbnails = shallowRef<Set<string>>(new Set());
const showAudioMedia = computed(
  () => !detail.value && audioEditor.available && mediaTab.value === 'audio'
);
const showPictureMedia = computed(
  () =>
    Boolean(pictureTimeline.view) &&
    (!!props.toolsHost || mediaTab.value === 'cut')
);
const referenceMediaAvailable = computed(
  () => !pictureTimeline.view && cuts.value.length > 0
);
const showReferenceMedia = computed(
  () => referenceMediaAvailable.value && mediaTab.value === 'cut'
);
const mediaCards = computed(() =>
  createMediaCards({
    cuts: cuts.value,
    segments: mediaSegments.value,
    status: props.project.view.status,
    showReferenceMedia: showReferenceMedia.value,
    hasPhoto,
    progress: progress.value
  })
);
const activeMedia = computed(() => {
  const source = currentPicture.value;
  const seconds = source ? source.sourceFrame / fps : sourceTime(time.value);
  return Math.max(
    0,
    mediaCards.value.findLastIndex((card) => card.start <= seconds)
  );
});
const selectedMedia = computed(() =>
  chosenMedia.value !== null && chosenMedia.value < mediaCards.value.length
    ? chosenMedia.value
    : activeMedia.value
);

const { message: quotaMessage } = useVideoQuota(
  () => !busy.value && !!redoPlan.value?.available
);
const canRedo = computed(() =>
  Boolean(
    !quotaMessage.value &&
    redoPlan.value?.available &&
    displayDefault.value &&
    !busy.value &&
    !pictureTimeline.loading &&
    !pictureTimeline.saving &&
    !pictureTimeline.conflict &&
    !props.project.uploading &&
    !props.project.saving &&
    !props.project.recovering &&
    (props.project.view.status === 'COMPLETE' ||
      props.project.view.status === 'VIDEO_FAILED')
  )
);

async function confirmRedo() {
  const selection = redo.value;
  const count = requestCount.value;
  if (!selection || !count || !canRedo.value) return;
  if (pictureTimeline.dirty && !(await pictureTimeline.persist())) return;
  if (redo.value !== selection || !canRedo.value) return;
  const clipIndex =
    selection.choice === 'full' ? undefined : selection.choice.index;
  if (await props.project.onRedo(selection.requestId, clipIndex, count)) {
    previewVersion(selection.requestId);
    chosenMedia.value = null;
  }
}
function selectVersion(version: string) {
  if (savingTimeline.value) return;
  video.value?.pause();
  previewVersion(version);
  props.project.onVersionPick?.(version);
  chosenMedia.value = null;
}
function dragAudioFromMedia(active: boolean) {
  draggingAudio.value = active;
  if (active) void props.revealAudioTrack(undefined, true);
}
const mediaItems = computed(() =>
  mediaCards.value.map((card, index) => {
    const hasRenderedClip =
      Boolean(mediaSegments.value?.[index]) &&
      !showReferenceMedia.value &&
      (Boolean(displayedVersion.value) ||
        (viewingAttempt.value &&
          videoPlan.value?.segmentStatuses?.[index] === 'READY') ||
        (!attempt.value && props.project.view.status === 'COMPLETE'));
    const thumbnail = hasRenderedClip
      ? props.project.url +
        '/video/clips/' +
        index +
        '/thumbnail' +
        (currentPreview.value ? '?version=' + currentPreview.value : '')
      : null;
    const photoOrigin =
      card.cover === undefined ? null : cuts.value[card.cover]?.photo?.origin;
    const canDrag =
      Boolean(
        timelineEndpoint.value &&
        pictureTimeline.view &&
        hasRenderedClip &&
        !timelineBusy.value
      ) ||
      (props.storyboardAvailable &&
        !busy.value &&
        !props.project.saving &&
        !props.project.uploading &&
        !draft.value &&
        (card.cover !== undefined ||
          (!showReferenceMedia.value &&
            Boolean(mediaSegments.value?.[index]))));
    return { card, index, hasRenderedClip, thumbnail, photoOrigin, canDrag };
  })
);
function selectMedia(index: number, start: number) {
  chosenMedia.value = index;
  redo.value = null;
  seekSource(start);
}
function dragVisualMedia(event: DragEvent, index: number) {
  const item = mediaItems.value[index];
  const data = event.dataTransfer;
  if (!data || !item?.canDrag) return;
  const source = timelineEndpoint.value;
  if (source && item.hasRenderedClip) {
    const payload: PictureMediaDrag = {
      scope: source,
      sourceRange: [item.card.start * fps, item.card.end * fps]
    };
    data.setData(PICTURE_MEDIA_DRAG, JSON.stringify(payload));
  } else {
    const segment = showReferenceMedia.value
      ? undefined
      : mediaSegments.value?.[index];
    const indices = segment
      ? [...new Set(segment.shots.map((shot) => shot.cutIndex))]
      : [index];
    const payload: StoryboardMediaDrag = {
      scope: props.storyboardScope,
      indices
    };
    data.setData(STORYBOARD_MEDIA_DRAG, JSON.stringify(payload));
  }
  data.effectAllowed = 'move';
}
</script>
<template>
  <Teleport
    v-if="!detail || !desktop || toolsOpen"
    :to="toolsHost ?? 'body'"
    :disabled="!toolsHost"
  >
    <div
      v-if="!detail || toolsHost || versions.length"
      class="flex shrink-0 flex-wrap items-center justify-between gap-x-1 px-4"
    >
      <h2
        class="flex items-center gap-2 font-semibold"
        :class="toolsHost ? 'h-12 text-sm' : 'h-11 text-xs'"
      >
        <FolderOpen :size="15" /> {{ toolsHost ? '내 미디어' : '미디어' }}
      </h2>
      <select
        v-if="versions.length > 0"
        aria-label="영상 버전"
        :value="currentPreview ?? ''"
        :disabled="savingTimeline"
        @change="
          (event) =>
            selectVersion((event.currentTarget as HTMLInputElement).value)
        "
        class="max-w-full cursor-pointer rounded-sm border border-(--edit-separator) bg-(--edit-panel) px-1.5 py-1 text-xs"
      >
        <option
          v-for="(version, index) in versions"
          :key="version.id"
          :value="version.id"
        >
          버전 {{ index + 1 }}{{ version.id === published ? ' · 기본' : '' }}
        </option>
        <option
          v-if="attempt && !versions.some((version) => version.id === attempt)"
          :value="attempt"
        >
          새 버전{{
            view.status === 'VIDEO_PENDING' ? ' · 진행 중' : ' · 보류'
          }}
        </option>
      </select>
    </div>
    <div
      v-if="!toolsHost && tabs.length > 1"
      role="group"
      aria-label="미디어 종류"
      class="mb-2 flex shrink-0 flex-wrap gap-x-1 border-b border-(--edit-separator) px-2 text-xs whitespace-nowrap"
    >
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        :aria-pressed="mediaTab === tab.id"
        :class="
          detail
            ? 'flex-1 !min-h-12 text-[13px] font-semibold text-zinc-300 hover:text-white aria-pressed:text-system-blue-contrast'
            : ''
        "
        @click="selectTab(tab.id)"
        class="min-h-8 cursor-pointer border-b-2 border-transparent px-1 aria-pressed:border-system-blue focus-visible:outline-system-blue"
      >
        {{ tab.label
        }}<span
          v-if="tab.id === 'caption' && captionChanged"
          aria-hidden="true"
          class="ml-1 text-pink-300"
          >●</span
        >
      </button>
    </div>
    <div
      v-if="!detail && !desktop && mobileTool === 'audio'"
      data-mobile-music
      class="mx-3 mb-3 max-h-[54%] shrink-0 overflow-auto border-b border-white/10 pb-2"
    >
      <p class="text-sm text-zinc-300">
        {{ originalLabel ?? '원본 무음' }}
        · 추가 음악
        {{ audioEditor.audibleClipCount }}개
      </p>
      <div :ref="timeline.mobileMusic" />
    </div>
    <StudioAudioMedia
      v-if="showAudioMedia"
      :url="url"
      :key="url"
      :local="view.localMode"
      :topic="view.prompt || script?.title || ''"
      :original-label="originalLabel"
      :editor="audioEditor"
      :frame="audioFrame"
      :playing="playing"
      :busy="timelineBusy"
      @audition="stopPlayback"
      @dragging="dragAudioFromMedia"
      @placed="
        (id) => {
          selectedAudio = id;
          if (!desktop && !toolsHost) mobileTool = 'audio';
          historyTrack = 'audio';
          void revealAudioTrack(id);
        }
      "
    />
    <StudioScriptCaptions
      v-else-if="!detail && mediaTab === 'caption' && scriptCaptions"
      :cuts="cuts"
      :order="storyboardOrder"
      :active="active"
      :draft="draft"
      :reordered="storyboardDirty"
      :disabled="saving || !editable || !!conflicts.length"
      @edit="emit('editScriptCaption', $event)"
    />
    <StudioCaptionMedia
      v-else-if="!detail && mediaTab === 'caption' && pictureTimeline.view"
      :key="timelineEndpoint ?? ''"
      v-model:draft="captionForm"
      :apply="applyCaption"
      :cues="captionCues"
      :sources="speechSources"
      :places="projectPlaces"
      @pause="stopPlayback"
      :custom="pictureTimeline.draft?.captions != null"
      :enabled="captionsEnabled"
      @toggle="toggleCaptions"
      :frame="audioFrame"
      :busy="timelineBusy || pictureTimeline.conflict"
      :scope="timelineEndpoint ?? ''"
      :placement-error="captionError || captionPlacementError"
      @change="updateCaptions"
      @seek="(frame) => seek(frame / fps)"
    />
    <StudioVisualMedia
      v-else-if="mediaTab === 'visual' && visualEndpoint && timelineEndpoint"
      :key="timelineEndpoint"
      :assets="visualMedia.assets"
      :selected="selectedVisual"
      :url="visualEndpoint"
      :scope="timelineEndpoint"
      :uploading="visualMedia.uploading || visualMedia.loading"
      :busy="timelineBusy || pictureTimeline.conflict"
      :error="visualError || visualMedia.error"
      @upload="uploadVisuals"
      @place="placeVisualAsset"
      @patch="updateVisual"
      @remove="removeVisual"
      @dragging="draggingVisual = $event"
    />
    <p
      v-else-if="toolsHost && toolsOpen"
      class="px-4 py-3 text-sm text-(--edit-secondary)"
    >
      {{ pictureTimeline.error || '미디어를 불러오고 있어요.' }}
    </p>
    <StudioMediaList
      v-else-if="
        !toolsHost && !showPictureMedia && !(detail && mediaTab === 'cut')
      "
      :aria-label="
        !showReferenceMedia && mediaSegments?.length
          ? '영상 클립'
          : busy
            ? '컷별 미디어'
            : '참조 사진'
      "
      :media-items="mediaItems"
      :selected-media="selectedMedia"
      :preparing="preparing"
      :loading-script="preparing && !script"
      :photo-stage="photoStage"
      :photo-src="photoSrc"
      :failed-thumbnails="failedThumbnails"
      @select="selectMedia"
      @drag-media="dragVisualMedia"
      @photo-error="markPhotoFailed"
      @thumbnail-error="
        (src) => (failedThumbnails = new Set(failedThumbnails).add(src))
      "
    />
    <p
      v-if="quotaMessage && renders && mediaTab === 'video'"
      role="status"
      class="text-sm text-zinc-300"
    >
      {{ quotaMessage }}
    </p>
    <StudioVersionActions
      v-if="renders && mediaTab === 'video'"
      :versions="versionState"
      :status="view.status"
      :generating="generating"
      :can-redo="canRedo"
      :selected-media="selectedMedia"
      :media-cards="mediaCards"
      @publish="project.onPublishVersion"
      @confirm="confirmRedo"
    />
  </Teleport>
  <p
    v-if="detail && (toolsHost || mediaTab === 'cut') && !pictureTimeline.view"
    class="px-4 py-3 text-sm text-(--edit-secondary)"
  >
    {{ pictureTimeline.error || '장면을 불러오고 있어요.' }}
  </p>
  <StudioPictureMedia
    v-else-if="showPictureMedia"
    :script="detail ? sceneScript : undefined"
    :frame="audioFrame"
    :timeline="pictureTimeline"
    :thumbnail="timelineThumbnail"
    :selected="selectedPicture"
    :scope="timelineEndpoint ?? ''"
    :busy="timelineBusy || pictureTimeline.conflict"
    @select="
      (id, frame) => {
        if (detail) stopPlayback();
        selectedPicture = id;
        historyTrack = 'picture';
        seek(frame / fps);
      }
    "
  />
</template>
