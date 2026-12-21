<script setup lang="ts">
import { useEditorLayout } from '~/composables/editor/useEditorLayout';
import { useStudioPhotos } from '~/composables/editor/useStudioPhotos';
import { nextTick, shallowRef, computed, watch } from 'vue';
import { Pause, Play, Sparkle } from '@lucide/vue';
import Cell from '~/components/grid/Cell.vue';
import Grid from '~/components/grid/Grid.vue';
import Gridline from '~/components/grid/Gridline.vue';
import { TOTAL_SECONDS, timecode, type Script } from '#shared/studio';
import MobileStudioNav, { type MobileTool } from './MobileStudioNav.vue';
import StudioScript from '~/components/editor/StudioScript.vue';
import type { ScriptDraft } from '#shared/studio';
import StudioAudioLane from '~/components/editor/StudioAudioLane.vue';
import CopyStoryboard from '~/components/editor/CopyStoryboard.vue';
import { useAudioEditor } from '~/composables/editor/useAudioEditor';
import { useMobileFields } from '~/composables/editor/useMobileFields';
import StudioExportReview from './StudioExportReview.vue';
import { usePictureTimeline } from '~/composables/editor/usePictureTimeline';
import { usePictureStills } from '~/composables/editor/usePictureStills';
import { isAudioFile } from '~/utils/mediaUpload';
import { useStoryboardDraft } from '~/composables/editor/useStoryboardDraft';
import { useEditorShortcuts } from '~/composables/editor/useEditorShortcuts';
import { useTimelineDrag } from '~/composables/editor/useTimelineDrag';
import { EDITOR_FPS as fps, TOTAL_FRAMES } from '#shared/studio-audio';
import { timelineScriptSegments } from '#shared/studio-timeline';
import { frameTimecode } from '~/utils/editor/frameTimecode';
import { action } from '~/utils/editor/studioStyles';
import { useStudioVersions } from '~/composables/editor/useStudioVersions';
import { useStudioPlayback } from '~/composables/editor/useStudioPlayback';
import { useStudioVisuals } from '~/composables/editor/useStudioVisuals';
import { useStudioTimeline } from '~/composables/editor/useStudioTimeline';
import StudioViewer from './StudioViewer.vue';
import StudioTimelinePane from './StudioTimelinePane.vue';
import type { StudioEditorProps, MediaTab } from '~/types/studioEditor';
import { useStudioGeneration } from '~/composables/editor/useStudioGeneration';
import StudioGenerationPanel from './StudioGenerationPanel.vue';
import StudioSourceAudio from './StudioSourceAudio.vue';
import StudioStoryboardTracks from './StudioStoryboardTracks.vue';
import StudioMediaPane from './StudioMediaPane.vue';
import StudioExportActions from './StudioExportActions.vue';
const panel =
  'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-(--edit-panel)';

const {
  desktop,
  desktopColumns,
  mobileColumns,
  desktopRows,
  columnHandle,
  rowHandle
} = useEditorLayout('(min-width: 960px) and (min-height: 540px)');
const mobileRows = [
  { defaultSize: 248, minSize: 100 },
  { minSize: 260 },
  { defaultSize: '35%', minSize: 210 }
];

const props = defineProps<StudioEditorProps>();
useMobileFields();

const mobileJobs = shallowRef<HTMLDivElement | null>(null);
const mobileExports = shallowRef<HTMLDivElement | null>(null);

const storyboard = useStoryboardDraft(props);
const {
  draft,
  storyboardDirty,
  storyboardOrder,
  sourceTime,
  previewTime,
  conflicts,
  recovered
} = storyboard;

const saveError = shallowRef('');

const notice = shallowRef('');

const audioEditor = useAudioEditor(() => props.url);
const mediaTab = shallowRef<MediaTab>('video');

const showAudioMedia = computed(
  () => audioEditor.available && mediaTab.value === 'audio'
);

watch(
  () => props.url,
  () => {
    stopPlayback();
    mediaTab.value = 'video';
    selectedAudio.value = null;
    draggingAudio.value = false;
    selectedPicture.value = null;
  }
);

