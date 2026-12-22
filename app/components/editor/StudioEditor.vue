<script setup lang="ts">
import { editorTitle, workspaceTitle } from '~/composables/flow/useWorkspace';
import { provideEditorClock } from '~/composables/editor/useEditorClock';

import { useEditPreview } from '~/composables/editor/useEditPreview';
import type { Control } from '~/utils/editor/assistant/language';
import StudioEditChat from './assistant/StudioEditChat.vue';
import {
  conversationRows,
  conversationColumns,
  expandedConversationColumns,
  useEditorLayout
} from '~/composables/editor/useEditorLayout';
import { useStudioPhotos } from '~/composables/editor/useStudioPhotos';
import {
  inject,
  onBeforeUnmount,
  nextTick,
  onMounted,
  shallowRef,
  computed,
  watch
} from 'vue';
import { Folder, FolderOpen, Pause, Play, Sparkle } from '@lucide/vue';
import Cell from '~/components/grid/Cell.vue';
import Grid from '~/components/grid/Grid.vue';
import Gridline from '~/components/grid/Gridline.vue';
import { timecode, type Script, type ScriptDraft } from '#shared/studio';
import MobileStudioNav, { type MobileTool } from './MobileStudioNav.vue';
import StudioScript from '~/components/editor/storyboard/StudioScript.vue';
import StudioAudioLane from '~/components/editor/timeline/StudioAudioLane.vue';
import CopyStoryboard from '~/components/editor/storyboard/CopyStoryboard.vue';
import { useAudioEditor } from '~/composables/editor/useAudioEditor';
import { useMobileFields } from '~/composables/editor/useMobileFields';
import StudioExportReview from '~/components/editor/export/StudioExportReview.vue';
import { usePictureTimeline } from '~/composables/editor/usePictureTimeline';
import { usePictureStills } from '~/composables/editor/usePictureStills';
import { isAudioFile } from '~/utils/editor/mediaUpload';
import { useStoryboardDraft } from '~/composables/editor/useStoryboardDraft';
import { useEditorShortcuts } from '~/composables/editor/useEditorShortcuts';
import { useTimelineDrag } from '~/composables/editor/useTimelineDrag';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import { useEditorPlayhead } from '~/composables/editor/useEditorPlayhead';
import { sceneScript } from '#shared/studio-timeline';
import { frameTimecode } from '~/utils/editor/frameTimecode';
import { action, translucentPanelHeader } from '~/utils/editor/studioStyles';
import { useStudioVersions } from '~/composables/editor/useStudioVersions';
import { useStudioPlayback } from '~/composables/editor/useStudioPlayback';
import { useStudioVisuals } from '~/composables/editor/useStudioVisuals';
import { useStudioTimeline } from '~/composables/editor/useStudioTimeline';
import StudioViewer from '~/components/editor/viewer/StudioViewer.vue';
import StudioTimelinePane from '~/components/editor/timeline/StudioTimelinePane.vue';
import type { StudioEditorProps, MediaTab } from '~/types/studioEditor';
import { useStudioGeneration } from '~/composables/editor/useStudioGeneration';
import StudioGenerationPanel from '~/components/editor/generation/StudioGenerationPanel.vue';
import StudioSourceAudio from '~/components/editor/timeline/StudioSourceAudio.vue';
import StudioStoryboardTracks from '~/components/editor/timeline/StudioStoryboardTracks.vue';
import StudioMediaPane from '~/components/editor/media/StudioMediaPane.vue';
import StudioExportActions from '~/components/editor/export/StudioExportActions.vue';
const props = defineProps<StudioEditorProps & { initialSourceTime?: number }>();
const emit = defineEmits<{ historyReady: [target: HTMLElement] }>();
const panel =
  'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-(--edit-panel)';

const {
  desktop,
  desktopColumns,
  mobileColumns,
  desktopRows,
  columnHandle,
  rowHandle
} = useEditorLayout(
  props.view.production
    ? '(min-width: 960px) and (min-height: 600px)'
    : '(min-width: 960px) and (min-height: 540px)'
);
const mobileRows = [
  { defaultSize: 248, minSize: 100 },
  { minSize: 260 },
  { defaultSize: '35%', minSize: 210 }
];

