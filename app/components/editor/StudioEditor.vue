<script setup lang="ts">
import {
  onBeforeUnmount,
  shallowRef,
  useId,
  onMounted,
  computed,
  watch
} from 'vue';
import {
  ArrowDownToLine,
  Captions,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  ListVideo,
  LoaderCircle,
  Maximize,
  Monitor,
  Music2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkle,
  Undo2,
  Upload,
  Volume1,
  Volume2,
  VolumeX,
  X
} from '@lucide/vue';
import VideoGeneration from './VideoGeneration.vue';
import StudioVideoAction from './StudioVideoAction.vue';
import GenerationTime from './GenerationTime.vue';
import { useGenerationTimer } from '~/composables/useGenerationTimer';
import {
  photoMovieEstimate,
  planEstimate,
  providerEstimate,
  type TimeEstimate
} from '~/utils/generation-time';
import Cell from '~/components/grid/Cell.vue';
import Grid from '~/components/grid/Grid.vue';
import Gridline from '~/components/grid/Gridline.vue';
import {
  TOTAL_SECONDS,
  timecode,
  videoProviderName,
  type ClipRedo,
  type Script,
  type Selection,
  type StudioView
} from '#shared/studio';
import MobileStudioNav, { type MobileTool } from './MobileStudioNav.vue';
import StudioScript from '~/components/editor/StudioScript.vue';
import type { ScriptDraft } from '#shared/studio';
import StudioAudioLane from '~/components/editor/StudioAudioLane.vue';
import StudioAudioMedia from '~/components/editor/StudioAudioMedia.vue';
import CopyStoryboard from '~/components/editor/CopyStoryboard.vue';
import StoryboardPreview from '~/components/editor/StoryboardPreview.vue';
import StudioAudioPlayback from '~/components/editor/StudioAudioPlayback.vue';
import StudioCaptionMedia from '~/components/editor/StudioCaptionMedia.vue';
import StudioScriptCaptions from '~/components/editor/StudioScriptCaptions.vue';
import StudioClipProgress from '~/components/editor/StudioClipProgress.vue';
import StudioGenerationReview from '~/components/editor/StudioGenerationReview.vue';
import { useAudioEditor } from '~/composables/useAudioEditor';
import StudioPictureLane from '~/components/editor/StudioPictureLane.vue';
import StudioPictureMedia from '~/components/editor/StudioPictureMedia.vue';
import StudioStoryboardLane from '~/components/editor/StudioStoryboardLane.vue';
import StudioVisualMedia from '~/components/editor/StudioVisualMedia.vue';
import { useMobileFields } from '~/composables/useMobileFields';
import { useMappedPlayback } from '~/composables/useMappedPlayback';
import LiveVisual from './LiveVisual.vue';
import StudioExportReview from './StudioExportReview.vue';
import CompositionGuides from './CompositionGuides.vue';
import StudioVisualLane from '~/components/editor/StudioVisualLane.vue';
import { useCaptionForm } from '~/composables/useCaptionForm';
import { usePictureTimeline } from '~/composables/usePictureTimeline';
import { usePicturePreview } from '~/composables/usePicturePreview';
import { usePictureStills } from '~/composables/usePictureStills';
import { useVisualMedia } from '~/composables/useVisualMedia';
import { isAudioFile } from '~/utils/mediaUpload';
import { useStoryboardDraft } from '~/composables/useStoryboardDraft';
import { useEditorShortcuts } from '~/composables/useEditorShortcuts';
import {
  timelineFrameAt,
  useTimelineDrag
} from '~/composables/useTimelineDrag';
import type { SoundSource } from '~/utils/device/audio';
import {
  type ExportResolution,
  EDITOR_FPS as fps,
  TOTAL_FRAMES,
  audioMediaUrl
} from '#shared/studio-audio';
import {
  captionFileName,
  captionsFile,
  frameAtTime,
  mediaSeekTime,
  pictureAt,
  pictureOpacity,
  timelineCaptions,
  timelineScriptSegments,
  normalizeCaptionTrack,
  CAPTION_MEDIA_DRAG,
  PICTURE_MEDIA_DRAG,
  STORYBOARD_MEDIA_DRAG,
  type PictureMediaDrag,
  type CaptionDrag,
  type CaptionCue,
  type StoryboardMediaDrag
} from '#shared/studio-timeline';
import {
  fitVisuals,
  placeVisual,
  VISUAL_ASSET_DRAG,
  VISUAL_CLIP_DRAG,
  type VisualClip,
  type VisualDrag,
  type VisualLayer,
  visualDropFrame
} from '#shared/studio-visual';
const heading =
  'flex h-11 shrink-0 items-center gap-2 px-4 text-xs font-semibold';
const panel =
  'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-(--edit-panel)';
const tool =
  'inline-grid size-8 cursor-pointer place-items-center rounded-md text-(--edit-secondary) hover:text-[CanvasText] aria-pressed:text-(--edit-accent) focus-visible:outline-(--edit-accent) disabled:cursor-default disabled:opacity-40';
const action =
  'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-(--edit-accent) px-3 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-45';
const clipProgress = {
  awaitingReceipt: { label: '접수 대기', active: true, priority: 1 },
  waiting: { label: '전달 대기', active: true, priority: 1 },
  submitting: { label: '요청 중', active: true, priority: 4 },
  composing: { label: '영상 합성 중', active: true, priority: 5 },
  generating: { label: '생성 중', active: true, priority: 5 },
  retrying: { label: '미접수 · 재시도 예정', active: true, priority: 3 },
  unchanged: { label: '기존 클립 유지', active: false, priority: -1 },
  replaced: { label: '다시 생성 완료', active: false, priority: 0 },
  ready: { label: '생성 완료', active: false, priority: 0 },
  uncertain: { label: '접수 확인 필요', active: false, priority: 3 },
  failed: { label: '생성 실패', active: false, priority: 2 },
  paused: { label: '생성 보류', active: false, priority: 2 }
} as const;
type ClipProgress = { label: string; active: boolean; priority: number };
function clipProgressFor(
  view: StudioView,
  index: number,
  submitting: boolean
): ClipProgress | null {
  if (view.localMode && view.status === 'VIDEO_FAILED') return null;
  const plan = view.videoPlan;
  const status = plan?.segmentStatuses?.[index];
  if (
    view.status === 'COMPLETE' ||
    status === 'READY' ||
    (!status && index < (plan?.readySegments ?? 0))
  ) {
    return clipProgress.ready;
  }
  if (status === 'FAILED' && !submitting) return clipProgress.failed;
  if (submitting || view.status === 'VIDEO_PENDING') {
    if (status === 'SUBMITTED') {
      const percent = plan?.segmentProgress?.[index];
      return percent === null || percent === undefined
        ? clipProgress.generating
        : { ...clipProgress.generating, label: '생성 중 · ' + percent + '%' };
    }
    if (
      status === 'SUBMITTING' ||
      (submitting && index === (plan?.readySegments ?? 0))
    ) {
      return clipProgress.submitting;
    }
    const firstWaiting =
      plan?.segmentStatuses?.indexOf('WAITING') ?? plan?.readySegments;
    if (view.errorCode === 'QUEUE_FULL' && index === firstWaiting)
      return clipProgress.retrying;
    return view.status === 'VIDEO_PENDING'
      ? clipProgress.waiting
      : clipProgress.awaitingReceipt;
  }
  if (view.status === 'VIDEO_UNCERTAIN' && status === 'SUBMITTING')
    return clipProgress.uncertain;
  if (view.status === 'VIDEO_FAILED' || view.status === 'VIDEO_UNCERTAIN')
    return clipProgress.paused;
  return null;
}
const desktopColumns = [
  { defaultSize: '19%', minSize: 110 },
  { defaultSize: '34%', minSize: 90 },
  { defaultSize: '47%', minSize: 280 }
];
const mobileColumns = [
  { defaultSize: '40%', minSize: 100 },
  { defaultSize: '60%', minSize: 90 }
];
const desktopRows = [
  { defaultSize: '70%', minSize: 260 },
  { defaultSize: '30%', minSize: 170 }
];
const mobileRows = [
  { defaultSize: 248, minSize: 100 },
  { minSize: 260 },
  { defaultSize: '35%', minSize: 210 }
];
const handle =
  'relative grid place-items-center hover:before:bg-(--edit-accent) focus-visible:before:bg-(--edit-accent) active:before:bg-(--edit-accent)';
const columnHandle = handle + ' w-2 before:h-full before:w-px';
const rowHandle = handle + ' h-2 before:h-px before:w-full';
function frameTimecode(seconds: number) {
  const frames = frameAtTime(seconds);
  return (
    '00:' +
    timecode(Math.floor(frames / fps)) +
    ':' +
    String(frames % fps).padStart(2, '0')
  );
}
type Props = {
  url: string;
  view: StudioView;
  script: Script | null;
  selection: Selection;
  generating: boolean;
  error: string;
  onGenerate: (revision: string) => void;
  onRetryScript: () => void;
  initialVersion?: string;
  onVersionReady?: (version: string) => void;
  onVersionPick?: (version: string) => void;
  saving: boolean;
  onSave: (script: Script, revision: string | null) => Promise<string | null>;
  onSaveOrder: (order: number[], revision: string) => Promise<string | null>;
  uploading: boolean;
  onAudioChange: (file: File | null) => void;
  recovering: boolean;
  onMute: () => void;
  onRecover: () => void;
  onChoosePhoto: (
    index: number,
    id: string,
    revision: string
  ) => Promise<boolean>;
  onUploadPhoto: (
    index: number,
    file: File,
    revision: string
  ) => Promise<string | null>;
  onRetryPhotos: (includeCards?: boolean) => void;
  onRedo: (
    id: string,
    clipIndex: number | undefined,
    requests: number
  ) => Promise<boolean>;
  onPublishVersion: (id: string) => Promise<boolean>;
};
const props = defineProps<Props>();
useMobileFields();
const editHintId = useId();
const mobileMusic = shallowRef<HTMLDivElement | null>(null);

