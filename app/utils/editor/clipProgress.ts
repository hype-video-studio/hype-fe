import type { StudioView, VideoPlan } from '#shared/studio';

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

export function getClipProgress({
  view,
  segments,
  version,
  viewingAttempt,
  submitting,
  photoVideoPending,
  cutCount
}: {
  view: StudioView;
  segments: VideoPlan['segments'] | undefined;
  version: NonNullable<StudioView['renders']>['versions'][number] | undefined;
  viewingAttempt: boolean;
  submitting: boolean;
  photoVideoPending: boolean;
  cutCount: number;
}) {
  const segmentProgress = segments?.map((_, index) => {
    if (version) {
      if (version.replacedSegments.includes(index))
        return clipProgress.replaced;
      return version.legacy ? clipProgress.ready : clipProgress.unchanged;
    }
    if (viewingAttempt && !view.renders?.replacedSegments.includes(index))
      return clipProgress.unchanged;
    return clipProgressFor(view, index, submitting);
  });
  const cutProgress = new Map<number, ClipProgress>();
  if (photoVideoPending && !segments?.length) {
    for (let index = 0; index < cutCount; index++)
      cutProgress.set(index, clipProgress.composing);
  }
  segments?.forEach(({ shots }, index) => {
    const progress = segmentProgress?.[index];
    if (!progress) return;
    for (const { cutIndex } of shots) {
      const current = cutProgress.get(cutIndex);
      // A cut spanning two requests stays pending until both requests finish.
      if (!current || progress.priority > current.priority) {
        cutProgress.set(cutIndex, progress);
      }
    }
  });

  return { segmentProgress, cutProgress };
}