const mobileTool = shallowRef<MobileTool>(
  props.view.status === 'COMPLETE' ? 'viewer' : 'script'
);
const versionState = useStudioVersions(props);
const {
  versions,
  published,
  complete,
  timelineEndpoint,
  displayDefault,
  redo
} = versionState;
const chosenMedia = shallowRef<number | null>(null);

const preparing = computed(
  () =>
    props.view.status === 'SCRIPT_PENDING' ||
    (props.view.status === 'SCRIPT_FAILED' && props.generating)
);
const photos = useStudioPhotos(props, preparing);
const {
  cuts,
  photoSrc,
  hasPhoto,
  markPhotoFailed,
  resetPhotoFailures,
  photoStage
} = photos;
const generation = useStudioGeneration(
  props,
  versionState,
  photos,
  storyboard,
  preparing
);
const { audioRecoverable, busy, videoPlan, editable, generatedMusic, lyrics } =
  generation;

const storyboardTime = computed(() => sourceTime(time.value));
const active = computed(() => {
  return (
    sourceCutIndex.value ??
    Math.max(
      0,
      cuts.value.findLastIndex((cut) => cut.startSecond <= storyboardTime.value)
    )
  );
});

const pictureTimeline = usePictureTimeline(() => timelineEndpoint.value);
const scrub = useTimelineDrag();
const playback = useStudioPlayback(
  props,
  versionState,
  pictureTimeline,
  audioEditor,
  previewTime,
  scrub.dragging
);
const {
  time,
  playing,
  audioFrame,
  previewScript,
  canPreview,
  recordedSound,
  currentPicture,
  preparingPicture,
  pictureSignature,
  seek,
  seekSource,
  stepFrames,
  stopPlayback,
  togglePlayback
} = playback;

const sourceStill = usePictureStills(
  () => timelineEndpoint.value,
  () => pictureTimeline.view?.sourceCuts
);
const timeline = useStudioTimeline(
  props,
  versionState,
  playback,
  pictureTimeline,
  audioEditor,
  openCaptionEditor
);
const {
  captions,
  mobileMusic,
  visualEndpoint,
  visualMedia,
  selectedPicture,
  selectedAudio,
  draggingAudio,
  timelineViewport,
  historyTrack,
  timelineHistory,
  canSavePicture,
  canSaveAudio,
  timelineBusy,
  savingTimeline,
  saveTimeline,
  exporting,
  downloadEdit
} = timeline;
const {
  captionChanged,
  captionPreview,
  captionVisible,
  captionTrack,
  captionsEnabled,
  downloadCaptions
} = captions;

const visuals = useStudioVisuals(timeline, playback, timelineEndpoint, () => {
  mediaTab.value = 'visual';
  if (!desktop.value) mobileTool.value = 'media';
});
const { overlays, replacements, uploadVisuals } = visuals;
watch(timelineEndpoint, (endpoint) => {
  if (
    !endpoint &&
    (mediaTab.value === 'visual' || mediaTab.value === 'caption')
  ) {
    mediaTab.value = 'video';
  }
});

const storyboardAvailable = computed(
  () =>
    !complete.value &&
    props.view.scriptEditable &&
    Boolean(props.view.scriptRevision && cuts.value.length)
);
const scriptCaptions = computed(
  () => previewScript.value && storyboardAvailable.value
);
const captionTools = computed(
  () => scriptCaptions.value || Boolean(pictureTimeline.view)
);

const storyboardScope = computed(
  () => props.url + '#' + props.view.scriptRevision
);

const originalLabel = computed(() =>
  recordedSound.value
    ? '영상 현장음'
    : props.view.uploadedAudio
      ? '업로드한 MP3'
      : generatedMusic.value
        ? complete.value
          ? '원본 배경음악'
          : 'AI 배경음악 생성 예정'
        : null
);
const sourceAudioLabel = computed(() =>
  generatedMusic.value && !recordedSound.value && !props.view.localMode
    ? props.selection.audioMode === 'VOCAL'
      ? '가사 있는 노래'
      : '배경음악'
    : (originalLabel.value ?? '원본 무음')
);
const guides = shallowRef(false);
function inspectLayoutAt(frame: number) {
  stopPlayback();
  if (!desktop.value) mobileTool.value = 'viewer';
  guides.value = true;
  captionVisible.value = true;
  seek(frame / fps);
}