useMobileFields();

const mobileJobs = shallowRef<HTMLDivElement | null>(null);
const mobileExports = shallowRef<HTMLDivElement | null>(null);

const storyboard = useStoryboardDraft(props);
const {
  draft,
  storyboardDirty,
  storyboardOrder,
  previewTime,
  conflicts,
  recovered
} = storyboard;

const saveError = shallowRef('');

const notice = shallowRef('');

const audioEditor = useAudioEditor(
  () => props.url,
  () => trackFrames.value,
  props.snapshot?.audio
);
const detail = computed(
  () => props.view.production === true && props.view.status === 'COMPLETE'
);
const title = inject(editorTitle, null);
if (title) {
  onMounted(() =>
    watch(
      () => workspaceTitle(props.view),
      (next) => {
        title.value = next;
      },
      { immediate: true }
    )
  );
  onBeforeUnmount(() => {
    title.value = '';
  });
}
const toolsHost = shallowRef<HTMLElement | null>(null);
const toolsOpen = shallowRef(false);
const folderButton = shallowRef<HTMLButtonElement | null>(null);
const columns = computed(() => {
  if (!desktop.value) return mobileColumns;
  if (!detail.value) return desktopColumns;
  return toolsOpen.value ? expandedConversationColumns : conversationColumns;
});
const mediaTab = shallowRef<MediaTab>(detail.value ? 'cut' : 'video');
function toggleTools() {
  if (toolsOpen.value) {
    toolsHost.value
      ?.querySelectorAll('audio, video')
      .forEach((node) => (node as HTMLMediaElement).pause());
    toolsOpen.value = false;
    folderButton.value?.focus({ preventScroll: true });
    return;
  }
  mediaTab.value = 'visual';
  toolsOpen.value = true;
}
function selectMediaTool(tab: MediaTab) {
  mediaTab.value = tab;
  if (detail.value && desktop.value && tab === 'visual') toolsOpen.value = true;
}

const showAudioMedia = computed(
  () => !detail.value && audioEditor.available && mediaTab.value === 'audio'
);