const video = shallowRef<HTMLVideoElement | null>(null);
const viewer = shallowRef<HTMLDivElement | null>(null);
const mobileJobs = shallowRef<HTMLDivElement | null>(null);
const mobileExports = shallowRef<HTMLDivElement | null>(null);
const time = shallowRef(0);
const {
  draft,
  storyboardDirty,
  storyboardOrder,
  sourceTime,
  previewTime,
  conflicts,
  recovered
} = useStoryboardDraft(props);
const editorReady = shallowRef(false);
onMounted(() => {
  editorReady.value = true;
});
const saveError = shallowRef('');
const failedPhotos = shallowRef<Set<string>>(new Set());
const failedThumbnails = shallowRef<Set<string>>(new Set());
const notice = shallowRef('');
const playing = shallowRef(false);
const joinLoop = shallowRef<{
  frame: number;
  start: number;
  end: number;
} | null>(null);
const audioEditor = useAudioEditor(() => props.url);
const mediaTab = shallowRef<'video' | 'cut' | 'audio' | 'caption' | 'visual'>(
  'video'
);
const selectedPicture = shallowRef<string | null>(null);
const selectedAudio = shallowRef<string | null>(null);
const draggingAudio = shallowRef(false);
const showAudioMedia = computed(
  () => audioEditor.available && mediaTab.value === 'audio'
);
const audioFrame = computed(() => frameAtTime(time.value));
const getVideo = () => (mappedLive.value ? null : video.value);
const getTime = () => time.value;
let previewFrame = 0;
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
onBeforeUnmount(() => cancelAnimationFrame(previewFrame));
const volume = shallowRef(100);
const lastAudibleVolume = shallowRef(100);
const desktop = shallowRef(true);
const mobileTool = shallowRef<MobileTool>(
  props.view.status === 'COMPLETE' ? 'viewer' : 'script'
);
const preview = shallowRef<string | null>(
  props.view.renders?.versions.find((v) => v.id === props.initialVersion)?.id ??
    null
);
const chosenMedia = shallowRef<number | null>(null);
const redo = shallowRef<{
  choice: 'full' | ClipRedo;
  requestId: string;
} | null>(null);
onMounted(() => {
  const query = window.matchMedia('(min-width: 960px) and (min-height: 540px)');
  const update = () => (desktop.value = query.matches);
  update();
  query.addEventListener('change', update);
  onBeforeUnmount(() => query.removeEventListener('change', update));
});
const cuts = computed(() => props.script?.cuts ?? []);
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
const current = computed(() => cuts.value[active.value]);
const renders = computed(() => props.view.renders);
const versions = computed(() => renders.value?.versions ?? []);
const attempt = computed(() => renders.value?.attempt ?? null);
const published = computed(() => renders.value?.published ?? null);
const currentPreview = computed(
  () =>
    preview.value ??
    (props.view.status === 'VIDEO_PENDING' ? attempt.value : null) ??
    published.value
);
const displayedVersion = computed(() =>
  versions.value.find((version) => version.id === currentPreview.value)
);
const viewingAttempt = computed(
  () =>
    currentPreview.value !== null &&
    currentPreview.value === attempt.value &&
    !displayedVersion.value
);
const effectiveVersion = computed(
  () => displayedVersion.value?.id ?? published.value
);
const versionQuery = computed(() =>
  effectiveVersion.value
    ? '?version=' + encodeURIComponent(effectiveVersion.value)
    : ''
);
const complete = computed(
  () => props.view.status === 'COMPLETE' || published.value !== null
);
const previewScript = computed(() =>
  Boolean(
    !complete.value && props.view.localMode && cuts.value.length && props.script
  )
);
const canPreview = computed(
  () =>
    complete.value || previewScript.value || audioEditor.draft.clips.length > 0
);
watch(canPreview, (available) => {
  if (!available) stopPlayback();
});
const timelineEndpoint = computed(() =>
  complete.value && !viewingAttempt.value
    ? props.url + '/timeline' + versionQuery.value
    : null
);
const pictureTimeline = usePictureTimeline(() => timelineEndpoint.value);
const sourceStill = usePictureStills(
  () => timelineEndpoint.value,
  () => pictureTimeline.view?.sourceCuts
);
const visualEndpoint = computed(() =>
  timelineEndpoint.value ? props.url + '/timeline/media' : null
);
const visualMedia = useVisualMedia(() => visualEndpoint.value);
const visualClips = computed(() => pictureTimeline.draft?.visuals ?? []);
const visualTitles = computed(() =>
  Object.fromEntries(visualMedia.assets.map((asset) => [asset.id, asset.name]))
);
const visualSelection = shallowRef<string | null>(null);
const draggingVisual = shallowRef(false);
const visualError = shallowRef('');
const selectedVisual = computed(
  () =>
    visualClips.value.find((clip) => clip.id === visualSelection.value) ?? null
);
const replacements = computed(() =>
  visualClips.value.filter((clip) => clip.layer === 'REPLACEMENT')
);
const overlays = computed(() =>
  visualClips.value.filter((clip) => clip.layer === 'OVERLAY')
);
watch(timelineEndpoint, (endpoint) => {
  visualSelection.value = null;
  draggingVisual.value = false;
  visualError.value = '';
  if (
    !endpoint &&
    (mediaTab.value === 'visual' || mediaTab.value === 'caption')
  ) {
    mediaTab.value = 'video';
  }
});
const showPictureMedia = computed(
  () => Boolean(pictureTimeline.view) && mediaTab.value === 'cut'
);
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
const referenceMediaAvailable = computed(
  () => !pictureTimeline.view && cuts.value.length > 0
);
const showReferenceMedia = computed(
  () => referenceMediaAvailable.value && mediaTab.value === 'cut'
);
const storyboardScope = computed(
  () => props.url + '#' + props.view.scriptRevision
);
const {
  rendered: renderedPicture,
  preparing: preparingPicture,
  error: pictureError,
  signature: pictureSignature,
  prepare: preparePicture,
  elapsed: previewSeconds,
  cancel: cancelPreview
} = usePicturePreview(
  () => props.url,
  () => versionQuery.value,
  pictureTimeline
);
const pictureUrl = computed(
  () => renderedPicture.value ?? props.url + '/video' + versionQuery.value
);
const needsPictureRender = computed(
  () => pictureTimeline.needsRender && !renderedPicture.value
);
const recordedSound = computed(
  () => props.script?.cuts.some((c) => c.sourceSound) ?? false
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
const mappedLive = computed(
  () => needsPictureRender.value && pictureTimeline.reordered
);
const { original: clockAudio, syncOriginal } = useMappedPlayback({
  enabled: mappedLive,
  video,
  time,
  playing,
  gain: computed(() =>
    audioEditor.draft.keepOriginal ? volume.value / 100 : 0
  ),
  positions: () => pictureTimeline.positions,
  loop: () => joinLoop.value,
  stop: stopPlayback
});
const layers = computed(() =>
  visualClips.value.flatMap((layer) => {
    const asset = visualMedia.assets.find((a) => a.id === layer.assetId);
    return asset ? [{ layer, asset }] : [];
  })
);
const seekingPicture = shallowRef(false);
const captionVisible = shallowRef(true);
const guides = shallowRef(false);
function inspectLayoutAt(frame: number) {
  stopPlayback();
  if (!desktop.value) mobileTool.value = 'viewer';
  guides.value = true;
  captionVisible.value = true;
  seek(frame / fps);
}
const currentPicture = computed(() =>
  pictureAt(pictureTimeline.positions, audioFrame.value)
);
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
const speechSources = computed<SoundSource[]>(() => {
  const sources: SoundSource[] = [];
  if (recordedSound.value || props.view.uploadedAudio) {
    sources.push({
      label: recordedSound.value
        ? '영상의 현장음 · 편집 순서'
        : '원본 오디오 · 편집 순서',
      url: props.url + '/video' + versionQuery.value,
      spans: pictureTimeline.positions.map(
        ({ clip, startFrame, endFrame }) => ({
          startFrame,
          sourceInFrame: clip.sourceInFrame,
          durationFrames: endFrame - startFrame
        })
      )
    });
  }
  for (const media of audioEditor.media) {
    const spans = audioEditor.draft.clips
      .filter(
        (clip) => clip.mediaId === media.id && !clip.muted && clip.volume > 0
      )
      .map(({ sourceInFrame, startFrame, durationFrames }) => ({
        sourceInFrame,
        startFrame,
        durationFrames
      }));
    sources.push({
      label: media.name + (spans.length ? ' · 배치한 구간' : ' · 처음부터'),
      url: audioMediaUrl(props.url, media.id),
      spans
    });
  }
  return sources;
});
const projectPlaces = computed(() =>
  Array.from(
    new Set(props.script?.cuts.map((c) => c.place).filter(Boolean) ?? [])
  )
);
const captionCues = computed(
  () =>
    pictureTimeline.draft?.captions ??
    timelineCaptions(
      pictureTimeline.draft?.clips ?? [],
      pictureTimeline.view?.sourceCuts ?? []
    )
);
const {
  form: captionForm,
  changed: captionChanged,
  preview: captionPreview,
  error: captionError,
  flush: flushCaption
} = useCaptionForm(
  () => timelineEndpoint.value,
  () => captionCues.value
);
function applyCaption() {
  if (!captionForm.value) return true;
  if (pictureTimeline.conflict || timelineBusy.value || !pictureTimeline.draft)
    return false;
  if (flushCaption(updateCaptions)) return true;
  openCaptionEditor();
  return false;
}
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
const captionsEnabled = computed(
  () => pictureTimeline.draft?.captionsEnabled !== false
);
const captionTrack = computed(() =>
  captionsEnabled.value ? captionCues.value : []
);
const captionPlacementError = shallowRef('');
watch(timelineEndpoint, () => {
  captionPlacementError.value = '';
});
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
const zoom = shallowRef(1);
const timelineViewport = shallowRef<HTMLDivElement | null>(null);
const timelineRuler = shallowRef<HTMLInputElement | null>(null);
const draggingTimelineMedia = shallowRef(false);
const {
  dragging: pointerScrub,
  start: startScrub,
  cancel: cancelScrub
} = useTimelineDrag();
watch([storyboardScope, timelineEndpoint, mobileTool, zoom], cancelScrub);
const timelineToolbar = shallowRef<HTMLDivElement | null>(null);
const snap = shallowRef(true);
const snapTargets = computed(() => [
  ...(pictureTimeline.view
    ? pictureTimeline.positions.map(({ startFrame }) => startFrame)
    : cuts.value.map((cut) => Math.round(previewTime(cut.startSecond) * fps))),
  ...(pictureTimeline.draft?.markers.map((marker) => marker.frame) ?? []),
  TOTAL_FRAMES
]);
const exporting = shallowRef(false);
const exportReview = shallowRef<InstanceType<typeof StudioExportReview>>();
function reviewExport() {
  if (
    timelineBusy.value ||
    !audioEditor.ready ||
    pictureTimeline.loading ||
    !applyCaption()
  )
    return;
  stopPlayback();
  exportReview.value?.show();
}
const savingTimeline = shallowRef(false);
const historyTrack = shallowRef<'picture' | 'audio'>('picture');
watch(
  () => audioEditor.ready && !pictureTimeline.loading,
  (ready) => {
    if (ready && audioEditor.dirty && !pictureTimeline.dirty)
      historyTrack.value = 'audio';
  }
);
const timelineHistory = computed(() =>
  historyTrack.value === 'audio' && audioEditor.ready
    ? audioEditor
    : pictureTimeline
);
const canSavePicture = computed(
  () =>
    (pictureTimeline.dirty || captionChanged.value) && !pictureTimeline.conflict
);
const canSaveAudio = computed(() => audioEditor.dirty && !audioEditor.conflict);
const timelineBusy = computed(
  () =>
    exporting.value ||
    savingTimeline.value ||
    pictureTimeline.saving ||
    visualMedia.uploading ||
    Boolean(audioEditor.operation)
);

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
async function saveTimeline() {
  if (timelineBusy.value || !applyCaption()) return;
  const endpoint = timelineEndpoint.value;
  savingTimeline.value = true;
  try {
    if (canSavePicture.value && !(await pictureTimeline.persist())) return;
    if (endpoint === timelineEndpoint.value && canSaveAudio.value) {
      await audioEditor.commit();
    }
  } finally {
    savingTimeline.value = false;
  }
}

function selectVisual(clip: VisualClip) {
  historyTrack.value = 'picture';
  mediaTab.value = 'visual';
  if (!desktop.value) mobileTool.value = 'media';
  visualSelection.value = clip.id;
  seek(clip.startFrame / fps);
}

function updateVisual(clip: VisualClip) {
  if (timelineBusy.value || pictureTimeline.conflict) return;
  const asset = visualMedia.assets.find((item) => item.id === clip.assetId);
  if (!asset) return;
  const next = fitVisuals(visualClips.value, clip, asset);
  if (!next) {
    visualError.value =
      '다른 미디어와 겹치지 않도록 위치를 조정하고 영상과 원본 길이를 확인해 주세요. 배치는 8개까지 할 수 있어요.';
    return;
  }
  visualError.value = '';
  pictureTimeline.edit({ visuals: next });
  selectVisual(clip);
}

function placeVisualAsset(id: string, layer: VisualLayer, frame?: number) {
  const asset = visualMedia.assets.find((item) => item.id === id);
  if (!asset) return;
  const anchor = Math.min(TOTAL_FRAMES - 1, frame ?? audioFrame.value);
  const position =
    frame === undefined
      ? (pictureTimeline.positions.find(
          (item) => item.clip.id === selectedPicture.value
        ) ?? pictureAt(pictureTimeline.positions, anchor))
      : pictureAt(pictureTimeline.positions, anchor);
  const start =
    layer === 'REPLACEMENT' ? (position?.startFrame ?? anchor) : anchor;
  const duration =
    layer === 'REPLACEMENT' && position ? position.endFrame - start : fps * 3;
  updateVisual(placeVisual(asset, crypto.randomUUID(), layer, start, duration));
}

function dropVisual(event: DragEvent, layer: VisualLayer, frame: number) {
  draggingVisual.value = false;
  const data = event.dataTransfer;
  if (!data) return;
  const moving = data.types.includes(VISUAL_CLIP_DRAG);
  try {
    const payload: VisualDrag = JSON.parse(
      data.getData(moving ? VISUAL_CLIP_DRAG : VISUAL_ASSET_DRAG)
    );
    if (payload.scope !== timelineEndpoint.value) return;
    if (!moving) {
      placeVisualAsset(payload.id, layer, frame);
      return;
    }
    const clip = visualClips.value.find((item) => item.id === payload.id);
    if (!clip) return;
    const position = pictureAt(pictureTimeline.positions, frame);
    updateVisual({
      ...clip,
      layer,
      ...(layer === 'OVERLAY' && clip.layer !== 'OVERLAY'
        ? { corner: 'TOP_RIGHT' as const, size: 'MEDIUM' as const }
        : {}),
      startFrame:
        layer === 'REPLACEMENT' ? (position?.startFrame ?? frame) : frame
    });
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
  }
}

function removeVisual(id: string) {
  historyTrack.value = 'picture';
  pictureTimeline.edit({
    visuals: visualClips.value.filter((clip) => clip.id !== id)
  });
  visualSelection.value = null;
  visualError.value = '';
}

function updateCaptions(captions: CaptionCue[] | null) {
  historyTrack.value = 'picture';
  captionPlacementError.value = '';
  pictureTimeline.edit({ captions });
}

function toggleCaptions() {
  historyTrack.value = 'picture';
  captionPlacementError.value = '';
  const enabled = !captionsEnabled.value;
  pictureTimeline.edit({ captionsEnabled: enabled });
  if (enabled) captionVisible.value = true;
}

function startCaptionDrag(event: DragEvent, cue: CaptionCue) {
  if (
    timelineBusy.value ||
    pictureTimeline.conflict ||
    !event.dataTransfer ||
    !timelineEndpoint.value
  )
    return;
  const payload: CaptionDrag = {
    startFrame: cue.startFrame,
    scope: timelineEndpoint.value
  };
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(CAPTION_MEDIA_DRAG, JSON.stringify(payload));
}

function allowCaptionDrop(event: DragEvent) {
  if (
    !timelineBusy.value &&
    !pictureTimeline.conflict &&
    captionsEnabled.value &&
    event.dataTransfer?.types.includes(CAPTION_MEDIA_DRAG)
  ) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }
}

function dropCaption(event: DragEvent) {
  if (
    timelineBusy.value ||
    pictureTimeline.conflict ||
    !captionsEnabled.value ||
    !event.dataTransfer?.types.includes(CAPTION_MEDIA_DRAG)
  )
    return;
  event.preventDefault();
  const frame = visualDropFrame(event);
  if (frame === null) return;
  try {
    const payload: CaptionDrag = JSON.parse(
      event.dataTransfer.getData(CAPTION_MEDIA_DRAG)
    );
    if (payload.scope !== timelineEndpoint.value) return;
    const cue = captionTrack.value.find(
      (item) => item.startFrame === payload.startFrame
    );
    if (!cue) return;
    const startFrame = Math.min(
      frame,
      TOTAL_FRAMES - (cue.endFrame - cue.startFrame)
    );
    if (startFrame === cue.startFrame) return;
    const endFrame = startFrame + cue.endFrame - cue.startFrame;
    updateCaptions(
      normalizeCaptionTrack(
        captionTrack.value.map((item) =>
          item === cue ? { ...item, startFrame, endFrame } : item
        )
      )
    );
    seek(startFrame / fps);
  } catch (error) {
    if (!(error instanceof SyntaxError))
      captionPlacementError.value = (error as Error).message;
  }
}

