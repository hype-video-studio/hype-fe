'use client';

import {
  ArrowDownToLine,
  Film,
  FolderOpen,
  ListVideo,
  LoaderCircle,
  Maximize,
  Monitor,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkle,
  Upload,
  Volume1,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Cell, Grid, Gridline } from 'react-resizable-panels';
import {
  TOTAL_SECONDS,
  timecode,
  type ClipRedo,
  type Script,
  type Selection,
  type StudioView
} from '../studio';
import { StudioScript, type ScriptDraft } from './studio-script';

const fps = 24;
const heading =
  'flex h-11 shrink-0 items-center gap-2 px-4 text-xs font-semibold';
const panel =
  'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-(--edit-panel)';
const tool =
  'inline-grid size-8 cursor-pointer place-items-center rounded-md text-(--edit-secondary) hover:text-[CanvasText] aria-pressed:text-(--edit-accent) focus-visible:outline-(--edit-accent) disabled:cursor-default disabled:opacity-40';
const action =
  'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-(--edit-accent) px-3 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-45';

const clipProgress = {
  waiting: { label: '접수 대기', active: false },
  submitting: { label: '요청 중', active: false },
  generating: { label: '생성 중', active: true },
  retrying: { label: '미접수 · 재시도 예정', active: false },
  unchanged: { label: '기존 클립 유지', active: false },
  replaced: { label: '다시 생성 완료', active: false },
  ready: { label: '생성 완료', active: false },
  uncertain: { label: '접수 확인 필요', active: false },
  paused: { label: '생성 보류', active: false }
} as const;

function clipProgressFor(view: StudioView, index: number, generating: boolean) {
  const plan = view.videoPlan;
  const status = plan?.segmentStatuses?.[index];
  if (view.status === 'COMPLETE' || status === 'READY' || (!status && index < (plan?.readySegments ?? 0))) {
    return clipProgress.ready;
  }
  if (generating || view.status === 'VIDEO_PENDING') {
    if (status === 'SUBMITTED') return clipProgress.generating;
    if (status === 'SUBMITTING' || (generating && index === (plan?.readySegments ?? 0))) {
      return clipProgress.submitting;
    }
    const firstWaiting = plan?.segmentStatuses?.indexOf('WAITING') ?? plan?.readySegments;
    if (view.errorCode === 'QUEUE_FULL' && index === firstWaiting) return clipProgress.retrying;
    return clipProgress.waiting;
  }
  if (view.status === 'VIDEO_UNCERTAIN' && status === 'SUBMITTING') return clipProgress.uncertain;
  if (view.status === 'VIDEO_FAILED' || view.status === 'VIDEO_UNCERTAIN') return clipProgress.paused;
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
  { defaultSize: 216, minSize: 100 },
  { minSize: 260 },
  { defaultSize: '30%', minSize: 170 }
];
const handle =
  'relative grid place-items-center hover:before:bg-(--edit-accent) focus-visible:before:bg-(--edit-accent) active:before:bg-(--edit-accent)';
const columnHandle = handle + ' w-2 before:h-full before:w-px';
const rowHandle = handle + ' h-2 before:h-px before:w-full';

function frameTimecode(seconds: number) {
  const frames = Math.floor(seconds * fps);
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
  onGenerate: () => void;
  onRetryScript: () => void;
  saving: boolean;
  onSave: (script: Script, revision: string | null) => Promise<string | null>;
  uploading: boolean;
  onAudioChange: (file: File | null) => void;
  recovering: boolean;
  onMute: () => void;
  onRecover: () => void;
  onChoosePhoto: (index: number, id: string, revision: string) => Promise<boolean>;
  onUploadPhoto: (index: number, file: File, revision: string) => Promise<string | null>;
  onRetryPhotos: () => void;
  onRedo: (id: string, clipIndex: number | undefined, requests: number) => Promise<boolean>;
  onPublishVersion: (id: string) => Promise<boolean>;
};

