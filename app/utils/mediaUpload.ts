import type { AudioMedia } from '#shared/studio-audio';
import type { VisualAsset } from '#shared/studio-visual';

type Libraries = { audio: AudioMedia; visual: VisualAsset };

export function isAudioFile(file: File) {
  return /\.(mp3|wav)$/i.test(file.name);
}

const messages = {
  audio: {
    invalid: '20MB 이하의 MP3 또는 WAV 파일을 선택해 주세요.',
    limit: '이 작업에는 음악을 12개까지 올릴 수 있어요.',
    failed:
      '음악을 열지 못했어요. 5분 이하의 MP3 또는 WAV 파일을 확인해 주세요.'
  },
  visual: {
    invalid: '12MB 이하 JPG·PNG 또는 60MB 이하 MP4를 선택해 주세요.',
    limit: '이 작업에 사진과 영상을 12개까지 올릴 수 있어요.',
    failed: '사진이나 영상을 읽을 수 없어요. 파일을 확인해 주세요.'
  }
};

function valid(file: File, library: keyof Libraries) {
  if (!file.size) return false;
  if (library === 'audio') return isAudioFile(file) && file.size <= 20_000_000;
  return /\.mp4$/i.test(file.name)
    ? file.size <= 60_000_000
    : /\.(jpe?g|png)$/i.test(file.name) && file.size <= 12_000_000;
}

// The two libraries share FFmpeg capacity. Submit each file once, in order.
export async function uploadFiles<K extends keyof Libraries>(
  library: K,
  url: string,
  files: File[],
  count: number,
  signal: AbortSignal,
  add: (asset: Libraries[K]) => void
) {
  const message = messages[library];
  let failure = '';
  let succeeded = 0;
  for (const file of files) {
    if (signal.aborted) return '';
    if (count + succeeded >= 12) {
      failure = message.limit;
      break;
    }
    if (!valid(file, library)) {
      failure ||= message.invalid;
      continue;
    }
    try {
      const response = await fetch(
        url + '?name=' + encodeURIComponent(file.name),
        {
          method: 'POST',
          credentials: 'include',
          signal,
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file
        }
      );
      if (signal.aborted) return '';
      if (!response.ok) {
        if ([400, 413, 415, 422].includes(response.status)) {
          failure ||= message.failed;
          continue;
        }
        failure =
          response.status === 409
            ? message.limit
            : response.status === 429
              ? '다른 영상 처리 중이에요. 잠시 후 다시 올려 주세요.'
              : response.status === 401
                ? '로그인한 뒤 다시 시도해 주세요.'
                : message.failed;
        break;
      }
      const asset: Libraries[K] = await response.json();
      if (signal.aborted) return '';
      add(asset);
      succeeded++;
    } catch {
      if (signal.aborted) return '';
      failure = message.failed;
      break;
    }
  }
  return failure && files.length > 1
    ? files.length + '개 중 ' + succeeded + '개를 올렸어요. ' + failure
    : failure;
}