watch(pictureSignature, () => {
  stopPlayback();
  chosenMedia.value = null;
  seek(time.value);
});
const displayDefault = computed(() => currentPreview.value === published.value);
const review = computed(
  () => props.view.status === 'REVIEW' || props.view.status === 'VIDEO_FAILED'
);
const audioRecoverable = computed(
  () => props.view.audioRecoverable ?? review.value
);
const preparing = computed(
  () =>
    props.view.status === 'SCRIPT_PENDING' ||
    (props.view.status === 'SCRIPT_FAILED' && props.generating)
);
const busy = computed(
  () =>
    !preparing.value &&
    (props.generating || props.view.status === 'VIDEO_PENDING')
);
const photoVideoPending = computed(
  () =>
    props.view.localMode &&
    busy.value &&
    (!complete.value || props.view.status === 'VIDEO_FAILED')
);
const assignedPhotos = computed(
  () => cuts.value.filter((cut) => cut.photo).length
);
const unreadablePhotos = computed(
  () => cuts.value.filter((cut, index) => cut.photo && !hasPhoto(index)).length
);
const readyPhotos = computed(
  () => cuts.value.filter((_, index) => hasPhoto(index)).length
);
const readyCards = computed(
  () =>
    cuts.value.filter(
      (cut, index) =>
        cut.photo?.url.startsWith('urn:hype:card:') && hasPhoto(index)
    ).length
);
const materials = computed(() => {
  const ai = cuts.value.filter(
    (cut, index) => cut.photo?.origin === 'AI' && hasPhoto(index)
  ).length;
  const uploads = cuts.value.filter(
    (cut, index) => cut.photo?.origin === 'UPLOAD' && hasPhoto(index)
  ).length;
  const actual = readyPhotos.value - readyCards.value - ai - uploads;
  const labels = [];
  if (actual > 0) labels.push(`실제 장소 사진 ${actual}장`);
  if (uploads > 0) labels.push(`내 사진 ${uploads}장`);
  if (ai > 0) labels.push(`AI 생성 이미지 ${ai}장`);
  if (readyCards.value > 0) labels.push(`글자 카드 ${readyCards.value}장`);
  return labels.join(' · ') || '사진 준비 전';
});
const unassignedPhotos = computed(
  () => cuts.value.length - assignedPhotos.value
);
const missing = computed(() => cuts.value.length - readyPhotos.value);
const preparationPercent = computed(() =>
  props.script
    ? Math.floor(((1 + readyPhotos.value) * 100) / (1 + cuts.value.length))
    : 0
);
const photoStage = computed(() => {
  if (!props.view.localMode || !preparing.value || !props.script) return '';
  if (props.view.errorCode === 'IMAGE_SUBMITTING') return 'AI 이미지 생성 중';
  if (props.view.errorCode === 'PHOTO_LOOKUP') return '실제 장소 사진 검색 중';
  return '';
});
const preparationLabel = computed(() => {
  if (!props.script)
    return props.view.creation?.scriptSource === 'openai'
      ? 'OpenAI 대본 작성 중'
      : '대본 준비';
  const count = `참조 이미지 ${readyPhotos.value}/${cuts.value.length}`;
  return photoStage.value ? `${photoStage.value} · ${count}` : count;
});
const photoRecovery = computed(() => {
  if (
    !props.view.localMode ||
    props.view.status !== 'REVIEW' ||
    !unassignedPhotos.value
  )
    return null;
  switch (props.view.errorCode) {
    case 'PHOTO_LOOKUP_FAILED':
      return {
        message:
          '실제 사진 검색에 문제가 생겼어요. 다시 검색하거나 내 사진을 올려 주세요.',
        retry: true
      };
    case 'PHOTO_UNVERIFIED':
      return {
        message:
          '등록되지 않은 장소가 있어요. 컷의 장소를 목록에서 선택하거나 내 사진을 올려 주세요.',
        retry: false
      };
    case 'IMAGE_NOT_CONFIGURED':
      return {
        message:
          '이 서버에서 OpenAI 이미지 생성이 설정되지 않았어요. 컷에 내 사진을 올릴 수 있어요.',
        retry: false
      };
    case 'IMAGE_REQUEST_FAILED':
      return {
        message:
          'OpenAI 이미지 생성 요청을 완료하지 못했어요. 다시 시도하거나 내 사진을 올려 주세요.',
        retry: true
      };
    case 'IMAGE_RESPONSE_UNCERTAIN':
      return {
        message:
          '이전 OpenAI 요청 결과를 확인할 수 없어요. 다시 시도하면 비용이 드는 새 요청이 전송될 수 있어요.',
        retry: true
      };
    case 'IMAGE_LIMIT_REACHED':
      return {
        message:
          '오늘 AI 이미지 준비 한도 20회를 모두 사용했어요. 내 사진을 올리거나 한국 시간 오전 9시 이후 다시 시도해 주세요.',
        retry: false
      };
    default:
      return null;
  }
});
const retryCards = computed(
  () =>
    props.view.localMode &&
    props.view.status === 'REVIEW' &&
    editable.value &&
    !preparing.value &&
    !draft.value &&
    !storyboardDirty.value &&
    Boolean(props.view.scriptRevision) &&
    unassignedPhotos.value === 0 &&
    cuts.value.some((cut) => cut.photo?.url.startsWith('urn:hype:card:'))
);
const unsupportedLocalPhotos = computed(
  () =>
    props.view.localPhotoVideo === false &&
    cuts.value.some((cut) => cut.photo?.origin)
);
const firstReadyPhoto = computed(() =>
  preparing.value && time.value === 0 && !hasPhoto(active.value)
    ? cuts.value.findIndex((_, index) => hasPhoto(index))
    : -1
);
const previewPhoto = computed(() =>
  firstReadyPhoto.value >= 0 ? firstReadyPhoto.value : active.value
);
const videoPlan = computed(() =>
  props.view.scriptEditable && missing.value > 0 ? null : props.view.videoPlan
);
const mediaSegments = computed(
  () =>
    displayedVersion.value?.segments ??
    (videoPlan.value?.provider === 'local-photo'
      ? undefined
      : videoPlan.value?.segments)
);
const segmentProgress = computed(() =>
  mediaSegments.value?.map((_, index) => {
    const version = displayedVersion.value;
    if (version) {
      if (version.replacedSegments.includes(index))
        return clipProgress.replaced;
      return version.legacy ? clipProgress.ready : clipProgress.unchanged;
    }
    if (
      viewingAttempt.value &&
      !renders.value?.replacedSegments.includes(index)
    )
      return clipProgress.unchanged;
    return clipProgressFor(props.view, index, busy.value && props.generating);
  })
);
const cutProgress = computed(() => {
  const progressByCut = new Map<number, ClipProgress>();
  if (photoVideoPending.value && !mediaSegments.value?.length) {
    cuts.value.forEach((_, index) => {
      progressByCut.set(index, clipProgress.composing);
    });
  }
  mediaSegments.value?.forEach(({ shots }, index) => {
    const progress = segmentProgress.value?.[index];
    if (!progress) return;
    for (const { cutIndex } of shots) {
      const current = progressByCut.get(cutIndex);
      // A cut spanning two requests stays pending until both requests finish.
      if (!current || progress.priority > current.priority) {
        progressByCut.set(cutIndex, progress);
      }
    }
  });
  return progressByCut;
});
const cannotGroup = computed(
  () =>
    !props.view.localMode &&
    props.view.scriptEditable &&
    missing.value === 0 &&
    props.view.videoPlan === null
);
const editable = computed(
  () => props.view.scriptEditable && !busy.value && !props.uploading
);
const mediaCards = computed(() => {
  const usedCovers = new Set<string>();
  return !showReferenceMedia.value && mediaSegments.value?.length
    ? mediaSegments.value.map((segment, index) => {
        const cutIndices = segment.shots.map((shot) => shot.cutIndex);
        const cover =
          cutIndices.find((cutIndex) => {
            const cut = cuts.value[cutIndex];
            return (
              cut.startSecond >= segment.startSecond &&
              cut.photo &&
              hasPhoto(cutIndex) &&
              !usedCovers.has(cut.photo.url)
            );
          }) ??
          cutIndices.find((cutIndex) => {
            const photo = cuts.value[cutIndex].photo;
            return photo && hasPhoto(cutIndex) && !usedCovers.has(photo.url);
          }) ??
          cutIndices.find(hasPhoto);
        const source = cover === undefined ? null : cuts.value[cover].photo;
        if (source) usedCovers.add(source.url);
        const firstCut = cutIndices[0] + 1;
        const lastCut = cutIndices[cutIndices.length - 1] + 1;
        return {
          start: segment.startSecond,
          end: segment.endSecond,
          title: `${props.view.status === 'REVIEW' ? '예정 클립' : '영상'} ${index + 1}`,
          detail:
            lastCut === firstCut
              ? `컷 ${firstCut}`
              : `컷 ${firstCut}–${lastCut}`,
          cover,
          photoMessage: cutIndices.some(
            (cutIndex) => cuts.value[cutIndex].photo
          )
            ? '사진 불러오기 실패'
            : '사용 가능한 사진 없음',
          progress: segmentProgress.value?.[index]
        };
      })
    : cuts.value.map((cut, index) => ({
        start: cut.startSecond,
        end: cut.endSecond,
        title: cut.title,
        detail: null,
        cover: hasPhoto(index) ? index : undefined,
        photoMessage: cut.photo
          ? '사진 불러오기 실패'
          : '사용 가능한 사진 없음',
        progress: cutProgress.value.get(index)
      }));
});
const activeMedia = computed(() => {
  const source = currentPicture.value;
  const seconds = source ? source.sourceFrame / fps : storyboardTime.value;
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
const redoPlan = computed(() => renders.value?.plan);
const canRedo = computed(() =>
  Boolean(
    redoPlan.value?.available &&
    displayDefault.value &&
    !busy.value &&
    !pictureTimeline.loading &&
    !pictureTimeline.saving &&
    !pictureTimeline.conflict &&
    !props.uploading &&
    !props.saving &&
    !props.recovering &&
    (props.view.status === 'COMPLETE' || props.view.status === 'VIDEO_FAILED')
  )
);
const selectedRedo = computed(() =>
  redoPlan.value?.clips.find((clip) => clip.index === selectedMedia.value)
);
const requestCount = computed(() =>
  redo.value?.choice === 'full'
    ? redoPlan.value?.fullRequests
    : redo.value?.choice.segments.length
);
const redoWork = computed(() =>
  redo.value?.choice === 'full'
    ? redoPlan.value?.fullWork
    : redo.value?.choice.work
);
const redoEstimate = computed(() =>
  providerEstimate(requestCount.value, redoPlan.value?.provider)
);
// Keep the approved workload fixed while the server marks individual clips ready.
// A reloaded page knows what remains, but not the original time of submission.
const runningEstimate = shallowRef<TimeEstimate>();
const generationElapsed = useGenerationTimer(() => busy.value);
watch(
  busy,
  (running) => {
    runningEstimate.value = !running
      ? undefined
      : photoVideoPending.value
        ? photoMovieEstimate(
            !props.view.uploadedAudio &&
              props.selection.audioMode === 'INSTRUMENTAL'
          )
        : redo.value
          ? redoEstimate.value
          : planEstimate(videoPlan.value);
  },
  { immediate: true }
);
const redoSelection = computed(() =>
  redo.value && redo.value.choice !== 'full'
    ? mediaCards.value[redo.value.choice.index]
    : undefined
);
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD'
});
const renderingIndices = computed(() =>
  attempt.value
    ? (renders.value?.replacedSegments ?? [])
    : (videoPlan.value?.segments.map((_, index) => index) ?? [])
);
const renderedClips = computed(
  () =>
    renderingIndices.value.filter(
      (index) => videoPlan.value?.segmentStatuses?.[index] === 'READY'
    ).length
);
async function confirmRedo() {
  const selection = redo.value;
  const count = requestCount.value;
  if (!selection || !count || !canRedo.value) return;
  if (pictureTimeline.dirty && !(await pictureTimeline.persist())) return;
  if (redo.value !== selection || !canRedo.value) return;
  const clipIndex =
    selection.choice === 'full' ? undefined : selection.choice.index;
  if (await props.onRedo(selection.requestId, clipIndex, count)) {
    preview.value = selection.requestId;
    chosenMedia.value = null;
    redo.value = null;
  }
}
function selectVersion(version: string) {
  if (savingTimeline.value) return;
  video.value?.pause();
  preview.value = version;
  props.onVersionPick?.(version);
  chosenMedia.value = null;
  redo.value = null;
}
function photoSrc(index: number) {
  const photo = cuts.value[index]?.photo;
  return (
    props.url +
    '/photos/' +
    index +
    '?v=' +
    encodeURIComponent(photo?.contentHash ?? photo?.url ?? '')
  );
}
function hasPhoto(index: number) {
  return (
    Boolean(cuts.value[index]?.photo) &&
    !failedPhotos.value.has(photoSrc(index))
  );
}
function markPhotoFailed(index: number) {
  const src = photoSrc(index);
  failedPhotos.value = failedPhotos.value.has(src)
    ? failedPhotos.value
    : new Set([...failedPhotos.value, src]);
}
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
    failedPhotos.value = new Set();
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
const generationPercent = computed(() => {
  const indices = renderingIndices.value;
  if (!indices.length) return 0;
  const plan = videoPlan.value;
  const total = indices.reduce(
    (sum, index) =>
      sum +
      (plan?.segmentProgress?.[index] ??
        (plan?.segmentStatuses?.[index] === 'READY' ? 100 : 0)),
    0
  );
  return Math.floor(total / indices.length);
});
const generatedMusic = computed(
  () => !props.view.uploadedAudio && props.selection.audioMode !== 'SILENT'
);
const lyrics = computed(
  () => props.selection.audioMode === 'VOCAL' && generatedMusic.value
);
const missingLyrics = computed(
  () =>
    Boolean(props.script) &&
    lyrics.value &&
    cuts.value.every((cut) => !cut.lyric?.trim())
);
const generationReview = shallowRef<InstanceType<
  typeof StudioGenerationReview
