import type { ExportResolution } from '#shared/studio-audio';

export type ExportOptions = {
  burnCaptions: boolean;
  resolution: ExportResolution;
  bundle: boolean;
  version: string | null;
  timelineRevision?: number;
};

export async function requestExport(
  current: string,
  revision: number,
  picture: ExportOptions,
  signal: AbortSignal
) {
  const response = await fetch(current + '/exports', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      revision,
      pictureVersion: picture.version,
      burnCaptions: picture.burnCaptions,
      resolution: picture.resolution,
      timelineRevision: picture.timelineRevision
    }),
    signal
  });
  signal.throwIfAborted();
  if (response.status === 409)
    throw Error(
      '다른 창에서 작업이 변경됐어요. 새로고침해 최신 편집을 확인해 주세요.'
    );
  if (response.status === 429)
    throw Error(
      '다른 영상을 처리하고 있어요. 잠시 후 저장을 다시 눌러 주세요.'
    );
  if (
    response.status === 422 &&
    (await response.json().catch(() => null))?.reason === 'NO_FACES'
  )
    throw Error(
      '지정한 구간에서 얼굴을 찾지 못했어요. 화면 영역을 직접 골라 모자이크해 주세요.'
    );
  if (response.status === 422)
    throw Error(
      '영상이나 음악을 합치지 못했어요. 사용한 파일과 길이를 확인해 주세요.'
    );
  if (!response.ok)
    throw Error('편집 영상을 내보내지 못했어요. 다시 시도해 주세요.');
  const {
    id,
    captions,
    version,
    resolution
  }: {
    id: string;
    captions?: boolean;
    version?: string;
    resolution?: ExportResolution;
  } = await response.json();
  signal.throwIfAborted();
  if ((resolution ?? 'HD') !== picture.resolution)
    throw Error(
      '서버가 선택한 해상도를 지원하지 않아요. 작업실을 업데이트하거나 HD를 선택해 주세요.'
    );
  const video = current + '/exports/' + encodeURIComponent(id);
  return {
    href:
      picture.bundle && version
        ? current + '/versions/' + encodeURIComponent(version) + '/bundle'
        : video,
    caption: captions ? video + '/captions' : null
  };
}
