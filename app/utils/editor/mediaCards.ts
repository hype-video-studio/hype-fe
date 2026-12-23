import type { ScriptCut, StudioView, VideoPlan } from '#shared/studio';
import type { getClipProgress } from './clipProgress';

export function createMediaCards({
  cuts,
  segments,
  status,
  showReferenceMedia,
  hasPhoto,
  progress
}: {
  cuts: ScriptCut[];
  segments: VideoPlan['segments'] | undefined;
  status: StudioView['status'];
  showReferenceMedia: boolean;
  hasPhoto: (index: number) => boolean;
  progress: ReturnType<typeof getClipProgress>;
}) {
  const usedCovers = new Set<string>();
  return !showReferenceMedia && segments?.length
    ? segments.map((segment, index) => {
        const cutIndices = segment.shots.map((shot) => shot.cutIndex);
        const cover =
          cutIndices.find((cutIndex) => {
            const cut = cuts[cutIndex];
            return (
              cut.startSecond >= segment.startSecond &&
              cut.photo &&
              hasPhoto(cutIndex) &&
              !usedCovers.has(cut.photo.url)
            );
          }) ??
          cutIndices.find((cutIndex) => {
            const photo = cuts[cutIndex].photo;
            return photo && hasPhoto(cutIndex) && !usedCovers.has(photo.url);
          }) ??
          cutIndices.find(hasPhoto);
        const source = cover === undefined ? null : cuts[cover].photo;
        if (source) usedCovers.add(source.url);
        const firstCut = cutIndices[0] + 1;
        const lastCut = cutIndices[cutIndices.length - 1] + 1;
        return {
          start: segment.startSecond,
          end: segment.endSecond,
          title: `${status === 'REVIEW' ? '예정 클립' : '영상'} ${index + 1}`,
          detail:
            lastCut === firstCut
              ? `컷 ${firstCut}`
              : `컷 ${firstCut}–${lastCut}`,
          cover,
          photoMessage: cutIndices.some((cutIndex) => cuts[cutIndex].photo)
            ? '사진 불러오기 실패'
            : '사용 가능한 사진 없음',
          progress: progress.segmentProgress?.[index]
        };
      })
    : cuts.map((cut, index) => ({
        start: cut.startSecond,
        end: cut.endSecond,
        title: cut.title,
        detail: null,
        cover: hasPhoto(index) ? index : undefined,
        photoMessage: cut.photo
          ? '사진 불러오기 실패'
          : '사용 가능한 사진 없음',
        progress: progress.cutProgress.get(index)
      }));
}