> | null>(null);
const scriptPanel = shallowRef<InstanceType<typeof StudioScript> | null>(null);
const storyboardLane = shallowRef<InstanceType<
  typeof StudioStoryboardLane
> | null>(null);
const generationRevision = computed(
  () => props.view.videoRevision ?? props.view.scriptRevision
);
const showVideoAction = computed(
  () =>
    !preparing.value &&
    !!props.script &&
    props.view.status !== 'SCRIPT_FAILED' &&
    (!complete.value || props.view.status === 'VIDEO_FAILED')
);
const compareVideoActions = computed(
  () => props.view.localMode && showVideoAction.value && !busy.value
);
const canGenerate = computed(
  () =>
    Boolean(generationRevision.value) &&
    editorReady.value &&
    !draft.value &&
    !storyboardDirty.value &&
    review.value &&
    (!props.view.scriptEditable || missing.value === 0) &&
    !cannotGroup.value &&
    !unsupportedLocalPhotos.value &&
    (props.view.localMode ||
      !missingLyrics.value ||
      Boolean(props.view.videoRevision)) &&
    !busy.value &&
    !props.uploading &&
    !props.saving &&
    !props.recovering
);
function showGenerationReview() {
  if (!canGenerate.value || !generationRevision.value) return;
  stopPlayback();
  generationReview.value?.open(generationRevision.value);
}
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
function approveGeneration(revision: string) {
  if (revision !== generationRevision.value) {
    notice.value = '영상 계획이 바뀌었어요. 새 계획을 확인해 주세요.';
  } else if (canGenerate.value) {
    props.onGenerate(revision);
  }
}
function changeVolume(percent: number) {
  volume.value = percent;
  if (percent > 0) lastAudibleVolume.value = percent;
}
watch(
  [
    video,
    volume,
    () => audioEditor.draft.keepOriginal,
    mappedLive,
    recordedSound
  ],
  ([player, percent, keepOriginal]) => {
    if (!player) return;
    player.volume = percent / 100;
    player.muted =
      (mappedLive.value && !recordedSound.value) ||
      !keepOriginal ||
      percent === 0;
  },
  { flush: 'post' }
);
function seek(seconds: number) {
  const next = Math.min(TOTAL_SECONDS, Math.max(0, seconds));
  time.value = next;
  const player = video.value;
  if (!player?.readyState) return;
  const mapped = mappedLive.value
    ? pictureAt(pictureTimeline.positions, frameAtTime(next))
    : null;
  const target = mapped
    ? (mapped.sourceFrame + 0.5) / fps
    : mediaSeekTime(next);
  if (player.currentTime !== target) {
    seekingPicture.value = true;
    player.currentTime = target;
  }
}
function stepFrames(frames: number) {
  stopPlayback();
  seek((audioFrame.value + frames) / fps);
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
function pictureSeekReady(event: Event) {
  const player = event.currentTarget as HTMLVideoElement;
  if (player.seeking || player.readyState < 2) return;
  seekingPicture.value = false;
  if (event.type === 'seeked') refreshTime(event);
}
function selectScriptCut(seconds: number) {
  chosenMedia.value = null;
  seekSource(seconds);
}
function seekSource(seconds: number) {
  const frame = Math.min(TOTAL_FRAMES - 1, Math.round(seconds * fps));
  const entry = pictureTimeline.positions.find(
    ({ clip }) => clip.sourceInFrame <= frame && frame < clip.sourceOutFrame
  );
  seek(
    entry
      ? (entry.startFrame + frame - entry.clip.sourceInFrame) / fps
      : previewTime(seconds)
  );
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
function dragAudioFromMedia(active: boolean) {
  draggingAudio.value = active;
  if (active) void revealAudioTrack(undefined, true);
}
async function setTimelineZoom(step: number) {
  zoom.value = Math.max(1, Math.min(4, zoom.value + step));
  await nextTick();
  const viewport = timelineViewport.value;
  if (!viewport) return;
  viewport.scrollLeft = Math.max(
    0,
    (audioFrame.value / TOTAL_FRAMES) * viewport.scrollWidth -
      viewport.clientWidth / 2
  );
}
function seekRuler(event: Event) {
  // Native range keyboard events must advance one frame even near a snap point.
  if (pointerScrub.value) return;
  stopPlayback();
  seek(
    Math.round((event.currentTarget as HTMLInputElement).valueAsNumber * fps) /
      fps
  );
}

function grabPlayhead(event: PointerEvent, handle: boolean) {
  const ruler = timelineRuler.value;
  if (!ruler) return;
  const bounds = ruler.getBoundingClientRect();
  const offset = handle
    ? event.clientX - bounds.left - (time.value / TOTAL_SECONDS) * bounds.width
    : 0;
  const move = (x: number) => {
    const frame = timelineFrameAt(
      x - offset,
      ruler.getBoundingClientRect(),
      snap.value ? snapTargets.value : []
    );
    if (frame !== null && frame / fps !== time.value) seek(frame / fps);
  };
  if (!startScrub(event, { move })) return;
  stopPlayback();
  ruler.focus({ preventScroll: true });
  if (!handle) move(event.clientX);
}

watch(
  audioFrame,
  (frame, previous) => {
    const viewport = timelineViewport.value;
    const track = viewport?.firstElementChild;
    if (
      !viewport ||
      !track ||
      viewport.scrollWidth <= viewport.clientWidth ||
      pointerScrub.value ||
      draggingAudio.value ||
      draggingVisual.value
    )
      return;
    const bounds = viewport.getBoundingClientRect();
    const lane = track.getBoundingClientRect();
    const x = lane.left + lane.width * (frame / TOTAL_FRAMES);
    if (x >= bounds.left + 8 && x <= bounds.right - 8) return;
    // Let users inspect another section by scrolling away during playback.
    const from = lane.left + lane.width * (previous / TOTAL_FRAMES);
    if (
      playing.value &&
      Math.abs(frame - previous) < fps / 2 &&
      (from < bounds.left || from > bounds.right)
    )
      return;
    viewport.scrollLeft += x - bounds.left - viewport.clientWidth * 0.3;
  },
  { flush: 'post' }
);

function refreshTime(event: Event) {
  const player = event.currentTarget as HTMLVideoElement;
  if (
    pointerScrub.value ||
    mappedLive.value ||
    player.currentSrc !== pictureUrl.value ||
    player.seeking ||
    (!player.paused && typeof player.requestVideoFrameCallback === 'function')
  )
    return;
  time.value = player.currentTime;
}
watch(
  [playing, video, joinLoop, mappedLive],
  ([running, player, range, mapped], _previous, onCleanup) => {
    if (mapped || !running || !player) return;
    const media = player;
    function repeat(at: number) {
      if (range && at >= range.end - 0.5 / fps && !media.seeking)
        seek(range.start);
    }
    if (typeof media.requestVideoFrameCallback === 'function') {
      let pending = 0;
      function check(_now: number, metadata: VideoFrameCallbackMetadata) {
        if (!playing.value || joinLoop.value !== range || media !== video.value)
          return;
        if (
          !media.seeking &&
          !mappedLive.value &&
          media.currentSrc === pictureUrl.value
        )
          time.value = frameAtTime(metadata.mediaTime) / fps;
        repeat(metadata.mediaTime);
        pending = media.requestVideoFrameCallback(check);
      }
      pending = media.requestVideoFrameCallback(check);
      onCleanup(() => media.cancelVideoFrameCallback(pending));
    } else if (range) {
      const check = () => repeat(media.currentTime);
      media.addEventListener('timeupdate', check);
      onCleanup(() => media.removeEventListener('timeupdate', check));
    }
  }
);

function metadataLoaded() {
  seek(time.value);
}
function timelineThumbnail(index: number) {
  const still = pictureTimeline.view ? sourceStill(index) : undefined;
  if (still) return still;
  return hasPhoto(index) ? photoSrc(index) : undefined;
}
function timelineFrame(frame: number) {
  return props.url + '/timeline/frames/' + frame + versionQuery.value;
}
function downloadCaptions() {
  if (!applyCaption() || !captionTrack.value.length) return;
  const captions = captionsFile(captionTrack.value);
  const url = URL.createObjectURL(new Blob([captions], { type: 'text/vtt' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = captionFileName(
    props.script?.title ?? '',
    effectiveVersion.value
  );
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function downloadEdit(
  burnCaptions: boolean,
  bundle: boolean,
  resolution: ExportResolution
) {
  if (timelineBusy.value || !audioEditor.ready || pictureTimeline.loading)
    return;
  if (!applyCaption()) return;
  exporting.value = true;
  const source = timelineEndpoint.value;
  const version = effectiveVersion.value ?? null;
  try {
    const picture = pictureTimeline.draft
      ? await pictureTimeline.persist()
      : null;
    if (
      source !== timelineEndpoint.value ||
      (pictureTimeline.draft && !picture)
    )
      return;
    const saved = await audioEditor.commit({
      version,
      burnCaptions,
      resolution,
      bundle,
      timelineRevision: picture?.revision
    });
    if (saved) exportReview.value?.close();
  } finally {
    exporting.value = false;
  }
}
function stopPlayback() {
  joinLoop.value = null;
  video.value?.pause();
  cancelAnimationFrame(previewFrame);
  previewFrame = 0;
  playing.value = false;
}
function togglePlayback() {
  if (playing.value) stopPlayback();
  else void startPlayback();
}
function reviewJoin(frame: number) {
  const stop = joinLoop.value?.frame === frame;
  stopPlayback();
  if (stop) return;
  const start = Math.max(0, frame - fps / 2) / fps;
  const end = Math.min(TOTAL_FRAMES, frame + fps / 2) / fps;
  joinLoop.value = { frame, start, end };
  seek(start);
  void startPlayback();
}
async function inspectPicture() {
  stopPlayback();
  if (preparingPicture.value) {
    cancelPreview();
    return;
  }
  const source = await preparePicture();
  if (!source) return;
  await nextTick();
  if (video.value && pictureUrl.value === source) video.value.load();
}
function startPlayback() {
  const player = video.value;
  if (time.value >= TOTAL_SECONDS) seek(0);
  if (player) {
    if (mappedLive.value) playing.value = true;
    else void player.play().catch(() => (playing.value = false));
    return;
  }
  playing.value = true;
  let last = performance.now();
  function advance(now: number) {
    const next = Math.min(TOTAL_SECONDS, time.value + (now - last) / 1000);
    time.value = next;
    last = now;
    if (next === TOTAL_SECONDS) stopPlayback();
    else previewFrame = requestAnimationFrame(advance);
  }
  previewFrame = requestAnimationFrame(advance);
}
watch(video, (player) => {
  if (player && previewFrame) {
    cancelAnimationFrame(previewFrame);
    previewFrame = 0;
    playing.value = false;
  }
});
const mediaItems = computed(() =>
  mediaCards.value.map((card, index) => {
    const hasRenderedClip =
      Boolean(mediaSegments.value?.[index]) &&
      !showReferenceMedia.value &&
      (displayedVersion.value ||
        (viewingAttempt.value &&
          videoPlan.value?.segmentStatuses?.[index] === 'READY') ||
        (!attempt.value && props.view.status === 'COMPLETE'));
    const thumbnail = hasRenderedClip
      ? props.url +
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
      (storyboardAvailable.value &&
        !busy.value &&
        !props.saving &&
        !props.uploading &&
        !draft.value &&
        (card.cover !== undefined ||
          (!showReferenceMedia.value &&
            Boolean(mediaSegments.value?.[index]))));
    return { card, index, hasRenderedClip, thumbnail, photoOrigin, canDrag };
  })
);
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
      scope: storyboardScope.value,
      indices
    };
    data.setData(STORYBOARD_MEDIA_DRAG, JSON.stringify(payload));
  }
  data.effectAllowed = 'move';
}
const timelineSegments = computed(() =>
  (videoPlan.value?.segments ?? []).map((segment, index) => {
    const fromCut = segment.shots[0].cutIndex + 1;
    const toCut = segment.shots[segment.shots.length - 1].cutIndex + 1;
    const cutRange =
      fromCut === toCut ? `컷 ${fromCut}` : `컷 ${fromCut}–${toCut}`;
    const label = `요청 ${index + 1} · ${segment.renderSeconds}초 · ${cutRange}`;
    return { segment, index, fromCut, toCut, cutRange, label };
  })
);
const newRequestId = () => crypto.randomUUID();
function keepFileDropInWorkspace(event: DragEvent) {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
}
function uploadVisuals(files: File[]) {
  visualError.value = '';
  return visualMedia.upload(files);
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
        ><div
          class="flex shrink-0 flex-wrap items-center justify-between gap-x-1 px-4"
        >
          <h2 class="flex h-11 items-center gap-2 text-xs font-semibold">
            <FolderOpen :size="15" /> 미디어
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
              버전 {{ index + 1
              }}{{ version.id === published ? ' · 기본' : '' }}
            </option>
            <option
              v-if="
                attempt && !versions.some((version) => version.id === attempt)
              "
              :value="attempt"
            >
              새 버전{{
                view.status === 'VIDEO_PENDING' ? ' · 진행 중' : ' · 보류'
              }}
            </option>
          </select>
        </div>
        <div
          v-if="
            audioEditor.available ||
            pictureTimeline.view ||
            referenceMediaAvailable
          "
          role="group"
          aria-label="미디어 종류"
          class="mb-2 flex shrink-0 flex-wrap gap-x-1 border-b border-(--edit-separator) px-2 text-xs whitespace-nowrap"
        >
          <button
            type="button"
            :aria-pressed="mediaTab === 'video'"
            @click="
              mediaTab = 'video';
              historyTrack = 'picture';
            "
            class="min-h-8 cursor-pointer border-b-2 border-transparent px-1 aria-pressed:border-(--edit-accent) focus-visible:outline-(--edit-accent)"
          >
            영상
          </button>
          <button
            v-if="pictureTimeline.view || referenceMediaAvailable"
            type="button"
            :aria-pressed="mediaTab === 'cut'"
            @click="
              mediaTab = 'cut';
              historyTrack = 'picture';
            "
            class="min-h-8 cursor-pointer border-b-2 border-transparent px-1 aria-pressed:border-(--edit-accent) focus-visible:outline-(--edit-accent)"
          >
            {{ storyboardAvailable ? '사진' : '컷' }}
          </button>
          <button
            v-if="audioEditor.available"
            type="button"
            :aria-pressed="mediaTab === 'audio'"
            @click="
              () => {
                mediaTab = 'audio';
                historyTrack = 'audio';
                void revealAudioTrack();
              }
            "
            class="min-h-8 cursor-pointer border-b-2 border-transparent px-1 aria-pressed:border-(--edit-accent) focus-visible:outline-(--edit-accent)"
          >
            음악
          </button>
          <button
            v-if="captionTools"
            type="button"
            :aria-pressed="mediaTab === 'caption'"
            @click="openCaptionEditor"
            class="min-h-8 cursor-pointer border-b-2 border-transparent px-1 aria-pressed:border-(--edit-accent) focus-visible:outline-(--edit-accent)"
          >
            자막 편집<span
              v-if="captionChanged"
              aria-hidden="true"
              class="ml-1 text-pink-300"
              >●</span
            >
          </button>
          <button
            v-if="pictureTimeline.view"
            type="button"
            :aria-pressed="mediaTab === 'visual'"
            @click="
              mediaTab = 'visual';
              historyTrack = 'picture';
            "
            class="min-h-8 cursor-pointer border-b-2 border-transparent px-1 aria-pressed:border-(--edit-accent) focus-visible:outline-(--edit-accent)"
          >
            내 미디어
          </button>
        </div>
        <div
          v-if="!desktop && mobileTool === 'audio'"
          data-mobile-music
          class="mx-3 mb-3 max-h-[54%] shrink-0 overflow-auto border-b border-white/10 pb-2"
        >
          <p class="text-sm text-zinc-300">
            {{ originalLabel ?? '원본 무음' }}
            · 추가 음악
            {{
              audioEditor.draft.clips.filter((c) => !c.muted && c.volume > 0)
                .length
            }}개
          </p>
          <div ref="mobileMusic" />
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
              if (!desktop) mobileTool = 'audio';
              historyTrack = 'audio';
              void revealAudioTrack(id);
            }
          "
        />
        <StudioScriptCaptions
          v-else-if="mediaTab === 'caption' && scriptCaptions"
          :cuts="cuts"
          :order="storyboardOrder"
          :active="active"
          :draft="draft"
          :reordered="storyboardDirty"
          :disabled="saving || !editable || !!conflicts.length"
          @edit="editScriptCaption"
        />
        <StudioCaptionMedia
          v-else-if="mediaTab === 'caption' && pictureTimeline.view"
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
          v-else-if="
            mediaTab === 'visual' && visualEndpoint && timelineEndpoint
          "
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
        <StudioPictureMedia
          v-else-if="showPictureMedia"
          :timeline="pictureTimeline"
          :thumbnail="timelineThumbnail"
          :selected="selectedPicture"
          :scope="timelineEndpoint ?? ''"
          :busy="timelineBusy || pictureTimeline.conflict"
          @select="
            (id, frame) => {
              selectedPicture = id;
              historyTrack = 'picture';
              seek(frame / fps);
            }
          "
        />
        <ul
          v-else
          :aria-label="
            !showReferenceMedia && mediaSegments?.length
              ? '영상 클립'
              : busy
                ? '컷별 미디어'
                : '참조 사진'
          "
          class="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pb-3"
        >
          <template v-if="preparing && !script"
            ><li
              v-for="(_, index) in Array.from({ length: 3 })"
              :key="index"
              aria-hidden="true"
              class="space-y-2"
            >
              <div
                class="grid aspect-video place-items-center rounded-md border border-(--edit-separator) bg-black/20"
              >
                <LoaderCircle
                  :size="17"
                  class="animate-spin text-(--edit-secondary) motion-reduce:animate-none"
                />
              </div>
              <div class="h-2 w-2/3 rounded-sm bg-white/10" /></li
          ></template>
          <li
            v-for="{
              card,
              index,
              hasRenderedClip,
              thumbnail,
              photoOrigin,
              canDrag
            } in mediaItems"
            :key="card.start"
          >
            <button
              type="button"
              :aria-pressed="selectedMedia === index"
              :draggable="canDrag"
              @dragstart="dragVisualMedia($event, index)"
              @click="
                () => {
                  chosenMedia = index;
                  redo = null;
                  seekSource(card.start);
                }
              "
              class="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-(--edit-accent) [&[draggable=true]]:cursor-grab"
            >
              <div
                :class="`relative grid aspect-video place-items-center overflow-hidden rounded-md border ${selectedMedia === index ? 'border-(--edit-accent)' : 'border-(--edit-separator)'}`"
              >
                <img
                  v-if="thumbnail && !failedThumbnails.has(thumbnail)"
                  alt=""
                  draggable="false"
                  loading="lazy"
                  class="h-full w-full object-contain"
                  :src="thumbnail"
                  @error="
                    () =>
                      (failedThumbnails = new Set(failedThumbnails).add(
                        thumbnail
                      ))
                  "
                /><template v-else
                  ><img
                    v-if="card.cover !== undefined"
                    alt=""
                    draggable="false"
                    class="h-full w-full object-contain"
                    :src="photoSrc(card.cover)"
                    @error="
                      () => {
                        if (card.cover !== undefined)
                          markPhotoFailed(card.cover);
                      }
                    "
                  /><template v-else
                    ><LoaderCircle
                      v-if="preparing"
                      :size="17"
                      :aria-label="photoStage || undefined"
                      :aria-hidden="photoStage ? undefined : true"
                      class="animate-spin text-(--edit-secondary) motion-reduce:animate-none"
                    /><span
                      v-else
                      class="flex flex-col items-center gap-1 text-[10px] text-(--edit-secondary)"
                      ><Film :size="18" aria-hidden="true" />{{
                        card.photoMessage
                      }}</span
                    ></template
                  ></template
                ><StudioClipProgress :progress="card.progress" />
                <div
                  class="pointer-events-none absolute inset-x-1 bottom-1 flex min-w-0 items-end gap-1"
                >
                  <span
                    v-if="photoOrigin"
                    :title="
                      photoOrigin === 'AI' ? 'AI 이미지 참조' : '내 사진 참조'
                    "
                    class="min-w-0 truncate rounded-sm bg-black/80 px-1 py-0.5 text-[10px] text-white sm:px-1.5"
                  >
                    <span class="sm:hidden">{{
                      photoOrigin === 'AI' ? 'AI' : '내 사진'
                    }}</span>
                    <span class="hidden sm:inline">{{
                      photoOrigin === 'AI' ? 'AI 이미지 참조' : '내 사진 참조'
                    }}</span>
                  </span>
                  <span
                    class="ml-auto shrink-0 px-1 text-[10px] text-white text-shadow-md text-shadow-black"
                    >{{ timecode(card.end - card.start) }}</span
                  >
                </div>
              </div>
              <span class="mt-2 flex items-center gap-2 text-xs"
                ><component
                  :is="hasRenderedClip ? Film : ImageIcon"
                  :size="13"
                  class="shrink-0"
                  aria-hidden="true"
                /><span class="truncate" :title="card.title">{{
                  card.title
                }}</span
                ><span
                  v-if="card.detail"
                  class="ml-auto shrink-0 text-[10px] text-(--edit-secondary)"
                  >{{ card.detail }}</span
                ></span
              >
            </button>
          </li>
        </ul>
        <div
          v-if="renders && mediaTab === 'video'"
          class="shrink-0 space-y-2 border-t border-(--edit-separator) px-3 py-2 text-xs"
        >
          <output v-if="viewingAttempt" class="block text-(--edit-secondary)">{{
            view.status === 'VIDEO_PENDING'
              ? '새 클립을 준비하고 있어요. 뷰어에서는 기본 영상을 재생해요.'
              : '새 버전 생성이 보류됐어요. 기본 영상은 계속 재생할 수 있어요.'
          }}</output><button
            v-if="displayedVersion && !displayDefault"
            :class="`${action} whitespace-nowrap`"
            type="button"
            aria-label="이 버전을 기본으로"
            :disabled="generating"
            @click="
              () => displayedVersion && onPublishVersion(displayedVersion.id)
            "
          >
            <span class="sm:hidden">기본으로</span>
            <span class="hidden sm:inline">이 버전을 기본으로</span></button
          ><template
            v-if="
              displayDefault &&
              redoPlan &&
              (view.status === 'COMPLETE' || view.status === 'VIDEO_FAILED')
            "
            ><div v-if="redo" class="space-y-2" aria-label="다시 만들기 범위">
              <p>
                {{
                  redo.choice === 'full'
                    ? '전체 영상'
                    : `컷 ${redo.choice.cuts.map((index) => index + 1).join(', ')}`
                }}
                · {{ requestCount }}건 요청
                <span v-if="redoWork"
                  >· 요청 영상 길이 {{ redoWork.seconds }}초</span
                >
              </p>
              <GenerationTime :estimate="redoEstimate" />
              <p
                v-if="
                  redoSelection &&
                  redoWork &&
                  redoWork.seconds > redoSelection.end - redoSelection.start
                "
                class="text-(--edit-secondary)"
              >
                선택한 클립 {{ redoSelection.end - redoSelection.start }}초와
                연결 구간을 함께 다시 만들어요.
              </p>
              <p
                v-if="redoWork?.estimatedUsd != null"
                class="text-(--edit-secondary)"
              >
                영상 예상 정가 {{ usd.format(redoWork.estimatedUsd) }}
              </p>
              <p class="break-words text-(--edit-secondary)">
                {{ videoProviderName(redoPlan.provider) }}
              </p>
              <div class="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  class="cursor-pointer px-2 py-1 text-(--edit-secondary)"
                  @click="() => (redo = null)"
                  :disabled="generating"
                >
                  취소</button
                ><button
                  type="button"
                  :class="action"
                  :disabled="!canRedo || !requestCount"
                  @click="confirmRedo"
                >
                  새 버전 만들기
                </button>
              </div>
            </div>
            <template v-else
              ><button
                type="button"
                :class="`${action} w-full`"
                :disabled="!canRedo || !selectedRedo"
                @click="
                  () =>
                    selectedRedo &&
                    (redo = {
                      choice: selectedRedo,
                      requestId: newRequestId()
                    })
                "
              >
                <RotateCcw :size="13" aria-hidden="true" /> 선택 클립 다시
                만들기
              </button>
              <p v-if="!redoPlan.available" class="text-(--edit-secondary)">
                영상 생성 서비스에 연결되면 다시 만들 수 있어요.
              </p>
              <template v-else
                ><p
                  v-if="canRedo && !selectedRedo"
                  class="text-(--edit-secondary)"
                >
                  이 클립의 기존 영상과 현재 모델을 함께 사용할 수 없어요.
                </p></template
              ><button
                type="button"
                class="cursor-pointer px-1 py-1 text-(--edit-secondary) underline-offset-4 hover:underline disabled:opacity-45"
                :disabled="!canRedo || !redoPlan.fullRequests"
                @click="
                  () =>
                    (redo = {
                      choice: 'full',
                      requestId: newRequestId()
                    })
                "
              >
                전체 다시 만들기
              </button></template
            ></template
          >
        </div></Cell
      ><Gridline
        type="column"
        :column="1"
        :rowSpan="1"
        :class="columnHandle"
        label="미디어 너비"
      /><Cell data-pane="script" :column="1" :row="0" :class="panel"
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
                  failedPhotos = new Set();
                  notice = '컷의 사진을 저장했어요.';
                }
                return saved;
              }
            "
            :onUploadPhoto="
              view.localPhotoVideo === undefined
                ? undefined
                : async (index, file, revision) => {
                    const message = await onUploadPhoto(index, file, revision);
                    if (message === null) {
                      failedPhotos = new Set();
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
        <div
          data-script-footer
          class="max-h-[55%] shrink-0 space-y-2 overflow-y-auto overscroll-contain px-3"
          :class="
            complete && !desktop
              ? ''
              : 'border-t border-(--edit-separator) py-2'
          "
        >
          <div
            v-if="preparing || (review && missing > 0)"
            class="space-y-1.5 py-1.5"
          >
            <div
              class="flex items-center justify-between gap-2 text-xs text-(--edit-secondary)"
            >
              <span class="inline-flex items-center gap-2"
                ><LoaderCircle
                  v-if="preparing"
                  :size="13"
                  class="shrink-0 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />{{ preparationLabel }}</span
              ><span class="font-medium tabular-nums text-[CanvasText]"
                >{{ preparationPercent }}%</span
              >
            </div>
            <progress
              aria-label="대본과 사진 준비"
              :max="100"
              :value="preparationPercent"
              :aria-valuetext="`${preparationLabel}, ${preparationPercent}%`"
              class="block h-1 w-full appearance-none overflow-hidden rounded-full bg-white/10 [&::-moz-progress-bar]:bg-(--edit-accent) [&::-webkit-progress-bar]:bg-white/10 [&::-webkit-progress-value]:bg-(--edit-accent) motion-safe:[&::-webkit-progress-value]:transition-[width]"
            />
          </div>
          <p
            v-if="view.status === 'SCRIPT_FAILED' && !generating && !error"
            role="alert"
            class="text-xs text-red-300"
          >
            {{
              view.errorCode === 'SCRIPT_RESPONSE_UNCERTAIN'
                ? '이전 대본 요청의 결과를 확인할 수 없어요. 다시 시도하면 새 요청이 전송돼요.'
                : '대본을 만들지 못했어요.'
            }}
          </p>
          <output
            v-if="saving && !draft"
            class="block text-xs text-(--edit-secondary)"
            >변경 사항 저장 중…</output
          ><template v-else
            ><div
              v-if="unassignedPhotos > 0 && editable && !preparing"
              class="flex flex-wrap items-baseline justify-between gap-1 text-xs"
            >
              <output
                >참조 이미지가 필요한 컷
                <span>{{ unassignedPhotos }}</span>개</output
              ><button
                v-if="!draft && !storyboardDirty && script"
                type="button"
                :disabled="photoRecovery?.retry === false"
                class="cursor-pointer text-(--edit-accent) underline underline-offset-4 disabled:cursor-default disabled:opacity-50"
                @click="
                  !view.localMode &&
                  view.localPhotoVideo === undefined &&
                  script
                    ? saveCurrentScript(script)
                    : onRetryPhotos()
                "
              >
                이미지 다시 준비
              </button>
              <p
                v-if="photoRecovery"
                role="status"
                class="w-full text-(--edit-secondary)"
              >
                {{ photoRecovery.message }}
              </p>
              <p
                v-if="
                  view.localMode &&
                  photoRecovery?.retry !== false &&
                  view.errorCode !== 'IMAGE_RESPONSE_UNCERTAIN'
                "
                class="w-full text-(--edit-secondary)"
              >
                실제 사진을 찾지 못하면 OpenAI 생성 비용이 발생할 수 있어요.
              </p>
            </div>
            <div
              v-else-if="retryCards"
              class="flex flex-wrap items-baseline justify-between gap-1 text-xs"
            >
              <p class="text-(--edit-secondary)">
                실제 사진을 찾지 못하면 OpenAI 생성 비용이 발생할 수 있어요.
              </p>
              <button
                type="button"
                class="cursor-pointer text-(--edit-accent) underline underline-offset-4"
                @click="onRetryPhotos(true)"
              >
                글자 카드 대신 사진 찾기
              </button>
            </div>
            <template v-else
              ><div
                v-if="!preparing && unreadablePhotos > 0"
                class="flex flex-wrap items-baseline justify-between gap-1 text-xs"
              >
                <output>사진을 불러오지 못한 컷 {{ unreadablePhotos }}개</output
                ><button
                  type="button"
                  class="cursor-pointer text-(--edit-accent) underline underline-offset-4"
                  @click="() => (failedPhotos = new Set())"
                >
                  사진 다시 불러오기
                </button>
              </div>
              <template v-else
                ><output
                  v-if="notice"
                  class="block text-xs text-(--edit-secondary)"
                  >{{ notice }}</output
                ></template
              ></template
            ></template
          >
          <p
            v-if="
              !view.localMode &&
              missingLyrics &&
              editable &&
              !draft &&
              view.videoRevision
            "
            class="text-xs text-(--edit-secondary)"
          >
            가사를 비우면 허밍이 들어간 노래로 만들어요.
          </p>
          <p
            v-if="draft"
            :id="editHintId"
            class="text-xs text-(--edit-secondary)"
          >
            대본을 저장하거나 수정을 취소한 뒤 영상을 만들 수 있어요.
          </p>
          <p v-if="cannotGroup" class="text-xs text-(--edit-secondary)">
            현재 영상 모델의 한도 안에서 컷을 묶을 수 없어요.
          </p>
          <p
            v-if="unsupportedLocalPhotos && editable"
            class="text-xs text-(--edit-secondary)"
          >
            이 서버에서는 AI 이미지와 업로드 사진을 영상 모델에 전달할 수
            없어요. 공개 HTTPS 이미지 경로가 필요해요.
          </p>
          <p
            v-if="
              !view.localMode && !!videoPlan?.continuityBreaks?.length && review
            "
            class="text-xs text-(--edit-secondary)"
          >
            {{ videoPlan.continuityBreaks.map(timecode).join(' · ') }}에서 영상
            요청이 나뉘어요.
          </p>
          <GenerationTime
            v-if="busy && runningEstimate && view.errorCode !== 'QUEUE_FULL'"
            :estimate="runningEstimate"
            :label="
              photoVideoPending ? '전체 합성 예상 시간' : '남은 구간 예상 시간'
            "
            :elapsed="generationElapsed"
          />
          <output
            v-if="photoVideoPending"
            class="block text-sm text-[#8bc7ff]"
            >{{
              generatedMusic
                ? '이 PC에서 연주곡과 FHD 영상을 만들고 있어요…'
                : '이 PC에서 사진을 FHD 영상으로 합치고 있어요…'
            }}</output
          >
          <output v-else-if="busy" class="block text-xs text-(--edit-secondary)"
            ><span
              v-if="renderingIndices.length > 0"
              class="mb-1 block tabular-nums"
              >{{ attempt ? '새 클립' : '영상' }} {{ renderedClips }} /{{ ' '
              }}{{ renderingIndices.length }} 완료 ·
              {{ generationPercent }}%</span
            ><progress
              v-if="renderingIndices.length > 0"
              :value="generationPercent"
              max="100"
              aria-label="영상 클립 진행률"
              class="mb-1 block h-1 w-full accent-(--edit-accent)"
            />{{
              view.errorCode === 'QUEUE_FULL'
                ? videoPlan &&
                  videoPlan.readySegments === videoPlan.segments.length
                  ? '음악 모델 대기열이 가득 찼어요. 자리가 나면 이어서 요청해요.'
                  : '영상 모델 대기열이 가득 찼어요. 자리가 나면 이어서 요청해요.'
                : view.totalAssets > 0 && view.readyAssets >= view.totalAssets
                  ? '영상 파일을 합치는 중이에요.'
                  : view.errorCode === 'RESULT_RETRY'
                    ? '접수된 작업의 결과 확인을 다시 시도하고 있어요.'
                    : videoPlan?.segmentStatuses?.includes('SUBMITTED')
                      ? '영상 모델에서 생성 결과를 기다리는 중이에요.'
                      : view.totalAssets > 0 &&
                          videoPlan &&
                          videoPlan.readySegments === videoPlan.segments.length
                        ? '음악을 생성하는 중이에요.'
                        : view.status === 'VIDEO_PENDING'
                          ? '생성 요청을 접수했어요. 영상 모델에 전달할 차례를 기다리고 있어요.'
                          : '영상 생성 요청을 보내는 중이에요.'
            }}</output
          >
          <p
            v-if="
              error ||
              (!draft && saveError) ||
              (!view.localMode && view.status === 'VIDEO_FAILED') ||
              view.status === 'VIDEO_UNCERTAIN'
            "
            role="alert"
            class="text-xs text-red-300"
          >
            {{
              error ||
              (!draft && saveError) ||
              (view.status === 'VIDEO_UNCERTAIN'
                ? '외부 모델의 접수 여부를 확인할 수 없어요.'
                : view.errorCode === 'MUSIC_FAILED'
                  ? '음악 생성을 완료하지 못했어요. 무음이나 MP3를 선택해 이어서 만들 수 있어요.'
                  : view.errorCode === 'VIDEO_QUOTA_EXHAUSTED'
                    ? '무료 영상 할당량을 다 썼어요. 완성된 클립은 저장되어 있어요.'
                    : '영상 생성을 완료하지 못했어요.')
            }}
          </p>
          <details
            v-if="
              view.status === 'VIDEO_UNCERTAIN' &&
              view.videoRevision &&
              !audioRecoverable
            "
            class="text-xs text-(--edit-secondary)"
          >
            <summary class="cursor-pointer">외부 요청 확인</summary>
            <p class="mt-1">
              제공자 작업 내역에서 해당 요청이 접수되지 않았음을 확인한 경우에만
              선택해 주세요.
            </p>
            <button
              type="button"
              class="mt-2 min-h-8 cursor-pointer text-(--edit-accent) underline underline-offset-4"
              :disabled="recovering"
              @click="onRecover"
            >
              미접수 확인
            </button>
          </details>
          <p
            v-if="
              view.localMode && review && script && !draft && !busy && !notice
            "
            class="text-[13px] leading-relaxed text-(--edit-secondary)"
          >
            <span
              v-if="view.status === 'VIDEO_FAILED'"
              class="mb-1 block text-[#8bc7ff]"
            >
              {{
                view.errorCode === 'LOCAL_COMPOSE_FAILED'
                  ? '영상을 합치지 못했어요. 사진과 음원, 저장 공간을 확인한 뒤 다시 시도해 주세요.'
                  : view.errorCode === 'MUSIC_FAILED'
                    ? '연주곡을 만들지 못했어요. 메모리를 확인하거나 무음 또는 내 MP3로 바꿔 주세요.'
                    : '이전 생성이 중단됐어요. 저장된 사진을 사용해 이 PC에서 이어서 만들 수 있어요.'
              }}
            </span>
            <span v-if="view.creation?.scriptSource === 'openai'"
              >OpenAI 대본 ·
            </span>
            {{ materials }} · 30초 ·
            {{
              view.uploadedAudio
                ? '내 MP3'
                : generatedMusic
                  ? 'AI 연주곡 생성 예정'
                  : '원본 무음'
            }}<span v-if="audioEditor.draft.clips.length">
              · 음악 트랙은 편집본에 포함돼요.</span
            ><span v-if="readyCards && editable" class="block"
              >이전 글자 카드는 사진 후보에서 교체하거나 내 사진을 올릴 수
              있어요.</span
            >
          </p>
          <div class="flex flex-wrap justify-end gap-2">
            <template v-if="view.status === 'SCRIPT_FAILED' && !preparing">
              <p
                v-if="view.localMode && view.creation?.openAiScript === false"
                role="alert"
                class="text-sm text-amber-200"
              >
                대본 작성 서비스에 연결할 수 없어요. 연결 후 새로고침해 주세요.
              </p>
              <button
                v-else
                :class="action"
                type="button"
                @click="onRetryScript()"
              >
                대본 다시 시도
              </button>
            </template>
            <p
              v-if="view.localMode && view.canGenerateShots && !displayDefault"
              class="text-xs leading-relaxed text-(--edit-secondary)"
            >
              이 버전에 AI 효과를 적용하려면 먼저 기본으로 설정해 주세요.
            </p>
            <StudioVideoAction
              v-if="compareVideoActions"
              mode="photos"
              :score="generatedMusic"
              :retry="view.status === 'VIDEO_FAILED'"
              :hint="draft ? editHintId : undefined"
              :disabled="!canGenerate"
              @click="showGenerationReview"
            />
            <VideoGeneration
              v-if="
                view.localMode &&
                displayDefault &&
                view.scriptRevision &&
                script &&
                (view.canGenerateShots ?? (review || view.canCopyStoryboard))
              "
              :key="url + (view.generationRevision ?? view.scriptRevision)"
              :compare="!!compareVideoActions"
              :score="generatedMusic && !complete"
              @version-ready="versionReady"
              :endpoint="url"
              :revision="view.generationRevision ?? view.scriptRevision"
              :photo-source="photoSrc"
              :mobile-jobs="mobileJobs"
              :original="complete ? url + '/video' + versionQuery : undefined"
              :cuts="cuts"
              :disabled="
                !!draft ||
                storyboardDirty ||
                busy ||
                saving ||
                uploading ||
                preparing
              "
              @pause="stopPlayback"
            />
            <Teleport
              :to="mobileExports ?? 'body'"
              :disabled="desktop || !mobileExports"
            >
              <button
                v-if="
                  complete && (timelineEndpoint || audioEditor.modifiedSound)
                "
                :class="desktop ? action : tool"
                type="button"
                :aria-label="
                  exporting ? '편집 영상 만드는 중' : '영상 다운로드'
                "
                title="영상 다운로드"
                :disabled="
                  timelineBusy ||
                  !audioEditor.ready ||
                  pictureTimeline.loading ||
                  Boolean(timelineEndpoint && !pictureTimeline.view) ||
                  pictureTimeline.conflict ||
                  audioEditor.conflict
                "
                @click="reviewExport"
              >
                <LoaderCircle
                  v-if="!desktop && exporting"
                  :size="14"
                  class="animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                <ArrowDownToLine v-else :size="14" aria-hidden="true" />
                <span v-if="desktop">
                  {{ exporting ? '편집 영상 만드는 중…' : '영상 다운로드' }}
                </span>
              </button>
              <a
                v-else-if="complete"
                :class="desktop ? action : tool"
                aria-label="영상 다운로드"
                title="영상 다운로드"
                :href="
                  url +
                  '/video' +
                  (versionQuery ? versionQuery + '&' : '?') +
                  'download=true'
                "
              >
                <ArrowDownToLine :size="14" aria-hidden="true" />
                <span v-if="desktop">영상 다운로드</span>
              </a>
              <a
                v-if="
                  captionTrack.length &&
                  !captionChanged &&
                  !audioEditor.dirty &&
                  !pictureTimeline.dirty &&
                  audioEditor.lastExport &&
                  audioEditor.lastExport.audioRevision ===
                    audioEditor.draft.revision &&
                  audioEditor.lastExport.version ===
                    (effectiveVersion ?? null) &&
                  audioEditor.lastExport.timelineRevision ===
                    pictureTimeline.draft?.revision
                "
                :href="audioEditor.lastExport.caption"
                :class="
                  desktop
                    ? 'inline-flex min-h-9 items-center gap-1.5 rounded-md border border-(--edit-separator) px-2 text-xs focus-visible:outline-(--edit-accent)'
                    : tool
                "
                aria-label="방금 내보낸 영상의 자막"
                title="방금 내보낸 영상의 자막"
              >
                <FileText :size="13" aria-hidden="true" />
                <span v-if="desktop">방금 내보낸 영상의 자막</span>
              </a>
            </Teleport>
            <button
              v-if="showVideoAction && !compareVideoActions"
              :class="action"
              type="button"
              @click="showGenerationReview"
              :aria-describedby="draft ? editHintId : undefined"
              :disabled="!canGenerate"
              :aria-busy="busy"
            >
              <LoaderCircle
                v-if="busy"
                class="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />{{
                busy
                  ? '영상 만드는 중'
                  : view.status === 'VIDEO_FAILED'
                    ? '영상 다시 시도'
                    : '영상 생성'
              }}
            </button>
            <StudioGenerationReview
              ref="generationReview"
              :plan="videoPlan"
              :audio-mode="selection.audioMode"
              :uploaded-audio="view.uploadedAudio"
              :can-confirm="canGenerate"
              @approve="approveGeneration"
              @inspect-cut="inspectGenerationCut"
            />
          </div></div></Cell
      ><Gridline
        v-if="desktop"
        key="viewer-column"
        type="column"
        :column="2"
        :rowSpan="1"
        :class="columnHandle"
        label="뷰어 너비"
      /><Gridline
        v-else
        key="viewer-row"
        type="row"
        :row="1"
        :class="rowHandle"
        label="뷰어 높이"
      /><Cell
        data-pane="viewer"
        :column="desktop ? 2 : 0"
        :row="desktop ? 0 : 1"
        :columnSpan="desktop ? 1 : 2"
        :class="panel"
        ><div class="flex h-11 shrink-0 items-center gap-2 px-4">
          <h2
            class="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold"
          >
            <Monitor :size="15" class="shrink-0" />
            <span class="shrink-0 whitespace-nowrap">뷰어</span>
            <span
              v-if="!desktop && cuts[complete ? active : previewPhoto]?.place"
              class="ml-auto min-w-0 truncate font-normal text-(--edit-secondary)"
              >{{ cuts[complete ? active : previewPhoto].place }}</span
            >
          </h2>
          <button
            v-if="captionTools && desktop"
            type="button"
            class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-sky-400/10 px-2 text-[13px] font-medium text-[#9dd1ff] hover:bg-sky-400/20"
            @click="openCaptionEditor"
          >
            <Captions :size="15" aria-hidden="true" />자막 설정
          </button>
          <button
            v-if="pictureTimeline.view"
            type="button"
            title="제목·장소명·자막의 예상 위치를 표시해요. 영상 파일에는 들어가지 않아요."
            :aria-pressed="guides"
            @click="guides = !guides"
            class="inline-flex min-h-9 shrink-0 items-center rounded-md px-2 text-xs text-slate-200 hover:bg-white/10 aria-pressed:bg-sky-400/15 aria-pressed:text-sky-100"
          >
            글자 영역
          </button>
          <button
            v-if="complete && needsPictureRender"
            type="button"
            class="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-[#8bc7ff] hover:bg-white/10"
            @click="inspectPicture"
            title="원본 효과와 전환을 반영해 영상을 렌더링합니다"
          >
            {{ preparingPicture ? '기다리기 취소' : '정밀 미리보기' }}
          </button>
          <span
            v-else-if="renderedPicture"
            class="text-xs text-[#8bc7ff]"
            role="status"
            >정밀 미리보기 준비됨</span
          >
        </div>
        <div
          ref="viewer"
          class="relative grid min-h-40 flex-1 place-items-center overflow-hidden bg-black [container-type:size]"
        >
          <video
            v-if="complete"
            ref="video"
            :src="pictureUrl"
            :poster="hasPhoto(active) ? photoSrc(active) : undefined"
            aria-label="완성된 홍보 영상"
            playsinline
            preload="metadata"
            crossorigin="use-credentials"
            @loadedmetadata="metadataLoaded"
            @loadeddata="pictureSeekReady"
            @timeupdate="refreshTime"
            @seeking="seekingPicture = true"
            @seeked="pictureSeekReady"
            @emptied="seekingPicture = false"
            @error="seekingPicture = false"
            @play="!mappedLive && (playing = true)"
            @pause="!mappedLive && (playing = false)"
            @ended="!mappedLive && (playing = false)"
            :style="{
              opacity: needsPictureRender ? pictureOpacity(currentPicture) : 1
            }"
            class="absolute inset-0 size-full object-contain"
          >
            <track
              v-if="!pictureTimeline.view"
              kind="captions"
              label="한국어"
              srclang="ko"
              :src="url + '/captions' + versionQuery"
            /></video
          ><template v-else
            ><StoryboardPreview
              v-if="previewScript && hasPhoto(previewPhoto)"
              :cut="cuts[previewPhoto]"
              :source="photoSrc(previewPhoto)"
              :clock="time"
              :time="storyboardTime"
              :running="playing"
              :volume="audioEditor.draft.keepOriginal ? volume : 0"
              :audio="view.uploadedAudio ? url + '/audio' : null"
              @failure="markPhotoFailed(previewPhoto)" />
            <template v-else-if="hasPhoto(previewPhoto)"
              ><img
                class="absolute inset-0 size-full object-contain"
                :src="photoSrc(previewPhoto)"
                :alt="
                  cuts[previewPhoto].place +
                  (cuts[previewPhoto].photo?.origin === 'AI'
                    ? ' AI 생성 이미지'
                    : ' 참조 사진')
                "
                @error="markPhotoFailed(previewPhoto)"
              /><span
                v-if="previewPhoto !== active"
                class="absolute bottom-2 left-2 rounded-sm bg-black/80 px-2 py-1 text-xs text-white"
                >컷 {{ previewPhoto + 1 }} ·
                {{ cuts[previewPhoto].place }}</span
              ></template
            ><template v-else
              ><LoaderCircle
                v-if="preparing"
                :size="26"
                :aria-label="photoStage || undefined"
                :aria-hidden="photoStage ? undefined : true"
                class="animate-spin text-(--edit-secondary) motion-reduce:animate-none" /><template
                v-else
                ><p v-if="current" class="text-sm text-(--edit-secondary)">
                  {{
                    current.photo
                      ? '실제 사진을 불러오지 못했어요'
                      : view.localMode
                        ? '참조 이미지가 아직 없어요'
                        : '사용 가능한 실제 사진을 찾지 못했어요'
                  }}
                </p>
                <Film
                  v-else
                  :size="30"
                  aria-hidden="true"
                  class="text-(--edit-secondary)" /></template></template
          ></template>
          <audio
            v-if="
              mappedLive && !recordedSound && audioEditor.draft.keepOriginal
            "
            ref="clockAudio"
            crossorigin="use-credentials"
            preload="metadata"
            :src="pictureUrl"
            @loadedmetadata="syncOriginal"
          />
          <div
            v-if="needsPictureRender && visualEndpoint && layers.length"
            class="pointer-events-none absolute top-1/2 left-1/2 aspect-[9/16] w-[min(100cqw,56.25cqh)] -translate-x-1/2 -translate-y-1/2 overflow-hidden"
          >
            <LiveVisual
              v-for="{ layer, asset } in layers"
              :key="layer.id"
              :layer="layer"
              :asset="asset"
              :playing="playing"
              :url="visualEndpoint"
              :frame="audioFrame"
              @fail="
                pictureError =
                  '미디어를 표시하지 못했어요. 정밀 미리보기에서 확인해 주세요.'
              "
            />
          </div>
          <div
            v-if="preparingPicture || (complete && seekingPicture && !playing)"
            role="status"
            class="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center justify-center gap-2 rounded-lg bg-black/80 px-3 py-2 text-xs whitespace-nowrap"
          >
            <LoaderCircle
              :size="16"
              aria-hidden="true"
              class="animate-spin motion-reduce:animate-none"
            />
            {{
              preparingPicture
                ? '정밀 미리보기 준비 중 · ' + previewSeconds + '초'
                : '영상 프레임 맞추는 중'
            }}
          </div>
          <p
            v-if="pictureError"
            role="alert"
            class="absolute inset-x-4 bottom-3 rounded bg-black/80 px-3 py-2 text-xs text-red-300"
          >
            {{ pictureError }}
          </p>
          <div
            v-if="
              captionVisible &&
              caption &&
              (playing || !seekingPicture) &&
              !preparingPicture
            "
            class="pointer-events-none absolute top-1/2 left-1/2 aspect-[9/16] w-[min(100cqw,56.25cqh)] -translate-x-1/2 -translate-y-1/2 overflow-hidden"
          >
            <p
              class="absolute top-[79%] left-1/2 w-max max-w-[90%] -translate-x-1/2 -translate-y-1/2 rounded bg-black/85 px-[0.35em] py-[0.2em] text-center text-[clamp(9px,min(4.17cqw,2.34cqh),14px)] leading-tight wrap-break-word whitespace-pre-line text-white"
            >
              {{ caption }}
            </p>
          </div>
          <CompositionGuides v-if="guides && complete" />
          <StudioAudioPlayback
            v-if="audioEditor.draft.clips.length"
            :url="url"
            :clips="audioEditor.draft.clips"
            :get-video="getVideo"
            :get-time="getTime"
            :playing="playing"
            :gain="volume / 100"
          />
        </div>
        <div class="flex h-11 shrink-0 items-center justify-center gap-1 px-2">
          <span class="mr-auto text-xs tabular-nums">{{
            frameTimecode(time)
          }}</span><button
            type="button"
            :class="tool"
            aria-label="이전 프레임"
            @click="stepFrames(-1)"
          >
            <SkipBack :size="14" /></button
          ><button
            type="button"
            :class="tool"
            :aria-label="playing ? '일시 정지' : '재생'"
            :disabled="!canPreview || preparingPicture"
            @click="togglePlayback"
          >
            <Pause v-if="playing" :size="16" /><Play
              v-else
              :size="16"
            /></button
          ><button
            type="button"
            :class="tool"
            aria-label="다음 프레임"
            @click="stepFrames(1)"
          >
            <SkipForward :size="14" />
          </button>
          <div class="group relative ml-auto flex items-center">
            <button
              type="button"
              :class="tool"
              aria-label="음소거"
              :aria-pressed="volume === 0"
              :disabled="!canPreview"
              @click="() => changeVolume(volume ? 0 : lastAudibleVolume)"
            >
              <VolumeX v-if="volume === 0" :size="16" /><template v-else
                ><Volume1 v-if="volume < 50" :size="16" /><Volume2
                  v-else
                  :size="16"
              /></template>
            </button>
            <div
              class="invisible absolute right-0 bottom-full z-20 pb-1 group-hover:visible group-focus-within:visible lg:inset-y-0 lg:right-full lg:pb-0"
            >
              <div
                class="flex h-8 items-center rounded-full bg-surface-outer/95 px-3 shadow-sm"
              >
                <input
                  aria-label="음량"
                  :aria-valuetext="volume + '%'"
                  type="range"
                  :min="0"
                  :max="100"
                  :value="volume"
                  :disabled="!canPreview"
                  @input="
                    (event) =>
                      changeVolume(
                        (event.currentTarget as HTMLInputElement).valueAsNumber
                      )
                  "
                  class="h-7 w-20 cursor-pointer accent-current focus-visible:outline-(--edit-accent)"
                />
              </div>
            </div>
          </div>
          <button
            v-if="captionTools"
            type="button"
            :class="tool"
            aria-label="자막 미리보기"
            :title="
              captionVisible
                ? '미리보기에서 자막 숨기기'
                : '미리보기에서 자막 보기'
            "
            :disabled="!captionTrack.length && !previewScript"
            :aria-pressed="captionVisible"
            @click="captionVisible = !captionVisible"
          >
            <Captions :size="15" aria-hidden="true" />
          </button>
          <button
            v-if="pictureTimeline.view"
            type="button"
            :class="tool"
            aria-label="편집 자막 다운로드"
            title="자막 파일 다운로드"
            :disabled="!captionTrack.length"
            @click="downloadCaptions"
          >
            <FileText :size="14" aria-hidden="true" />
          </button>
          <button
            type="button"
            :class="tool"
            aria-label="전체 화면"
            @click="() => void viewer?.requestFullscreen?.().catch(() => {})"
          >
            <Maximize :size="14" />
          </button></div></Cell
      ><Gridline
        type="row"
        :row="desktop ? 1 : 2"
        :class="rowHandle"
        label="타임라인 높이"
      /><Cell
        data-pane="timeline"
        :column="0"
        :columnSpan="desktop ? 3 : 2"
        :row="desktop ? 1 : 2"
        :class="panel"
        ><header
          class="flex min-h-11 shrink-0 flex-wrap items-center gap-x-1 px-2 text-xs sm:gap-x-2 sm:px-4"
        >
          <h2
            class="flex shrink-0 items-center gap-1.5 whitespace-nowrap font-semibold"
          >
            <ListVideo :size="16" aria-hidden="true" /> 타임라인
          </h2>
          <span
            v-if="pictureTimeline.view"
            class="flex shrink-0 items-center gap-0.5"
          >
            <button
              type="button"
              :class="tool + ' max-sm:size-6'"
              aria-label="타임라인 축소"
              :disabled="zoom <= 1"
              @click="setTimelineZoom(-1)"
            >
              −
            </button>
            <button
              type="button"
              :class="tool + ' max-sm:size-6'"
              aria-label="타임라인 확대"
              :disabled="zoom >= 4"
              @click="setTimelineZoom(1)"
            >
              +
            </button>
            <button
              type="button"
              class="rounded border border-(--edit-separator) px-1.5 py-0.5 text-[11px] aria-pressed:text-(--edit-accent)"
              :aria-pressed="snap"
              @click="snap = !snap"
            >
              스냅
            </button>
          </span>
          <span
            class="ml-auto hidden font-normal text-(--edit-secondary) sm:block"
            ><span
              v-if="videoPlan && !complete && !view.localMode"
              class="mr-3 hidden sm:inline"
              :title="
                videoPlan.maximumSeconds && videoPlan.maximumReferences
                  ? `요청당 최대 ${videoPlan.maximumSeconds}초 · 사진 ${videoPlan.maximumReferences}장`
                  : undefined
              "
              >생성 예정 {{ videoPlan.segments.length }}건</span
            ><span class="hidden sm:inline">{{
              frameTimecode(TOTAL_SECONDS)
            }}</span></span
          >
          <div
            v-if="pictureTimeline.view"
            class="ml-auto flex shrink-0 items-center sm:ml-0"
          >
            <div
              ref="timelineToolbar"
              class="flex shrink-0 empty:hidden"
              @focusin="historyTrack = 'picture'"
            />
            <div
              class="flex shrink-0 items-center gap-0.5 border-l border-(--edit-separator) pl-1"
              role="group"
              aria-label="타임라인 편집 기록"
            >
              <button
                type="button"
                :class="tool + ' max-sm:size-6'"
                :disabled="timelineBusy || !timelineHistory.canUndo"
                :aria-label="
                  historyTrack === 'audio'
                    ? '음악 편집 실행 취소'
                    : '영상 편집 실행 취소'
                "
                :title="
                  historyTrack === 'audio'
                    ? '음악 편집 실행 취소'
                    : '영상 편집 실행 취소'
                "
                @click="timelineHistory.undo()"
              >
                <Undo2 :size="15" aria-hidden="true" />
              </button>
              <button
                type="button"
                :class="tool + ' max-sm:size-6'"
                :disabled="timelineBusy || !timelineHistory.canRedo"
                :aria-label="
                  historyTrack === 'audio'
                    ? '음악 편집 다시 실행'
                    : '영상 편집 다시 실행'
                "
                :title="
                  historyTrack === 'audio'
                    ? '음악 편집 다시 실행'
                    : '영상 편집 다시 실행'
                "
                @click="timelineHistory.redo()"
              >
                <Redo2 :size="15" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="min-h-8 rounded px-1.5 text-xs font-medium sm:px-2 text-(--edit-accent) hover:bg-white/10 focus-visible:outline-(--edit-accent) disabled:text-(--edit-secondary) disabled:opacity-60"
                title="타임라인 편집 저장"
                aria-live="polite"
                :disabled="timelineBusy || (!canSavePicture && !canSaveAudio)"
                @click="saveTimeline"
              >
                {{
                  savingTimeline
                    ? '저장 중…'
                    : captionChanged || canSavePicture || canSaveAudio
                      ? '변경 저장'
                      : '저장됨'
                }}
              </button>
            </div>
          </div>
        </header>
        <div
          data-timeline-viewport
          ref="timelineViewport"
          class="min-h-0 flex-1 overflow-auto px-4 pb-3"
        >
          <div
            :style="{
              width: zoom * 100 + '%',
              minWidth: desktop ? zoom * 360 + 'px' : undefined
            }"
          >
            <div class="relative">
              <div
                class="relative flex h-7 justify-between border-b border-(--edit-separator) text-[10px] text-(--edit-secondary)"
              >
                <span
                  v-for="s in [0, 5, 10, 15, 20, 25, 30]"
                  :key="s"
                  class="first:pl-2"
                  >{{ timecode(s) }}</span><input
                  ref="timelineRuler"
                  aria-label="타임라인 재생 위치"
                  :aria-valuetext="frameTimecode(time)"
                  type="range"
                  :min="0"
                  :max="TOTAL_SECONDS"
                  :step="1 / fps"
                  :value="Math.min(time, TOTAL_SECONDS)"
                  @pointerdown="grabPlayhead($event, false)"
                  @input="seekRuler"
                  class="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0 focus-visible:opacity-100"
                />
              </div>
              <StudioVisualLane
                v-if="
                  pictureTimeline.view && (overlays.length || draggingVisual)
                "
                :clips="overlays"
                :titles="visualTitles"
                :scope="timelineEndpoint ?? ''"
                :selected="visualSelection"
                :busy="timelineBusy || pictureTimeline.conflict"
                @select="selectVisual"
                @remove="removeVisual"
                @place="(event, frame) => dropVisual(event, 'OVERLAY', frame)"
                @dragging="draggingVisual = $event"
              />
              <StudioPictureLane
                v-if="pictureTimeline.view"
                :timeline="pictureTimeline"
                v-model:selected="selectedPicture"
                :busy="timelineBusy"
                :frame="audioFrame"
                :thumbnail="timelineThumbnail"
                :exact-frame="timelineFrame"
                :scene-analysis-url="
                  url + '/timeline/scene-changes' + versionQuery
                "
                :looping-frame="joinLoop?.frame ?? null"
                :toolbar-target="timelineToolbar"
                :scope="timelineEndpoint ?? ''"
                @review-join="reviewJoin"
                @focusin="historyTrack = 'picture'"
                @seek="
                  (frame) => {
                    chosenMedia = null;
                    redo = null;
                    seek(frame / fps);
                  }
                "
                @visual-drop="
                  (event, frame) => dropVisual(event, 'REPLACEMENT', frame)
                "
              >
                <template #visuals>
                  <StudioVisualLane
                    v-if="replacements.length"
                    embedded
                    :clips="replacements"
                    :titles="visualTitles"
                    :scope="timelineEndpoint ?? ''"
                    :selected="visualSelection"
                    :busy="timelineBusy || pictureTimeline.conflict"
                    @select="selectVisual"
                    @remove="removeVisual"
                    @dragging="draggingVisual = $event"
                  />
                </template>
              </StudioPictureLane>
              <p
                v-else-if="pictureTimeline.error"
                role="alert"
                class="mt-1 text-xs text-red-300"
              >
                {{ pictureTimeline.error }}
              </p>
              <section
                v-if="pictureTimeline.view"
                aria-label="자막 트랙"
                class="mt-1"
              >
                <div class="flex items-center gap-2 px-1 text-[10px]">
                  <button
                    type="button"
                    class="cursor-pointer py-1 hover:underline focus-visible:outline-(--edit-accent)"
                    aria-label="자막 편집 열기"
                    @click="openCaptionEditor"
                  >
                    자막
                  </button>
                  <span class="opacity-60">
                    {{
                      !captionsEnabled
                        ? '꺼짐'
                        : pictureTimeline.draft?.captions != null
                          ? '직접 편집'
                          : '자동'
                    }}
                  </span>
                  <button
                    type="button"
                    class="cursor-pointer rounded border border-(--edit-separator) px-1.5 py-0.5 hover:bg-white/10 focus-visible:outline-(--edit-accent) disabled:opacity-40"
                    :disabled="timelineBusy || pictureTimeline.conflict"
                    @click="toggleCaptions"
                  >
                    {{ captionsEnabled ? '자막 끄기' : '자막 켜기' }}
                  </button>
                </div>
                <ol
                  class="relative h-7 rounded-sm border border-(--edit-separator)"
                  @dragover="allowCaptionDrop"
                  @drop="dropCaption"
                >
                  <li
                    v-for="cue in captionTrack"
                    :key="cue.startFrame"
                    class="absolute inset-y-0"
                    :style="{
                      left: (cue.startFrame / TOTAL_FRAMES) * 100 + '%',
                      width:
                        ((cue.endFrame - cue.startFrame) / TOTAL_FRAMES) * 100 +
                        '%'
                    }"
                  >
                    <button
                      type="button"
                      class="size-full cursor-pointer truncate rounded-sm border border-(--edit-separator) bg-white/10 px-1 text-left text-[10px] focus-visible:outline-(--edit-accent)"
                      :draggable="!timelineBusy && !pictureTimeline.conflict"
                      :title="cue.text"
                      @click="seek(cue.startFrame / fps)"
                      @dragstart="startCaptionDrag($event, cue)"
                    >
                      {{ cue.text }}
                    </button>
                  </li>
                </ol>
              </section>
              <StudioStoryboardLane
                ref="storyboardLane"
                v-if="
                  !busy &&
                  !complete &&
                  view.scriptEditable &&
                  view.scriptRevision &&
                  cuts.length
                "
                :key="url"
                :cuts="cuts"
                :revision="view.scriptRevision"
                :scope="storyboardScope"
                :active="active"
                :thumbnail="timelineThumbnail"
                :busy="busy || saving || uploading || Boolean(draft)"
                :save="onSaveOrder"
                @seek="selectScriptCut"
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
                      :progress="cutProgress.get(index)"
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
                    @click="selectScriptCut(cuts[index].startSecond)"
                    :aria-current="active === index"
                    class="block h-7 w-full truncate rounded-sm bg-(--edit-accent)/15 px-1.5 text-left text-xs hover:bg-(--edit-accent)/25"
                  >
                    {{ cuts[index].endSecond - cuts[index].startSecond }}초 · 컷
                    {{ slot + 1 }}
                  </button>
                </li>
              </ol>
              <ol
                v-else-if="
                  videoPlan && !view.localMode && !pictureTimeline.reordered
                "
                class="mt-1 flex gap-0.5"
                aria-label="영상 생성 요청 묶음"
              >
                <li
                  v-for="{
                    segment,
                    index,
                    fromCut,
                    toCut,
                    cutRange,
                    label
                  } in timelineSegments"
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
                    }}<span class="text-(--edit-secondary)"
                      >· {{ cutRange }}</span
                    >
                  </button>
                </li>
              </ol>
              <div
                data-timeline-playhead
                aria-hidden="true"
                title="끌어서 재생 위치 이동"
                class="absolute top-0 z-20 flex w-4 max-h-full -translate-x-1/2 cursor-ew-resize touch-none justify-center text-white select-none hover:text-(--edit-accent) pointer-coarse:w-5"
                :class="{
                  'pointer-events-none': draggingTimelineMedia,
                  'text-(--edit-accent)': pointerScrub
                }"
                :style="{
                  left:
                    (Math.min(time, TOTAL_SECONDS) / TOTAL_SECONDS) * 100 + '%',
                  height:
                    84 +
                    (pictureTimeline.draft?.markers.length ? 20 : 0) +
                    (pictureTimeline.view && (overlays.length || draggingVisual)
                      ? 32
                      : 0) +
                    'px'
                }"
                @pointerdown="grabPlayhead($event, true)"
              >
                <div
                  class="pointer-events-none h-full w-px bg-current shadow-[0_0_2px_black]"
                />
                <div
                  class="pointer-events-none absolute top-0 h-3.5 w-3 rounded-t-sm bg-current [clip-path:polygon(0_0,100%_0,100%_60%,50%_100%,0_60%)]"
                />
              </div>
            </div>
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
                :snap-targets="snapTargets"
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
            /></Teleport>
          </div>
          <div
            v-if="
              !audioEditor.available || audioRecoverable || view.uploadedAudio
            "
            class="mt-2 flex min-h-8 flex-wrap items-center gap-2 text-xs text-(--edit-secondary)"
          >
            <Music2 :size="14" aria-hidden="true" /><span>{{
              recordedSound
                ? '영상 현장음'
                : view.uploadedAudio
                  ? '업로드한 MP3'
                  : generatedMusic
                    ? view.localMode
                      ? complete
                        ? '원본 배경음악'
                        : 'AI 배경음악 생성 예정'
                      : selection.audioMode === 'VOCAL'
                        ? '가사 있는 노래'
                        : '배경음악'
                    : '원본 무음'
            }}</span
            ><span v-if="audioEditor.draft.clips.length" class="text-[#8bc7ff]"
              >추가 음악
              {{
                audioEditor.draft.clips.filter((c) => !c.muted && c.volume > 0)
                  .length
              }}개 재생</span
            ><audio
              v-if="view.uploadedAudio"
              controls
              aria-label="업로드한 MP3 미리 듣기"
              crossorigin="use-credentials"
              :src="url + '/audio'"
              preload="metadata"
              class="h-7 min-w-28 max-w-56 flex-1"
            /><template v-if="audioRecoverable"
              ><label
                class="ml-auto inline-flex min-h-8 cursor-pointer items-center gap-1.5 px-2 has-focus-visible:outline-2 has-focus-visible:outline-(--edit-accent)"
                ><Upload :size="14" aria-hidden="true" />{{
                  uploading
                    ? '음원 처리 중'
                    : view.uploadedAudio
                      ? 'MP3 바꾸기'
                      : 'MP3 올리기'
                }}<input
                  type="file"
                  accept=".mp3,audio/mpeg"
                  class="sr-only"
                  :disabled="
                    uploading ||
                    generating ||
                    Boolean(draft) ||
                    saving ||
                    recovering
                  "
                  @change="
                    (event) => {
                      const file = (event.currentTarget as HTMLInputElement)
                        .files?.[0];
                      if (file) onAudioChange(file);
                      (event.currentTarget as HTMLInputElement).value = '';
                    }
                  " /></label
              ><button
                v-if="view.uploadedAudio"
                type="button"
                aria-label="업로드한 MP3 제거"
                @click="onAudioChange(null)"
                :disabled="
                  uploading ||
                  generating ||
                  Boolean(draft) ||
                  saving ||
                  recovering
                "
                :class="tool"
              >
                <X :size="15" /></button
              ><button
                v-if="
                  view.videoRevision && (generatedMusic || view.uploadedAudio)
                "
                type="button"
                @click="onMute"
                :disabled="
                  uploading ||
                  generating ||
                  Boolean(draft) ||
                  saving ||
                  recovering
                "
                class="min-h-8 cursor-pointer px-2 text-(--edit-accent) disabled:opacity-45"
              >
                무음으로 전환
              </button></template
            >
          </div>
        </div></Cell
      ></Grid
    >
    <StudioExportReview
      v-if="complete"
      ref="exportReview"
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