const sourceCutIndex = computed(() => {
  const source = currentPicture.value?.sourceFrame;
  if (source === undefined || !pictureTimeline.view) return undefined;
  const index = pictureTimeline.view.sourceCuts.findIndex(
    (cut) => cut.startFrame <= source && source < cut.endFrame
  );
  return index >= 0 ? index : undefined;
});
const scriptSegments = computed(() => {
  const clips = pictureTimeline.draft?.clips;
  const sources = pictureTimeline.view?.sourceCuts;
  if (
    !clips?.length ||
    !sources ||
    sources.length !== cuts.value.length ||
    props.view.scriptEditable ||
    (!pictureTimeline.reordered && clips.length === sources.length)
  )
    return undefined;
  return timelineScriptSegments(clips, sources);
});
const activeSegment = computed(() => {
  const frame = Math.min(audioFrame.value, TOTAL_FRAMES - 1);
  return scriptSegments.value?.findIndex(
    (segment) => segment.startFrame <= frame && frame < segment.endFrame
  );
});

function openCaptionEditor() {
  mediaTab.value = 'caption';
  historyTrack.value = 'picture';
  captionVisible.value = true;
  if (!desktop.value) mobileTool.value = 'caption';
}
function editScriptCaption(index: number) {
  const cut = cuts.value[index];
  if (
    !cut ||
    !scriptCaptions.value ||
    !editable.value ||
    draft.value ||
    storyboardDirty.value ||
    conflicts.value.length ||
    props.saving
  )
    return;
  if (!desktop.value) mobileTool.value = 'script';
  captionVisible.value = true;
  editDraft({ kind: 'cut', values: cut, revision: props.view.scriptRevision });
}

const caption = computed(() => {
  if (previewScript.value) {
    const cut = cuts.value[previewPhoto.value];
    const edit = draft.value;
    return edit?.kind === 'cut' && edit.values.startSecond === cut?.startSecond
      ? edit.values.title
      : cut?.title;
  }
  return (captionsEnabled.value ? captionPreview.value : []).find(
    (cue) =>
      cue.startFrame <= audioFrame.value && audioFrame.value < cue.endFrame
  )?.text;
});

const draggingTimelineMedia = shallowRef(false);

const snapTargets = computed(() => [
  ...(pictureTimeline.view
    ? pictureTimeline.positions.map(({ startFrame }) => startFrame)
    : cuts.value.map((cut) => Math.round(previewTime(cut.startSecond) * fps))),
  ...(pictureTimeline.draft?.markers.map((marker) => marker.frame) ?? []),
  TOTAL_FRAMES
]);

function switchMobileTool(tool: MobileTool) {
  mobileTool.value = tool;
  if (tool === 'audio') {
    mediaTab.value = 'audio';
    historyTrack.value = 'audio';
  } else if (tool === 'caption') {
    openCaptionEditor();
  } else if (tool === 'media') {
    if (mediaTab.value === 'audio' || mediaTab.value === 'caption')
      mediaTab.value = pictureTimeline.view ? 'visual' : 'video';
    historyTrack.value = 'picture';
  }
}
watch(mediaTab, (tab) => {
  if (desktop.value || mobileCell.value !== 'media') return;
  mobileTool.value = tab === 'caption' || tab === 'audio' ? tab : 'media';
});
watch(desktop, (wide) => {
  if (!wide) switchMobileTool(mobileTool.value);
});
watch(complete, (done) => {
  if (done && !desktop.value) mobileTool.value = 'viewer';
});
watch(captionTools, (available) => {
  if (available || mediaTab.value !== 'caption') return;
  mediaTab.value = 'video';
});
const mobileCell = computed(() =>
  ['audio', 'caption', 'media'].includes(mobileTool.value)
    ? 'media'
    : mobileTool.value
);

watch(pictureSignature, () => {
  stopPlayback();
  chosenMedia.value = null;
  seek(time.value);
});

const firstReadyPhoto = computed(() =>
  preparing.value && time.value === 0 && !hasPhoto(active.value)
    ? cuts.value.findIndex((_, index) => hasPhoto(index))
    : -1
);
const previewPhoto = computed(() =>
  firstReadyPhoto.value >= 0 ? firstReadyPhoto.value : active.value
);