export function StudioEditor({
  url,
  view,
  script,
  selection,
  generating,
  error,
  uploading,
  onAudioChange,
  onGenerate,
  onRetryScript,
  saving,
  onSave,
  recovering,
  onMute,
  onRecover,
  onChoosePhoto,
  onUploadPhoto,
  onRetryPhotos,
  onRedo,
  onPublishVersion
}: Props) {
  const editHintId = useId();
  const video = useRef<HTMLVideoElement>(null);
  const viewer = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(0);
  const [draft, setDraft] = useState<ScriptDraft | null>(null);
  const [saveError, setSaveError] = useState('');
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());
  const [failedThumbnails, setFailedThumbnails] = useState<Set<string>>(() => new Set());
  const [notice, setNotice] = useState('');
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(100);
  const lastAudibleVolume = useRef(100);
  const [desktop, setDesktop] = useState(true);
  const [preview, setPreview] = useState<string | null>(null);
  const [chosenMedia, setChosenMedia] = useState<number | null>(null);
  const [redo, setRedo] = useState<{ choice: 'full' | ClipRedo; requestId: string } | null>(null);
  const cuts = script?.cuts ?? [];
  const active = Math.max(
    0,
    cuts.findLastIndex((cut) => cut.startSecond <= time)
  );
  const current = cuts[active];
  const renders = view.renders;
  const versions = renders?.versions ?? [];
  const attempt = renders?.attempt ?? null;
  const published = renders?.published ?? null;
  const currentPreview = preview ?? (view.status === 'VIDEO_PENDING' ? attempt : null) ?? published;
  const displayedVersion = versions.find((version) => version.id === currentPreview);
  const viewingAttempt = currentPreview !== null && currentPreview === attempt && !displayedVersion;
  const effectiveVersion = displayedVersion?.id ?? published;
  const versionQuery = effectiveVersion ? '?version=' + encodeURIComponent(effectiveVersion) : '';
  const complete = view.status === 'COMPLETE' || published !== null;
  const displayDefault = currentPreview === published;
  const review = view.status === 'REVIEW' || view.status === 'VIDEO_FAILED';
  const audioRecoverable = view.audioRecoverable ?? review;
  const preparing = view.status === 'SCRIPT_PENDING' || (view.status === 'SCRIPT_FAILED' && generating);
  const busy = !preparing && (generating || view.status === 'VIDEO_PENDING');
  const photoKeys = cuts.map((cut) => cut.photo?.contentHash ?? cut.photo?.url);
  const assignedPhotos = new Set(photoKeys.filter(Boolean)).size;
  const unreadablePhotos = cuts.filter((cut, index) => cut.photo && !hasPhoto(index)).length;
  const distinctPhotos = new Set(photoKeys.filter((key, index) => key && hasPhoto(index))).size;
  const unassignedPhotos = cuts.length - assignedPhotos;
  const missing = cuts.length - distinctPhotos;
  const preparationPercent = script ? Math.floor((1 + distinctPhotos) * 100 / (1 + cuts.length)) : 0;
  const preparationLabel = script ? `참조 이미지 ${distinctPhotos}/${cuts.length}` : '대본 준비';
  const unsupportedLocalPhotos = view.localPhotoVideo === false && cuts.some((cut) => cut.photo?.origin);
  const firstReadyPhoto = preparing && time === 0 && !hasPhoto(active) ? cuts.findIndex((_, index) => hasPhoto(index)) : -1;
  const previewPhoto = firstReadyPhoto >= 0 ? firstReadyPhoto : active;
  const videoPlan = view.scriptEditable && missing > 0 ? null : view.videoPlan;
  const mediaSegments = displayedVersion?.segments ?? videoPlan?.segments;
  const cannotGroup = view.scriptEditable && missing === 0 && view.videoPlan === null;
  const editable = view.scriptEditable && !busy && !uploading;
  const usedCovers = new Set<string>();
  const mediaCards = mediaSegments?.length
    ? mediaSegments.map((segment, index) => {
        const cutIndices = segment.shots.map((shot) => shot.cutIndex);
        const cover = cutIndices.find((cutIndex) => {
          const cut = cuts[cutIndex];
          return cut.startSecond >= segment.startSecond && cut.photo && hasPhoto(cutIndex) && !usedCovers.has(cut.photo.url);
        }) ?? cutIndices.find((cutIndex) => {
          const photo = cuts[cutIndex].photo;
          return photo && hasPhoto(cutIndex) && !usedCovers.has(photo.url);
        });
        const source = cover === undefined ? null : cuts[cover].photo;
        if (source) usedCovers.add(source.url);
        const firstCut = cutIndices[0] + 1;
        const lastCut = cutIndices[cutIndices.length - 1] + 1;
        return {
          start: segment.startSecond,
          end: segment.endSecond,
          title: `영상 ${index + 1}`,
          detail: lastCut === firstCut ? `컷 ${firstCut}` : `컷 ${firstCut}–${lastCut}`,
          cover,
          photoMessage: cutIndices.some((cutIndex) => hasPhoto(cutIndex))
            ? '별도 참조 사진 없음'
            : cutIndices.some((cutIndex) => cuts[cutIndex].photo)
              ? '사진 불러오기 실패'
              : '사용 가능한 사진 없음',
          progress: displayedVersion
            ? displayedVersion.replacedSegments.includes(index) ? clipProgress.replaced
              : displayedVersion.legacy ? clipProgress.ready : clipProgress.unchanged
            : viewingAttempt && !renders?.replacedSegments.includes(index) ? clipProgress.unchanged
              : clipProgressFor(view, index, generating)
        };
      })
    : cuts.map((cut, index) => ({
        start: cut.startSecond,
        end: cut.endSecond,
        title: cut.title,
        detail: null,
        cover: hasPhoto(index) ? index : undefined,
        photoMessage: cut.photo ? '사진 불러오기 실패' : '사용 가능한 사진 없음',
        progress: null
      }));
  const activeMedia = Math.max(0, mediaCards.findLastIndex((card) => card.start <= time));
  const selectedMedia = chosenMedia !== null && chosenMedia < mediaCards.length ? chosenMedia : activeMedia;
  const redoPlan = renders?.plan;
  const canRedo = Boolean(redoPlan?.available && displayDefault && !busy && !uploading && !saving && !recovering
    && (view.status === 'COMPLETE' || view.status === 'VIDEO_FAILED'));
  const selectedRedo = redoPlan?.clips.find((clip) => clip.index === selectedMedia);
  const requestCount = redo?.choice === 'full' ? redoPlan?.fullRequests : redo?.choice.segments.length;
  const renderingIndices = attempt ? renders?.replacedSegments ?? [] : videoPlan?.segments.map((_, index) => index) ?? [];
  const renderedClips = renderingIndices.filter((index) => videoPlan?.segmentStatuses?.[index] === 'READY').length;

  async function confirmRedo() {
    if (!redo || !requestCount || !canRedo) return;
    const clipIndex = redo.choice === 'full' ? undefined : redo.choice.index;
    if (await onRedo(redo.requestId, clipIndex, requestCount)) {
      setPreview(redo.requestId);
      setChosenMedia(null);
      setRedo(null);
    }
  }

  function selectVersion(version: string) {
    video.current?.pause();
    setPreview(version);
    setChosenMedia(null);
    setRedo(null);
  }

  function photoSrc(index: number) {
    const photo = cuts[index]?.photo;
    return url + '/photos/' + index + '?v=' + encodeURIComponent(photo?.contentHash ?? photo?.url ?? '');
  }

  function hasPhoto(index: number) {
    return Boolean(cuts[index]?.photo) && !failedPhotos.has(photoSrc(index));
  }

  function markPhotoFailed(index: number) {
    const src = photoSrc(index);
    setFailedPhotos((previous) => previous.has(src) ? previous : new Set([...previous, src]));
  }

  async function saveCurrentScript(next: Script, revision = view.scriptRevision) {
    setNotice('');
    setSaveError('');
    const failure = await onSave(next, revision);
    if (failure) {
      setSaveError(failure);
    } else {
      setDraft(null);
      setFailedPhotos(new Set());
      setNotice('대본을 저장했어요.');
    }
  }

  function editDraft(next: ScriptDraft | null) {
    setNotice('');
    setSaveError('');
    setDraft(next);
  }

  const generatedMusic =
    !view.uploadedAudio && selection.audioMode !== 'SILENT';
  const lyrics = selection.audioMode === 'VOCAL' && generatedMusic;
  const missingLyrics = Boolean(script) && lyrics && cuts.every((cut) => !cut.lyric?.trim());

  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  function changeVolume(percent: number) {
    if (!video.current) return;
    video.current.volume = percent / 100;
    video.current.muted = percent === 0;
    setVolume(percent);
    if (percent > 0) lastAudibleVolume.current = percent;
  }

  function seek(seconds: number) {
    const next = Math.min(TOTAL_SECONDS, Math.max(0, seconds));
    if (video.current?.readyState) video.current.currentTime = next;
    setTime(next);
  }

  function togglePlayback() {
    const player = video.current;
    if (!player) return;
    if (player.paused) void player.play().catch(() => setPlaying(false));
    else player.pause();
  }

  return (
    <section
      data-edit-workspace
      aria-label="영상 편집기"
      className="relative flex min-h-[680px] flex-1 flex-col overflow-hidden text-[CanvasText] [--edit-panel:#2c2c2e] [--edit-accent:#0a84ff] [--edit-secondary:color-mix(in_srgb,CanvasText_68%,transparent)] [--edit-separator:color-mix(in_srgb,CanvasText_18%,transparent)] supports-[color:AccentColor]:[--edit-accent:AccentColor] contrast-more:[--edit-panel:#3a3a3c] contrast-more:[--edit-secondary:CanvasText] contrast-more:[--edit-separator:GrayText] md:min-h-[560px]"
    >
      <Grid
        className="absolute inset-0"
        columns={desktop ? desktopColumns : mobileColumns}
        rows={desktop ? desktopRows : mobileRows}
      >
        <Cell column={0} row={0} className={panel}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-1 px-4">
            <h2 className="flex h-11 items-center gap-2 text-xs font-semibold">
              <FolderOpen size={15} /> 미디어
            </h2>
            {versions.length > 0 && (
              <select aria-label="영상 버전" value={currentPreview ?? ''} onChange={(event) => selectVersion(event.target.value)}
                className="max-w-full cursor-pointer rounded-sm border border-(--edit-separator) bg-(--edit-panel) px-1.5 py-1 text-xs">
                {versions.map((version, index) => (
                  <option key={version.id} value={version.id}>
                    버전 {index + 1}{version.id === published ? ' · 기본' : ''}
                  </option>
                ))}
                {attempt && !versions.some((version) => version.id === attempt) && (
                  <option value={attempt}>
                    새 버전{view.status === 'VIDEO_PENDING' ? ' · 진행 중' : ' · 보류'}
                  </option>
                )}
              </select>
            )}
          </div>
          <ul
            aria-label={mediaSegments?.length ? '영상 클립' : '참조 사진'}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pb-3"
          >
            {preparing && !script && Array.from({ length: 3 }, (_, index) => (
              <li key={index} aria-hidden className="space-y-2">
                <div className="grid aspect-video place-items-center rounded-md border border-(--edit-separator) bg-black/20">
                  <LoaderCircle size={17} className="animate-spin text-(--edit-secondary) motion-reduce:animate-none" />
                </div>
                <div className="h-2 w-2/3 rounded-sm bg-white/10" />
              </li>
            ))}
            {mediaCards.map((card, index) => {
              const hasRenderedClip = displayedVersion || (viewingAttempt && videoPlan?.segmentStatuses?.[index] === 'READY')
                || (!attempt && view.status === 'COMPLETE');
              const thumbnail = hasRenderedClip
                ? url + '/video/clips/' + index + '/thumbnail' + (currentPreview ? '?version=' + currentPreview : '')
                : null;
              const photoOrigin = card.cover === undefined ? null : cuts[card.cover]?.photo?.origin;
              return (
                <li key={card.start}>
                  <button
                    type="button"
                    aria-pressed={selectedMedia === index}
                    onClick={() => {
                      setChosenMedia(index);
                      setRedo(null);
                      seek(card.start);
                    }}
                    className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-(--edit-accent)"
                  >
                    <div
                      className={`relative grid aspect-video place-items-center overflow-hidden rounded-md border ${selectedMedia === index ? 'border-(--edit-accent)' : 'border-(--edit-separator)'}`}
                    >
                      {thumbnail && !failedThumbnails.has(thumbnail) ? (
                        // The backend extracts a frame from this completed clip.
                        // oxlint-disable-next-line nextjs/no-img-element
                        <img
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-contain"
                          src={thumbnail}
                          onError={() => setFailedThumbnails((failed) => new Set(failed).add(thumbnail))}
                        />
                      ) : card.cover !== undefined ? (
                        // The authenticated endpoint serves the approved source image.
                        // oxlint-disable-next-line nextjs/no-img-element
                        <img
                          alt=""
                          className="h-full w-full object-contain"
                          src={photoSrc(card.cover)}
                          onError={() => {
                            if (card.cover !== undefined) markPhotoFailed(card.cover);
                          }}
                        />
                      ) : preparing ? (
                        <LoaderCircle size={17} aria-hidden
                          className="animate-spin text-(--edit-secondary) motion-reduce:animate-none" />
                      ) : (
                        <span className="flex flex-col items-center gap-1 text-[10px] text-(--edit-secondary)">
                          <Film size={18} aria-hidden />
                          {card.photoMessage}
                        </span>
                      )}
                      {card.progress && (
                        <span className="absolute top-1.5 left-1.5 inline-flex max-w-[calc(100%-0.75rem)] items-center gap-1 rounded-sm bg-black/80 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          {card.progress.active && (
                            <LoaderCircle size={11} aria-hidden className="shrink-0 animate-spin motion-reduce:animate-none" />
                          )}
                          <span className="truncate" title={card.progress.label}>{card.progress.label}</span>
                        </span>
                      )}
                      {photoOrigin && (
                        <span className="absolute bottom-1 left-1 rounded-sm bg-black/80 px-1.5 py-0.5 text-[10px] text-white">
                          {photoOrigin === 'AI' ? 'AI 이미지 참조' : '내 사진 참조'}
                        </span>
                      )}
                      <span className="absolute right-1 bottom-1 px-1 text-[10px] text-white text-shadow-md text-shadow-black">
                        {timecode(card.end - card.start)}
                      </span>
                    </div>
                    <span className="mt-2 flex items-center gap-2 text-xs">
                      <Film size={13} className="shrink-0" aria-hidden />
                      <span className="truncate" title={card.title}>
                        {card.title}
                      </span>
                      {card.detail && (
                        <span className="ml-auto shrink-0 text-[10px] text-(--edit-secondary)">{card.detail}</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {renders && (
            <div className="shrink-0 space-y-2 border-t border-(--edit-separator) px-3 py-2 text-xs">
              {viewingAttempt && (
                <output className="block text-(--edit-secondary)">
                  {view.status === 'VIDEO_PENDING' ? '새 클립을 준비하고 있어요. 뷰어에서는 기본 영상을 재생해요.'
                    : '새 버전 생성이 보류됐어요. 기본 영상은 계속 재생할 수 있어요.'}
                </output>
              )}
              {displayedVersion && !displayDefault && (
                <button className={action} type="button" disabled={generating}
                  onClick={() => onPublishVersion(displayedVersion.id)}>이 버전을 기본으로</button>
              )}
              {displayDefault && redoPlan && (view.status === 'COMPLETE' || view.status === 'VIDEO_FAILED') && (
                <>
                  {redo ? (
                    <div className="space-y-2" aria-label="다시 만들기 범위">
                      <p>
                        {redo.choice === 'full'
                          ? '전체 영상'
                          : `컷 ${redo.choice.cuts.map((index) => index + 1).join(', ')}`}
                        {' · '}{requestCount}건 요청
                      </p>
                      <p className="break-words text-(--edit-secondary)">
                        {redoPlan.provider === 'agnes-video-2.5-flash' ? 'Agnes Video 2.5 Flash' : redoPlan.provider}
                      </p>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button type="button" className="cursor-pointer px-2 py-1 text-(--edit-secondary)"
                          onClick={() => setRedo(null)} disabled={generating}>취소</button>
                        <button type="button" className={action} disabled={!canRedo || !requestCount}
                          onClick={confirmRedo}>새 버전 만들기</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button type="button" className={`${action} w-full`} disabled={!canRedo || !selectedRedo}
                        onClick={() => selectedRedo && setRedo({ choice: selectedRedo, requestId: crypto.randomUUID() })}>
                        <RotateCcw size={13} aria-hidden /> 선택 클립 다시 만들기
                      </button>
                      {!redoPlan.available ? (
                        <p className="text-(--edit-secondary)">영상 생성 서비스에 연결되면 다시 만들 수 있어요.</p>
                      ) : canRedo && !selectedRedo ? (
                        <p className="text-(--edit-secondary)">이 클립의 기존 영상과 현재 모델을 함께 사용할 수 없어요.</p>
                      ) : null}
                      <button type="button" className="cursor-pointer px-1 py-1 text-(--edit-secondary) underline-offset-4 hover:underline disabled:opacity-45"
                        disabled={!canRedo || !redoPlan.fullRequests}
                        onClick={() => setRedo({ choice: 'full', requestId: crypto.randomUUID() })}>
                        전체 다시 만들기
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </Cell>
        <Gridline
          type="column"
          column={1}
          rowSpan={1}
          className={columnHandle}
          elementRef={(node) => node?.setAttribute('aria-label', '미디어 너비')}
        />
        <Cell column={1} row={0} className={panel}>
          <header className="flex h-11 shrink-0 items-center justify-between gap-2 px-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold">
              <Sparkle size={15} aria-hidden /> 영상 대본
            </h2>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3" data-script-scroll>
            {script ? (
              <StudioScript
                script={script}
                active={active}
                revision={view.scriptRevision}
                draft={draft}
                editable={editable}
                preparing={preparing}
                saving={saving}
                error={saveError}
                music={generatedMusic}
                lyrics={lyrics}
                photoSource={(index) => hasPhoto(index) ? photoSrc(index) : null}
                onPhotoError={markPhotoFailed}
                optionsUrl={view.videoRevision ? url : undefined}
                onChoosePhoto={async (index, id, revision) => {
                  const saved = await onChoosePhoto(index, id, revision);
                  if (saved) {
                    setFailedPhotos(new Set());
                    setNotice('컷의 사진을 저장했어요.');
                  }
                  return saved;
                }}
                onUploadPhoto={view.localPhotoVideo === undefined ? undefined : async (index, file, revision) => {
                  const message = await onUploadPhoto(index, file, revision);
                  if (message === null) {
                    setFailedPhotos(new Set());
                    setNotice('이 컷에 내 사진을 저장했어요.');
                  }
                  return message;
                }}
                onSelect={seek}
                onEdit={editDraft}
                onSave={saveCurrentScript}
              />
            ) : (
              <>
                <h1 className="text-base font-semibold break-keep">{selection.title}</h1>
                {preparing && (
                  <div aria-hidden className="mt-4 space-y-3">
                    <div className="h-3 w-2/3 rounded-sm bg-white/10" />
                    <div className="h-2 w-full rounded-sm bg-white/10" />
                    <div className="h-2 w-4/5 rounded-sm bg-white/10" />
                  </div>
                )}
              </>
            )}
          </div>
          <div className="shrink-0 space-y-2 border-t border-(--edit-separator) px-3 py-2">
            {(preparing || (review && missing > 0)) && (
              <div className="space-y-1.5 py-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-(--edit-secondary)">
                  <span className="inline-flex items-center gap-2">
                    {preparing && <LoaderCircle size={13} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />}
                    {preparationLabel}
                  </span>
                  <span className="font-medium tabular-nums text-[CanvasText]">{preparationPercent}%</span>
                </div>
                <progress aria-label="대본과 사진 준비" max={100} value={preparationPercent}
                  aria-valuetext={`${preparationLabel}, ${preparationPercent}%`}
                  className="block h-1 w-full appearance-none overflow-hidden rounded-full bg-white/10 [&::-moz-progress-bar]:bg-(--edit-accent) [&::-webkit-progress-bar]:bg-white/10 [&::-webkit-progress-value]:bg-(--edit-accent) motion-safe:[&::-webkit-progress-value]:transition-[width]" />
              </div>
            )}
            {view.status === 'SCRIPT_FAILED' && !generating && !error && (
              <p role="alert" className="text-xs text-red-300">
                {view.errorCode === 'SCRIPT_RESPONSE_UNCERTAIN'
                  ? '이전 대본 요청의 결과를 확인할 수 없어요. 다시 시도하면 새 요청이 전송돼요.'
                  : '대본을 만들지 못했어요.'}
              </p>
            )}
            {saving && !draft ? (
              <output className="block text-xs text-(--edit-secondary)">변경 사항 저장 중…</output>
            ) : unassignedPhotos > 0 && editable ? (
              <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs">
                <output>참조 이미지가 필요한 컷 {unassignedPhotos}개</output>
                {!draft && script && (
                  <button type="button" className="cursor-pointer text-(--edit-accent) underline underline-offset-4"
                    onClick={view.localPhotoVideo === undefined ? () => void saveCurrentScript(script) : onRetryPhotos}>
                    이미지 다시 준비
                  </button>
                )}
              </div>
            ) : !preparing && unreadablePhotos > 0 ? (
              <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs">
                <output>사진을 불러오지 못한 컷 {unreadablePhotos}개</output>
                <button type="button" className="cursor-pointer text-(--edit-accent) underline underline-offset-4"
                  onClick={() => setFailedPhotos(new Set())}>
                  사진 다시 불러오기
                </button>
              </div>
            ) : notice && (
              <output className="block text-xs text-(--edit-secondary)">{notice}</output>
            )}
            {missingLyrics && editable && !draft && view.videoRevision && (
              <p className="text-xs text-(--edit-secondary)">가사를 비우면 허밍이 들어간 노래로 만들어요.</p>
            )}
            {draft && (
              <p id={editHintId} className="text-xs text-(--edit-secondary)">수정을 완료하거나 취소한 뒤 영상을 생성할 수 있어요.</p>
            )}
            {cannotGroup && (
              <p className="text-xs text-(--edit-secondary)">현재 영상 모델의 한도 안에서 컷을 묶을 수 없어요.</p>
            )}
            {unsupportedLocalPhotos && editable && (
              <p className="text-xs text-(--edit-secondary)">
                이 서버에서는 AI 이미지와 업로드 사진을 영상 모델에 전달할 수 없어요. 공개 HTTPS 이미지 경로가 필요해요.
              </p>
            )}
            {!!videoPlan?.continuityBreaks?.length && review && (
              <p className="text-xs text-(--edit-secondary)">
                {videoPlan.continuityBreaks.map(timecode).join(' · ')}에서 영상 요청이 나뉘어요.
              </p>
            )}
            {busy && (
              <output className="block text-xs text-(--edit-secondary)">
                {renderingIndices.length > 0 && (
                  <span className="mb-1 block tabular-nums">
                    {attempt ? '새 클립' : '영상'} {renderedClips} / {renderingIndices.length} 완료
                    {' · '}{Math.floor(100 * renderedClips / renderingIndices.length)}%
                  </span>
                )}
                {view.errorCode === 'QUEUE_FULL'
                  ? videoPlan && videoPlan.readySegments === videoPlan.segments.length
                    ? '음악 모델 대기열이 가득 찼어요. 자리가 나면 이어서 요청해요.'
                    : '영상 모델 대기열이 가득 찼어요. 자리가 나면 이어서 요청해요.'
                  : view.totalAssets > 0 && view.readyAssets >= view.totalAssets
                    ? '영상 파일을 합치는 중이에요.'
                    : view.errorCode === 'RESULT_RETRY'
                      ? '접수된 작업의 결과 확인을 다시 시도하고 있어요.'
                      : videoPlan?.segmentStatuses?.includes('SUBMITTED')
                      ? '영상 모델에서 생성 결과를 기다리는 중이에요.'
                      : view.totalAssets > 0 && videoPlan && videoPlan.readySegments === videoPlan.segments.length
                        ? '음악을 생성하는 중이에요.'
                        : '영상 생성 요청을 준비하는 중이에요.'}
              </output>
            )}
            {(error || (!draft && saveError) || view.status === 'VIDEO_FAILED' || view.status === 'VIDEO_UNCERTAIN') && (
              <p role="alert" className="text-xs text-red-300">
                {error || (!draft && saveError) ||
                  (view.status === 'VIDEO_UNCERTAIN'
                    ? '외부 모델의 접수 여부를 확인할 수 없어요.'
                    : view.errorCode === 'MUSIC_FAILED'
                      ? '음악 생성을 완료하지 못했어요. 무음이나 MP3를 선택해 이어서 만들 수 있어요.'
                      : view.errorCode === 'VIDEO_QUOTA_EXHAUSTED'
                        ? '무료 영상 할당량을 다 썼어요. 완성된 클립은 저장되어 있어요.'
                        : '영상 생성을 완료하지 못했어요.')}
              </p>
            )}
            {view.status === 'VIDEO_UNCERTAIN' && view.videoRevision && !audioRecoverable && (
              <details className="text-xs text-(--edit-secondary)">
                <summary className="cursor-pointer">외부 요청 확인</summary>
                <p className="mt-1">제공자 작업 내역에서 해당 요청이 접수되지 않았음을 확인한 경우에만 선택해 주세요.</p>
                <button type="button" className="mt-2 min-h-8 cursor-pointer text-(--edit-accent) underline underline-offset-4"
                  disabled={recovering} onClick={onRecover}>미접수 확인</button>
              </details>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {view.status === 'SCRIPT_FAILED' && !preparing ? (
                <button className={action} type="button" onClick={onRetryScript}>대본 다시 시도</button>
              ) : null}
              {complete && (
                <a className={action} href={url + '/video' + (versionQuery ? versionQuery + '&' : '?') + 'download=true'}>
                  <ArrowDownToLine size={14} aria-hidden /> 영상 다운로드
                </a>
              )}
              {!preparing && script && view.status !== 'SCRIPT_FAILED' && (!complete || view.status === 'VIDEO_FAILED') && (
                <button className={action} type="button" onClick={onGenerate}
                  aria-describedby={draft ? editHintId : undefined}
                  disabled={Boolean(draft) || !review || (view.scriptEditable && missing > 0) || cannotGroup || unsupportedLocalPhotos
                    || (missingLyrics && !view.videoRevision) || busy || uploading || saving || recovering}>
                  {videoPlan?.segmentStatuses?.includes('SUBMITTED') && (
                    <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                  )}
                  {busy ? '영상 만드는 중' : view.status === 'VIDEO_FAILED' ? '영상 다시 시도' : '영상 생성'}
                </button>
              )}
            </div>
          </div>
        </Cell>
        {desktop ? (
          <Gridline
            key="viewer-column"
            type="column"
            column={2}
            rowSpan={1}
            className={columnHandle}
            elementRef={(node) => node?.setAttribute('aria-label', '뷰어 너비')}
          />
        ) : (
          <Gridline
            key="viewer-row"
            type="row"
            row={1}
            className={rowHandle}
            elementRef={(node) => node?.setAttribute('aria-label', '뷰어 높이')}
          />
        )}
        <Cell
          column={desktop ? 2 : 0}
          row={desktop ? 0 : 1}
          columnSpan={desktop ? 1 : 2}
          className={panel}
        >
          <h2 className={heading}>
            <Monitor size={15} /> 뷰어
          </h2>
          <div
            ref={viewer}
            className="relative grid min-h-40 flex-1 place-items-center overflow-hidden bg-black"
          >
            {complete ? (
              <video
                ref={video}
                src={url + '/video' + versionQuery}
                poster={hasPhoto(active) ? photoSrc(active) : undefined}
                aria-label="완성된 홍보 영상"
                playsInline
                preload="metadata"
                crossOrigin="use-credentials"
                onLoadedMetadata={({ currentTarget }) => {
                  currentTarget.currentTime = time;
                }}
                onVolumeChange={({ currentTarget }) =>
                  setVolume(
                    currentTarget.muted
                      ? 0
                      : Math.round(currentTarget.volume * 100)
                  )
                }
                onTimeUpdate={({ currentTarget }) =>
                  setTime(currentTarget.currentTime)
                }
                onSeeked={({ currentTarget }) =>
                  setTime(currentTarget.currentTime)
                }
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                className="absolute inset-0 size-full object-contain"
              >
                <track
                  kind="captions"
                  label="한국어"
                  srcLang="ko"
                  src={url + '/captions' + versionQuery}
                />
              </video>
            ) : hasPhoto(previewPhoto) ? (
              <>
                {/* oxlint-disable-next-line nextjs/no-img-element */}
                <img
                  className="absolute inset-0 size-full object-contain"
                  src={photoSrc(previewPhoto)}
                  alt={cuts[previewPhoto].place + (cuts[previewPhoto].photo?.origin === 'AI' ? ' AI 생성 이미지' : ' 참조 사진')}
                  onError={() => markPhotoFailed(previewPhoto)}
                />
                {previewPhoto !== active && (
                  <span className="absolute bottom-2 left-2 rounded-sm bg-black/80 px-2 py-1 text-xs text-white">
                    컷 {previewPhoto + 1} · {cuts[previewPhoto].place}
                  </span>
                )}
              </>
            ) : preparing ? (
              <LoaderCircle size={26} aria-hidden
                className="animate-spin text-(--edit-secondary) motion-reduce:animate-none" />
            ) : current ? (
              <p className="text-sm text-(--edit-secondary)">
                {current.photo ? '실제 사진을 불러오지 못했어요' : '사용 가능한 실제 사진을 찾지 못했어요'}
              </p>
            ) : <Film size={30} aria-hidden className="text-(--edit-secondary)" />}
          </div>
          <div className="flex h-11 shrink-0 items-center justify-center gap-1 px-2">
            <span className="mr-auto text-xs tabular-nums">
              {frameTimecode(time)}
            </span>
            <button
              type="button"
              className={tool}
              aria-label="이전 프레임"
              onClick={() =>
                seek((video.current?.currentTime ?? time) - 1 / fps)
              }
            >
              <SkipBack size={14} />
            </button>
            <button
              type="button"
              className={tool}
              aria-label={playing ? '일시 정지' : '재생'}
              disabled={!complete}
              onClick={togglePlayback}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              type="button"
              className={tool}
              aria-label="다음 프레임"
              onClick={() =>
                seek((video.current?.currentTime ?? time) + 1 / fps)
              }
            >
              <SkipForward size={14} />
            </button>
            <div className="group relative ml-auto flex items-center">
              <button
                type="button"
                className={tool}
                aria-label="음소거"
                aria-pressed={volume === 0}
                disabled={!complete}
                onClick={() =>
                  changeVolume(volume ? 0 : lastAudibleVolume.current)
                }
              >
                {volume === 0 ? (
                  <VolumeX size={16} />
                ) : volume < 50 ? (
                  <Volume1 size={16} />
                ) : (
                  <Volume2 size={16} />
                )}
              </button>
              <div className="invisible absolute right-0 bottom-full z-20 pb-1 group-hover:visible group-focus-within:visible lg:inset-y-0 lg:right-full lg:pb-0">
                <div className="flex h-8 items-center rounded-full bg-surface-outer/95 px-3 shadow-sm">
                  <input
                    aria-label="음량"
                    aria-valuetext={volume + '%'}
                    type="range"
                    min={0}
                    max={100}
                    value={volume}
                    disabled={!complete}
                    onChange={(event) =>
                      changeVolume(event.currentTarget.valueAsNumber)
                    }
                    className="h-7 w-20 cursor-pointer accent-current focus-visible:outline-(--edit-accent)"
                  />
                </div>
              </div>
            </div>
            <button
              type="button"
              className={tool}
              aria-label="전체 화면"
              onClick={() =>
                void viewer.current?.requestFullscreen?.().catch(() => {})
              }
            >
              <Maximize size={14} />
            </button>
          </div>
        </Cell>
        <Gridline
          type="row"
          row={desktop ? 1 : 2}
          className={rowHandle}
          elementRef={(node) =>
            node?.setAttribute('aria-label', '타임라인 높이')
          }
        />
        <Cell
          column={0}
          columnSpan={desktop ? 3 : 2}
          row={desktop ? 1 : 2}
          className={panel}
        >
          <h2 className={heading}>
            <ListVideo size={16} /> 타임라인
            <span className="ml-auto font-normal text-(--edit-secondary)">
              {videoPlan && (
                <span className="mr-3" title={videoPlan.maximumSeconds && videoPlan.maximumReferences
                  ? `요청당 최대 ${videoPlan.maximumSeconds}초 · 사진 ${videoPlan.maximumReferences}장`
                  : undefined}>
                  영상 요청 {videoPlan.segments.length}회
                </span>
              )}
              {frameTimecode(TOTAL_SECONDS)}
            </span>
          </h2>
          <div className="min-h-0 flex-1 overflow-auto px-4 pb-3">
            <div className="relative min-w-[360px]">
              <div className="relative flex h-7 justify-between border-b border-(--edit-separator) text-[10px] text-(--edit-secondary)">
                {[0, 5, 10, 15, 20, 25, 30].map((s) => (
                  <span key={s}>{timecode(s)}</span>
                ))}
                <input
                  aria-label="타임라인 재생 위치"
                  type="range"
                  min={0}
                  max={TOTAL_SECONDS}
                  step={1 / fps}
                  value={Math.min(time, TOTAL_SECONDS)}
                  onChange={(event) => seek(event.currentTarget.valueAsNumber)}
                  className="absolute inset-0 size-full cursor-crosshair opacity-0 focus-visible:opacity-100"
                />
              </div>
              <ol className="mt-2 flex gap-0.5" aria-label="대본 장면 타임라인">
                {cuts.map((cut, index) => (
                  <li
                    key={cut.startSecond}
                    className="min-w-0 basis-0"
                    style={{ flexGrow: cut.endSecond - cut.startSecond }}
                  >
                    <button
                      type="button"
                      aria-pressed={active === index}
                      title={cut.title}
                      onClick={() => seek(cut.startSecond)}
                      className="relative flex h-12 w-full cursor-pointer items-end overflow-hidden rounded-sm border border-(--edit-separator) bg-[#34343a] bg-cover bg-center text-left aria-pressed:border-(--edit-accent) focus-visible:outline-2 focus-visible:outline-(--edit-accent)"
                      style={
                        hasPhoto(index)
                          ? { backgroundImage: `url(${photoSrc(index)})` }
                          : undefined
                      }
                    >
                      <span className="w-full truncate bg-black/65 px-1.5 py-0.5 text-[10px] text-white">
                        {cut.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {videoPlan && (
                <ol className="mt-1 flex gap-0.5" aria-label="영상 생성 요청 묶음">
                  {videoPlan.segments.map((segment, index) => {
                    const fromCut = segment.shots[0].cutIndex + 1;
                    const toCut = segment.shots[segment.shots.length - 1].cutIndex + 1;
                    const cutRange = fromCut === toCut ? `컷 ${fromCut}` : `컷 ${fromCut}–${toCut}`;
                    const label = `요청 ${index + 1} · ${segment.renderSeconds}초 · ${cutRange}`;
                    return (
                      <li key={segment.startSecond} className="min-w-0 basis-0"
                        style={{ flexGrow: segment.endSecond - segment.startSecond }}>
                        <button type="button" title={label} aria-label={label}
                          onClick={() => seek(segment.startSecond)}
                          className="block h-7 w-full cursor-pointer truncate rounded-sm bg-(--edit-accent)/15 px-1.5 text-left text-[11px] text-[CanvasText] hover:bg-(--edit-accent)/25 focus-visible:outline-(--edit-accent)">
                          {segment.renderSeconds}초 <span className="text-(--edit-secondary)">· {cutRange}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
              <div
                className="pointer-events-none absolute inset-y-0 w-px bg-current"
                aria-hidden
                style={{
                  left:
                    (Math.min(time, TOTAL_SECONDS) / TOTAL_SECONDS) * 100 + '%'
                }}
              >
                <div className="size-2 -translate-x-1/2 rotate-45 bg-current" />
              </div>
            </div>
            <div className="mt-2 flex min-h-8 flex-wrap items-center gap-2 text-xs text-(--edit-secondary)">
              <Music2 size={14} aria-hidden />
              <span>
                {view.uploadedAudio
                  ? '업로드한 MP3'
                  : generatedMusic
                    ? selection.audioMode === 'VOCAL'
                      ? '가사 있는 노래'
                      : '배경음악'
                    : '무음'}
              </span>
              {view.uploadedAudio && (
                // The uploaded music does not provide a caption track.
                // oxlint-disable-next-line jsx-a11y/media-has-caption
                <audio
                  controls
                  aria-label="업로드한 MP3 미리 듣기"
                  crossOrigin="use-credentials"
                  src={url + '/audio'}
                  preload="metadata"
                  className="h-7 min-w-28 max-w-56 flex-1"
                />
              )}
              {audioRecoverable && (
                <>
                  <label className="ml-auto inline-flex min-h-8 cursor-pointer items-center gap-1.5 px-2 has-focus-visible:outline-2 has-focus-visible:outline-(--edit-accent)">
                    <Upload size={14} aria-hidden />
                    {uploading
                      ? '음원 처리 중'
                      : view.uploadedAudio
                        ? 'MP3 바꾸기'
                        : 'MP3 올리기'}
                    <input
                      type="file"
                      accept=".mp3,audio/mpeg"
                      className="sr-only"
                      disabled={uploading || generating || Boolean(draft) || saving || recovering}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        if (file) onAudioChange(file);
                        event.currentTarget.value = '';
                      }}
                    />
                  </label>
                  {view.uploadedAudio && (
                    <button
                      type="button"
                      aria-label="업로드한 MP3 제거"
                      onClick={() => onAudioChange(null)}
                      disabled={uploading || generating || Boolean(draft) || saving || recovering}
                      className={tool}
                    >
                      <X size={15} />
                    </button>
                  )}
                  {view.videoRevision && (generatedMusic || view.uploadedAudio) && (
                    <button type="button" onClick={onMute}
                      disabled={uploading || generating || Boolean(draft) || saving || recovering}
                      className="min-h-8 cursor-pointer px-2 text-(--edit-accent) disabled:opacity-45">
                      무음으로 전환
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </Cell>
      </Grid>
    </section>
  );
}