watch(
  () => props.url,
  () => {
    stopPlayback();
    toolsOpen.value = false;
    mediaTab.value = detail.value ? 'cut' : 'video';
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

const pictureTimeline = usePictureTimeline(
  () => timelineEndpoint.value,
  props.snapshot?.timeline
);

const displayScript = computed(() =>
  sceneScript(props.script, pictureTimeline.view?.sourceCuts)
);
const showChat = computed(
  () =>
    detail.value &&
    (desktop.value || (mobileTool.value === 'chat' && !toolsOpen.value))
);
const showReview = computed(
  () =>
    showChat.value ||
    (detail.value && !desktop.value && mobileTool.value === 'viewer')
);
const {
  proposal,
  before,
  captions: proposedCaptions,
  playbackPicture,
  playbackAudio
} = useEditPreview(pictureTimeline, audioEditor, showReview);
const { frames: trackFrames, seconds: trackSeconds } = provideEditorClock(
  () => playbackPicture.draft
);
const reviewing = computed(() => showReview.value && !!proposal.value);
watch([timelineEndpoint, detail], () => {
  proposal.value = null;
  before.value = false;
});
const scrub = useTimelineDrag();
const playback = useStudioPlayback(
  props,
  versionState,
  playbackPicture,
  playbackAudio,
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
  preparingPicture,
  pictureSignature,
  seek,
  seekSource,
  stepFrames,
  stopPlayback,
  togglePlayback
} = playback;

// Keep the watched source frame, including when a saved edit changes its position.
const entryTime = props.initialSourceTime;
if (entryTime && detail.value) {
  seek(entryTime);
  watch(
    () => pictureTimeline.view,
    () => {
      if (!playing.value && Math.abs(time.value - entryTime) < 1 / fps)
        seekSource(entryTime);
    },
    { once: true, flush: 'post' }
  );
}

const { sourceStill, strip } = usePictureStills(
  () => timelineEndpoint.value,
  () => pictureTimeline.view?.sourceCuts,
  () => detail.value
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
const { captionChanged, captionVisible, captionTrack, downloadCaptions } =
  captions;

const {
  storyboardTime,
  active,
  scriptSegments,
  activeSegment,
  previewPhoto,
  currentCue,
  caption,
  snapTargets
} = useEditorPlayhead(
  props,
  storyboard,
  photos,
  playback,
  timeline,
  preparing,
  trackFrames,
  proposedCaptions,
  () => displayScript.value?.cuts.length
);

const visuals = useStudioVisuals(
  timeline,
  playback,
  timelineEndpoint,
  () => {
    selectMediaTool('visual');
    if (!desktop.value && !toolsOpen.value) mobileTool.value = 'media';
  },
  () => playbackPicture.draft?.visuals
);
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

function openCaptionEditor() {
  if (detail.value) return void openTrack('caption');
  selectMediaTool('caption');
  historyTrack.value = 'picture';
  captionVisible.value = true;
  if (!desktop.value && !toolsOpen.value) mobileTool.value = 'caption';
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

const draggingTimelineMedia = shallowRef(false);

function switchMobileTool(tool: MobileTool) {
  toolsOpen.value = false;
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
const timelinePanel = shallowRef<InstanceType<
  typeof StudioTimelinePane
> | null>(null);
async function openTrack(kind: 'music' | 'caption') {
  if (toolsOpen.value) toggleTools();
  if (!desktop.value) switchMobileTool('timeline');
  await nextTick();
  await timelinePanel.value?.openTrack(kind);
}
function chatTool(tool: Control) {
  if (tool === 'script') tool = 'cut';
  switch (tool) {
    case 'audio':
    case 'caption':
      void openTrack(tool === 'audio' ? 'music' : 'caption');
      break;
    case 'cut':
    case 'visual':
      if (tool !== 'cut' || !desktop.value) selectMediaTool(tool);
      historyTrack.value = 'picture';
      if (!desktop.value) switchMobileTool('media');
      break;
    case 'guidesOn':
    case 'guidesOff':
    case 'viewer':
      if (tool !== 'viewer') guides.value = tool === 'guidesOn';
      if (!desktop.value) switchMobileTool('viewer');
      break;
    case 'snapOn':
    case 'snapOff':
    case 'zoomIn':
    case 'zoomOut':
    case 'timeline':
      if (!desktop.value) switchMobileTool('timeline');
      if (tool === 'zoomIn' || tool === 'zoomOut')
        void timelinePanel.value?.setTimelineZoom(tool === 'zoomIn' ? 1 : -1);
      if (tool === 'snapOn' || tool === 'snapOff')
        timelinePanel.value?.setSnap(tool === 'snapOn');
      break;
  }
}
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
  mobileTool.value === 'chat'
    ? 'script'
    : ['audio', 'caption', 'media'].includes(mobileTool.value)
      ? 'media'
      : mobileTool.value
);

watch(pictureSignature, () => {
  stopPlayback();
  chosenMedia.value = null;
  seek(time.value);
});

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
    if (props.saving || busy.value || timelineBusy.value || reviewing.value)
      return;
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
    seek(end ? trackSeconds.value : 0);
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
  if (
    !event.dataTransfer?.files.length ||
    timelineBusy.value ||
    reviewing.value
  )
    return;
  event.preventDefault();
  const endpoint = props.url;
  const files = Array.from(event.dataTransfer.files);
  const canImportVisual =
    visualEndpoint.value && !visualMedia.loading && !pictureTimeline.conflict;
  const audio = files.filter(isAudioFile);
  const visual = files.filter((file) => !isAudioFile(file));
  if (canImportVisual && visual.length) {
    selectMediaTool('visual');
    historyTrack.value = 'picture';
    await uploadVisuals(visual);
  }
  if (endpoint !== props.url || !audioEditor.ready) return;
  const tracks = detail.value || canImportVisual ? audio : files;
  if (detail.value && tracks.length) {
    const frame = audioFrame.value;
    const added = await audioEditor.upload(tracks);
    if (endpoint !== props.url) return;
    const clip = added?.length === 1 && audioEditor.place(added[0]!.id, frame);
    if (!clip) return openTrack('music');
    selectedAudio.value = clip;
    historyTrack.value = 'audio';
    return revealAudioTrack(clip);
  }
  if (tracks.length) {
    if (!canImportVisual || !visual.length) {
      selectMediaTool('audio');
      historyTrack.value = 'audio';
    }
    await audioEditor.upload(tracks);
  }
}
</script>
<template>
  <section
    data-edit-workspace
    :data-tools-open="toolsOpen || undefined"
    :data-production-studio="detail ? '' : undefined"
    :data-filmstrip="strip"
    :style="strip ? { '--filmstrip': 'url(' + strip + ')' } : undefined"
    :data-mobile-tool="desktop ? undefined : mobileTool"
    :data-mobile-cell="desktop ? undefined : mobileCell"
    :data-script-edit="draft?.kind"
    aria-label="영상 편집기"
    @dragstart.capture="draggingTimelineMedia = true"
    @dragend.capture="draggingTimelineMedia = false"
    @drop.capture="draggingTimelineMedia = false"
    @dragover="keepFileDropInWorkspace"
    @drop="keepFileDropInWorkspace"
    class="relative flex min-h-[680px] flex-1 flex-col overflow-hidden text-[CanvasText] [--edit-panel:#2c2c2e] [--edit-secondary:color-mix(in_srgb,CanvasText_68%,transparent)] [--edit-separator:color-mix(in_srgb,CanvasText_18%,transparent)] contrast-more:[--edit-panel:#3a3a3c] contrast-more:[--edit-secondary:CanvasText] contrast-more:[--edit-separator:GrayText] md:min-h-[560px]"
  >
    <StudioExportActions
      v-if="detail && !desktop && mobileExports"
      :timeline="timeline"
      :versions="versionState"
      :desktop="desktop"
      :mobile-exports="mobileExports"
      :url="url"
      :reviewing="reviewing"
    />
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
        :max="trackSeconds"
        :step="1 / fps"
        :value="time"
        :disabled="!canPreview"
        aria-label="편집 위치"
        :aria-valuetext="frameTimecode(time)"
        @input="seek(($event.currentTarget as HTMLInputElement).valueAsNumber)"
        class="h-8 min-w-10 flex-1 accent-system-blue"
      />
      <span
        class="text-zinc-300 tabular-nums"
        :title="frameTimecode(trackSeconds)"
        >{{ timecode(Math.floor(trackSeconds)) }}</span
      >
      <button
        v-if="
          !reviewing &&
          (pictureTimeline.view || audioEditor.ready) &&
          !draft &&
          mobileTool !== 'timeline'
        "
        type="button"
        class="min-h-10 shrink-0 rounded-md px-1.5 text-sm font-semibold text-system-blue-contrast disabled:text-zinc-400"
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
      :columns="columns"
      :rows="desktop ? (detail ? conversationRows : desktopRows) : mobileRows"
      ><Cell
        data-pane="media"
        :column="0"
        :row="0"
        :class="panel"
        @drop="dropMediaFiles"
        ><StudioMediaPane
          :project="props"
          :tools-host="desktop || toolsOpen ? toolsHost : null"
          :tools-open="toolsOpen"
          :scene-script="displayScript"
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
      >
        <header v-if="detail" :class="translucentPanelHeader">
          <h2 class="flex flex-1 items-center gap-2 text-sm font-semibold">
            <Sparkle
              :size="18"
              fill="currentColor"
              aria-hidden="true"
              class="text-system-blue-contrast"
            />
            AI
          </h2>
          <button
            ref="folderButton"
            type="button"
            aria-label="편집 도구 폴더"
            aria-controls="editor-media-tools"
            :aria-expanded="toolsOpen"
            :title="toolsOpen ? '내 미디어 닫기' : '내 미디어 열기'"
            class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-zinc-300 hover:bg-white/10 focus-visible:outline-system-blue aria-expanded:bg-system-blue/15 aria-expanded:text-system-blue-contrast"
            @click="toggleTools"
          >
            <FolderOpen v-if="toolsOpen" :size="18" aria-hidden="true" />
            <Folder v-else :size="18" aria-hidden="true" />
          </button>
        </header>
        <StudioEditChat
          v-if="detail"
          v-show="showChat"
          :visible="showChat"
          :key="timelineEndpoint ?? url"
          :url="url"
          :title="script?.title || selection.title"
          :timeline="timeline"
          :playback="playback"
          :desktop="desktop"
          @history-ready="emit('historyReady', $event)"
          v-model:proposal="proposal"
          v-model:before="before"
          @tool="chatTool"
          @watch-video="!desktop && switchMobileTool('viewer')" />
        <aside
          v-if="detail"
          id="editor-media-tools"
          ref="toolsHost"
          aria-label="미디어 편집 도구"
          :inert="!toolsOpen"
          class="flex min-h-0 min-w-0 flex-col overflow-hidden"
          @drop="dropMediaFiles"
          @keydown.esc="!$event.defaultPrevented && toggleTools()" />
        <header
          v-if="!detail"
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
          v-if="!detail"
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
              <p class="text-system-blue-contrast">이 창 · {{ diff.mine }}</p>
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
            class="mb-2 text-sm text-system-blue-contrast"
          >
            최신 대본에 이 창의 수정 내용을 복구했어요. 확인 후 저장해 주세요.
          </p>
          <p
            v-if="storyboardDirty"
            class="mb-2 text-sm text-system-blue-contrast"
            role="status"
          >
            변경한 순서로 미리 보는 중이에요.
          </p>
          <StudioScript
            v-if="displayScript && !conflicts.length"
            :order="storyboardDirty ? storyboardOrder : undefined"
            ref="scriptPanel"
            :studio-url="url"
            :script="displayScript"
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
          v-if="!detail"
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
        :label="detail ? '미리보기 너비' : '뷰어 너비'" /><Gridline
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
          :audio-editor="playbackAudio"
          :reviewing="reviewing"
          v-model:before="before"
          @return-to-chat="switchMobileTool('chat')"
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
          :caption-style="currentCue?.style"
          :has-captions="captionTrack.length > 0"
          v-model:caption-visible="captionVisible"
          :guides="guides"
          @download-captions="downloadCaptions" /></Cell
      ><Gridline
        type="row"
        :row="desktop ? 1 : 2"
        :class="rowHandle"
        label="타임라인 높이" /><Cell
        data-pane="timeline"
        @drop="detail && dropMediaFiles($event)"
        :column="0"
        :columnSpan="columns.length"
        :row="desktop ? 1 : 2"
        :class="panel"
        ><StudioTimelinePane
          ref="timelinePanel"
          :preview="reviewing && !before ? proposal : null"
          :production="detail"
          :reviewing="reviewing"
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
          :strip="strip"
          :snap-targets="snapTargets"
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
          ><template #audio="{ snap, targets, add, volumeTools }">
            <Teleport
              v-if="audioEditor.available"
              :to="mobileMusic ?? 'body'"
              :disabled="desktop || mobileTool !== 'audio' || !mobileMusic"
            >
              <StudioAudioLane
                :quick="
                  !!pictureTimeline.view && (desktop || mobileTool !== 'audio')
                "
                :volume-tools="volumeTools"
                @add="add()"
                :preview="reviewing && !before ? proposal?.audio : undefined"
                :busy="timelineBusy || reviewing"
                :shared-toolbar="Boolean(pictureTimeline.view)"
                :media-visible="showAudioMedia"
                :dragging="draggingAudio"
                :snap="snap"
                :snap-targets="targets"
                :production="detail"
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
      :conversation="detail"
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