async function saveCurrentScript(
  next: Script,
  revision = props.view.scriptRevision
) {
  notice.value = '';
  saveError.value = '';
  const failure = await props.onSave(next, revision);
  if (failure) {
    saveError.value = failure;
  } else {
    draft.value = null;
    resetPhotoFailures();
    notice.value = '대본을 저장했어요.';
  }
  return failure;
}
function editDraft(next: ScriptDraft | null) {
  notice.value = '';
  saveError.value = '';
  draft.value = next;
}
watch(
  () => (draft.value?.kind === 'cut' ? draft.value.values.startSecond : null),
  (start) => {
    if (start === null) return;
    stopPlayback();
    selectScriptCut(start);
  }
);

const scriptPanel = shallowRef<InstanceType<typeof StudioScript> | null>(null);
const storyboardLane = shallowRef<InstanceType<
  typeof StudioStoryboardTracks
> | null>(null);

function versionReady(version: string) {
  if (versions.value.some((entry) => entry.id === version)) return;
  if (
    draft.value ||
    storyboardDirty.value ||
    pictureTimeline.dirty ||
    savingTimeline.value
  ) {
    notice.value =
      '새 영상 버전이 준비됐어요. 편집 내용을 저장한 뒤 새로고침해 주세요.';
    return;
  }
  props.onVersionReady?.(version);
}
async function inspectGenerationCut(index: number) {
  const cut = cuts.value[index];
  if (!cut) return;
  seekSource(cut.startSecond);
  await nextTick();
  scriptPanel.value?.focusCut(index);
}

useEditorShortcuts(fps, {
  save(form) {
    if (props.saving || busy.value || timelineBusy.value) return;
    if (form) {
      if (
        form.querySelector('button[type="submit"]:disabled') ||
        !form.reportValidity()
      )
        return;
      form.requestSubmit();
    } else if (draft.value) {
      scriptPanel.value?.finishEdit();
      return;
    } else if (storyboardDirty.value) {
      void storyboardLane.value?.saveOrder();
      return;
    }
    if (canSavePicture.value || canSaveAudio.value) void saveTimeline();
  },
  play() {
    if (canPreview.value && !preparingPicture.value) togglePlayback();
  },
  move: stepFrames,
  jump(end) {
    stopPlayback();
    seek(end ? TOTAL_SECONDS : 0);
  },
  history(redo) {
    if (timelineBusy.value) return;
    if (redo) timelineHistory.value.redo();
    else timelineHistory.value.undo();
  }
});

function selectScriptCut(seconds: number) {
  chosenMedia.value = null;
  seekSource(seconds);
}

async function revealAudioTrack(clipId?: string, preferDropTarget = false) {
  await nextTick();
  const viewport =
    !desktop.value && mobileTool.value === 'audio'
      ? mobileMusic.value?.parentElement
      : timelineViewport.value;
  if (!viewport) return;
  const target = clipId
    ? viewport.querySelector<HTMLElement>(
        `[data-audio-clip="${CSS.escape(clipId)}"]`
      )
    : ((preferDropTarget
        ? viewport.querySelector<HTMLElement>('[data-audio-drop-track]')
        : null) ??
      viewport.querySelector<HTMLElement>(
        '[data-audio-track], [data-audio-drop-track]'
      ));
  if (!target) return;
  const visibleTop = viewport.getBoundingClientRect().top + viewport.clientTop;
  const visibleBottom = visibleTop + viewport.clientHeight;
  const track = target.getBoundingClientRect();
  if (track.top < visibleTop) viewport.scrollTop += track.top - visibleTop;
  else if (track.bottom > visibleBottom)
    viewport.scrollTop += track.bottom - visibleBottom + 8;
}

function timelineThumbnail(index: number) {
  const still = pictureTimeline.view ? sourceStill(index) : undefined;
  if (still) return still;
  return hasPhoto(index) ? photoSrc(index) : undefined;
}

function keepFileDropInWorkspace(event: DragEvent) {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
}

async function dropMediaFiles(event: DragEvent) {
  if (!event.dataTransfer?.files.length || timelineBusy.value) return;
  event.preventDefault();
  const endpoint = props.url;
  const files = Array.from(event.dataTransfer.files);
  const canImportVisual =
    visualEndpoint.value && !visualMedia.loading && !pictureTimeline.conflict;
  const audio = files.filter(isAudioFile);
  const visual = files.filter((file) => !isAudioFile(file));
  if (canImportVisual && visual.length) {
    mediaTab.value = 'visual';
    historyTrack.value = 'picture';
    await uploadVisuals(visual);
  }
  if (endpoint !== props.url || !audioEditor.ready) return;
  const tracks = canImportVisual ? audio : files;
  if (tracks.length) {
    if (!canImportVisual || !visual.length) {
      mediaTab.value = 'audio';
      historyTrack.value = 'audio';
    }
    await audioEditor.upload(tracks);
  }
}
</script>
<template>
  <section
    data-edit-workspace
    :data-mobile-tool="desktop ? undefined : mobileTool"
    :data-mobile-cell="desktop ? undefined : mobileCell"
    :data-script-edit="draft?.kind"
    aria-label="영상 편집기"
    @dragstart.capture="draggingTimelineMedia = true"
    @dragend.capture="draggingTimelineMedia = false"
    @drop.capture="draggingTimelineMedia = false"
    @dragover="keepFileDropInWorkspace"
    @drop="keepFileDropInWorkspace"
    class="relative flex min-h-[680px] flex-1 flex-col overflow-hidden text-[CanvasText] [--edit-panel:#2c2c2e] [--edit-accent:#0a84ff] [--edit-secondary:color-mix(in_srgb,CanvasText_68%,transparent)] [--edit-separator:color-mix(in_srgb,CanvasText_18%,transparent)] supports-[color:AccentColor]:[--edit-accent:AccentColor] contrast-more:[--edit-panel:#3a3a3c] contrast-more:[--edit-secondary:CanvasText] contrast-more:[--edit-separator:GrayText] md:min-h-[560px]"
  >
    <div
      v-if="!desktop"
      class="mobile-studio-top flex min-h-11 shrink-0 items-center gap-2 border-t border-white/10 px-2 text-[13px]"
    >
      <button
        v-if="mobileTool !== 'viewer'"
        type="button"
        class="grid size-10 shrink-0 place-items-center text-slate-100"
        :aria-label="playing ? '일시 정지' : '재생'"
        :disabled="!canPreview || preparingPicture"
        @click="togglePlayback"
      >
        <Pause v-if="playing" :size="17" /><Play v-else :size="17" />
      </button>
      <span class="shrink-0 font-medium tabular-nums">{{
        timecode(Math.floor(time))
      }}</span>
      <input
        type="range"
        min="0"
        :max="TOTAL_SECONDS"
        :step="1 / fps"
        :value="time"
        :disabled="!canPreview"
        aria-label="편집 위치"
        :aria-valuetext="frameTimecode(time)"
        @input="seek(($event.currentTarget as HTMLInputElement).valueAsNumber)"
        class="h-8 min-w-10 flex-1 accent-blue-400"
      />
      <span class="text-zinc-300 tabular-nums">00:30</span>
      <button
        v-if="
          (pictureTimeline.view || audioEditor.ready) &&
          !draft &&
          mobileTool !== 'timeline'
        "
        type="button"
        class="min-h-10 shrink-0 rounded-md px-1.5 text-sm font-semibold text-[#8bc7ff] disabled:text-zinc-400"
        :disabled="timelineBusy || (!canSavePicture && !canSaveAudio)"
        @click="saveTimeline"
      >
        {{
          savingTimeline
            ? '저장 중'
            : canSavePicture || canSaveAudio
              ? '변경 저장'
              : '저장됨'
        }}
      </button>
      <div
        v-if="complete"
        ref="mobileExports"
        class="flex shrink-0 items-center"
        role="group"
        aria-label="영상 내보내기"
      />
    </div>
    <div v-if="!desktop" ref="mobileJobs" class="shrink-0 empty:hidden" />
    <p
      v-if="
        !desktop &&
        mobileTool !== 'timeline' &&
        (pictureTimeline.error || audioEditor.error)
      "
      role="alert"
      class="shrink-0 px-3 py-2 text-sm text-rose-200"
    >
      {{ pictureTimeline.error || audioEditor.error }}
    </p>
    <Grid
      class="absolute inset-0"
      :columns="desktop ? desktopColumns : mobileColumns"
      :rows="desktop ? desktopRows : mobileRows"
      ><Cell
        data-pane="media"
        :column="0"
        :row="0"
        :class="panel"
        @drop="dropMediaFiles"
        ><StudioMediaPane
          :project="props"
          :generation="generation"
          :timeline="timeline"
          :playback="playback"
          :version-state="versionState"
          :photos="photos"
          :visuals="visuals"
          :storyboard="storyboard"
          :desktop="desktop"
          :active="active"
          :storyboard-available="storyboardAvailable"
          :storyboard-scope="storyboardScope"
          :script-captions="scriptCaptions"
          :caption-tools="captionTools"
          :original-label="originalLabel"
          :timeline-thumbnail="timelineThumbnail"
          :reveal-audio-track="revealAudioTrack"
          v-model:tab="mediaTab"
          v-model:mobile-tool="mobileTool"
          v-model:selection="chosenMedia"
          @open-captions="openCaptionEditor"
          @edit-script-caption="editScriptCaption" /></Cell
      ><Gridline
        type="column"
        :column="1"
        :rowSpan="1"
        :class="columnHandle"
        label="미디어 너비" /><Cell
        data-pane="script"
        :column="1"
        :row="0"
        :class="panel"
        ><header
          class="flex h-11 shrink-0 items-center justify-between gap-1 px-3 sm:gap-2 sm:px-4"
        >
          <h2
            class="flex shrink-0 items-center gap-1.5 text-xs font-semibold whitespace-nowrap"
          >
            <Sparkle :size="15" class="shrink-0" aria-hidden="true" />
            영상 대본
          </h2>
          <CopyStoryboard
            v-if="
              displayDefault &&
              view.canCopyStoryboard &&
              view.scriptRevision &&
              script
            "
            :endpoint="url"
            :revision="
              published
                ? (view.generationRevision ?? view.scriptRevision)
                : view.scriptRevision
            "
            :title="script.title"
            :dirty="
              pictureTimeline.dirty || audioEditor.dirty || captionChanged
            "
            :uploaded-audio="view.uploadedAudio"
          />
        </header>
        <div
          class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3"
          data-script-scroll
        >
          <p
            v-if="
              displayDefault &&
              view.canCopyStoryboard &&
              !view.scriptEditable &&
              view.scriptRevision &&
              script
            "
            class="mb-3 text-[13px] leading-relaxed break-keep text-(--edit-secondary)"
          >
            원본 대본은 읽기 전용이에요. ‘대본 사본 만들기’로 컷을 수정할 수
            있어요. 타임라인의 자막·음악·겹친 미디어는 원본에만 남아요.
          </p>
          <p
            v-if="scriptSegments"
            class="mb-2 text-xs break-keep text-(--edit-secondary)"
          >
            타임라인 순서 · {{ scriptSegments.length }}구간
          </p>
          <div
            v-if="conflicts.length"
            role="alert"
            class="my-2 grid gap-2 rounded-lg border border-amber-400/60 bg-amber-900/15 p-3 text-sm"
          >
            <strong>같은 장면을 다른 창에서도 수정했어요</strong>
            <div
              v-for="diff in conflicts"
              :key="diff.field"
              class="grid gap-1 break-words"
            >
              <b>{{ diff.field }}</b>
              <p>다른 창 · {{ diff.latest }}</p>
              <p class="text-[#8bc7ff]">이 창 · {{ diff.mine }}</p>
            </div>
            <button :class="action" @click="editDraft(draft)">
              이 창의 변경 검토하기
            </button>
            <button class="min-h-9 underline" @click="editDraft(null)">
              내 변경을 버리고 최신본 사용
            </button>
          </div>
          <p
            v-else-if="recovered"
            role="status"
            class="mb-2 text-sm text-[#8bc7ff]"
          >
            최신 대본에 이 창의 수정 내용을 복구했어요. 확인 후 저장해 주세요.
          </p>
          <p
            v-if="storyboardDirty"
            class="mb-2 text-sm text-[#8bc7ff]"
            role="status"
          >
            변경한 순서로 미리 보는 중이에요.
          </p>
          <StudioScript
            v-if="script && !conflicts.length"
            :order="storyboardDirty ? storyboardOrder : undefined"
            ref="scriptPanel"
            :studio-url="url"
            :script="script"
            :direction="view.selection?.direction"
            :segments="scriptSegments"
            :active="activeSegment ?? active"
            :revision="view.scriptRevision"
            :draft="draft"
            :editable="editable && !storyboardDirty"
            :preparing="preparing"
            :photo-stage="photoStage"
            :saving="saving"
            :error="saveError"
            :local="view.localMode"
            :music="
              generatedMusic &&
              (!view.localMode || !complete || !!script?.musicStyle)
            "
            :lyrics="lyrics"
            :photoSource="(index) => (hasPhoto(index) ? photoSrc(index) : null)"
            :onPhotoError="markPhotoFailed"
            :optionsUrl="view.videoRevision ? url : undefined"
            :onChoosePhoto="
              async (index, id, revision) => {
                const saved = await onChoosePhoto(index, id, revision);
                if (saved) {
                  resetPhotoFailures();
                  notice = '컷의 사진을 저장했어요.';
                }
                return saved;
              }
            "
            :onUploadPhoto="
              async (index, file, revision) => {
                const message = await onUploadPhoto(index, file, revision);
                if (message === null) {
                  resetPhotoFailures();
                  notice = '이 컷에 내 사진을 저장했어요.';
                }
                return message;
              }
            "
            :onSelect="selectScriptCut"
            :onEdit="editDraft"
            :onSave="saveCurrentScript"
          /><template v-else-if="!script"
            ><h1 class="text-base font-semibold break-keep">
              {{ selection.title }}
            </h1>
            <div v-if="preparing" aria-hidden="true" class="mt-4 space-y-3">
              <div class="h-3 w-2/3 rounded-sm bg-white/10" />
              <div class="h-2 w-full rounded-sm bg-white/10" />
              <div class="h-2 w-4/5 rounded-sm bg-white/10" /></div
          ></template>
        </div>
        <StudioGenerationPanel
          :project="props"
          :generation="generation"
          :versions="versionState"
          :photos="photos"
          :desktop="desktop"
          :mobile-jobs="mobileJobs"
          :draft="Boolean(draft)"
          :storyboard-dirty="storyboardDirty"
          :save-error="saveError"
          :has-music-tracks="audioEditor.draft.clips.length > 0"
          v-model:notice="notice"
          @pause="stopPlayback"
          @inspect-cut="inspectGenerationCut"
          @version-ready="versionReady"
        >
          <StudioExportActions
            :timeline="timeline"
            :versions="versionState"
            :desktop="desktop"
            :mobile-exports="mobileExports"
            :url="url"
          /> </StudioGenerationPanel></Cell
      ><Gridline
        v-if="desktop"
        key="viewer-column"
        type="column"
        :column="2"
        :rowSpan="1"
        :class="columnHandle"
        label="뷰어 너비" /><Gridline
        v-else
        key="viewer-row"
        type="row"
        :row="1"
        :class="rowHandle"
        label="뷰어 높이" /><Cell
        data-pane="viewer"
        :column="desktop ? 2 : 0"
        :row="desktop ? 0 : 1"
        :columnSpan="desktop ? 1 : 2"
        :class="panel"
        ><StudioViewer
          :playback="playback"
          :photos="photos"
          :versions="versionState"
          :visuals="visuals"
          :audio-editor="audioEditor"
          :picture-timeline="pictureTimeline"
          :url="url"
          :view="view"
          :desktop="desktop"
          :active="active"
          :preview-photo="previewPhoto"
          :storyboard-time="storyboardTime"
          :preparing="preparing"
          :caption-tools="captionTools"
          :caption="caption"
          :has-captions="captionTrack.length > 0"
          v-model:caption-visible="captionVisible"
          v-model:guides="guides"
          @open-captions="openCaptionEditor"
          @download-captions="downloadCaptions" /></Cell
      ><Gridline
        type="row"
        :row="desktop ? 1 : 2"
        :class="rowHandle"
        label="타임라인 높이" /><Cell
        data-pane="timeline"
        :column="0"
        :columnSpan="desktop ? 3 : 2"
        :row="desktop ? 1 : 2"
        :class="panel"
        ><StudioTimelinePane
          :timeline="timeline"
          :visuals="visuals"
          :playback="playback"
          :versions="versionState"
          :scrub="scrub"
          :url="url"
          :desktop="desktop"
          :local-mode="view.localMode"
          :video-plan="videoPlan"
          :dragging-timeline-media="draggingTimelineMedia"
          :storyboard-scope="storyboardScope"
          :mobile-tool="mobileTool"
          :timeline-thumbnail="timelineThumbnail"
          :snap-targets="snapTargets"
          @open-captions="openCaptionEditor"
          @clear-selection="
            chosenMedia = null;
            redo = null;
          "
          ><template #default>
            <StudioStoryboardTracks
              ref="storyboardLane"
              :project="props"
              :photos="photos"
              :generation="generation"
              :timeline="timeline"
              :playback="playback"
              :storyboard="storyboard"
              :storyboard-available="storyboardAvailable"
              :storyboard-scope="storyboardScope"
              :active="active"
              :timeline-thumbnail="timelineThumbnail"
              @select-cut="selectScriptCut" /></template
          ><template #audio="{ snap, targets }">
            <Teleport
              :to="mobileMusic ?? 'body'"
              :disabled="desktop || mobileTool !== 'audio' || !mobileMusic"
            >
              <StudioAudioLane
                :busy="timelineBusy"
                :shared-toolbar="Boolean(pictureTimeline.view)"
                :media-visible="showAudioMedia"
                :dragging="draggingAudio"
                :snap="snap"
                :snap-targets="targets"
                v-if="audioEditor.available"
                :class="desktop ? 'min-w-[360px]' : 'min-w-0'"
                :url="url"
                :editor="audioEditor"
                :frame="audioFrame"
                :selected="selectedAudio"
                @dragging="draggingAudio = $event"
                @focusin="historyTrack = 'audio'"
                @select="
                  selectedAudio = $event;
                  historyTrack = 'audio';
                  if ($event) void revealAudioTrack($event);
                "
            /></Teleport> </template
          ><template #source>
            <StudioSourceAudio
              :audio-editor="audioEditor"
              :audio-recoverable="audioRecoverable"
              :view="view"
              :url="url"
              :uploading="uploading"
              :generated-music="generatedMusic"
              :disabled="
                uploading || generating || !!draft || saving || recovering
              "
              :label="sourceAudioLabel"
              @change="onAudioChange"
              @mute="onMute"
            /> </template></StudioTimelinePane></Cell
    ></Grid>
    <StudioExportReview
      v-if="complete"
      :ref="timeline.exportReview"
      :studio="view.localMode && pictureTimeline.view ? url : undefined"
      :script="script"
      :audio="audioEditor.draft"
      :media="audioEditor.media"
      :original="originalLabel"
      :clips="pictureTimeline.draft?.clips ?? []"
      :shots="pictureTimeline.draft?.clips.length ?? cuts.length"
      :layers="overlays"
      :source-labels="
        !!script?.destination ||
        !!view.renders?.versions.length ||
        !!view.videoPlan?.segments.length
      "
      @inspect="inspectLayoutAt"
      :replacements="replacements.length"
      :cues="captionTrack"
      :preview-hidden="!captionVisible"
      :dirty="pictureTimeline.dirty || audioEditor.dirty"
      :busy="exporting"
      :mixing="audioEditor.operation === 'export'"
      :conflict="pictureTimeline.conflict || audioEditor.conflict"
      :error="pictureTimeline.error || audioEditor.error"
      @save="downloadEdit"
    />
    <MobileStudioNav
      v-if="!desktop"
      :current="mobileTool"
      :captions="captionTools"
      :audio="audioEditor.available"
      :dirty-caption="captionChanged"
      :dirty-picture="pictureTimeline.dirty"
      :dirty-script="!!draft || storyboardDirty"
      :dirty-music="audioEditor.dirty"
      @open="switchMobileTool"
    />
  </section>
</template>

<style src="../../assets/studio.css"></style>
