import {
  EDITOR_FPS,
  MAX_EDIT_FRAMES,
  TOTAL_FRAMES
} from '#shared/studio-audio';

export const SPEECH_RATE = 16000;
const sampleAt = (frame: number) =>
  Math.round((frame * SPEECH_RATE) / EDITOR_FPS);
export type SoundSpan = {
  startFrame: number;
  sourceInFrame: number;
  durationFrames: number;
};
export type SoundSource = {
  label: string;
  url: string;
  spans: SoundSpan[];
  prepare?: () => Promise<string | null>;
  signature?: string | null;
};

// Conform trimmed/repeated source segments to the same frames as the editor.
// Overlapping copies of the same recording are mixed, never concatenated.
export function conformAudio(
  channels: Float32Array[],
  spans: SoundSpan[],
  frames = TOTAL_FRAMES
) {
  const max = sampleAt(Math.min(frames, MAX_EDIT_FRAMES));
  const length = channels[0]?.length ?? 0;
  if (!length) throw Error('오디오 트랙이 없어요.');
  const placements = spans.length
    ? spans
    : [{ startFrame: 0, sourceInFrame: 0, durationFrames: frames }];
  const out = new Float32Array(max);
  let end = 0;
  for (const span of placements) {
    const from = sampleAt(span.sourceInFrame);
    const where = sampleAt(span.startFrame);
    const size = Math.min(
      length - from,
      sampleAt(span.startFrame + span.durationFrames) - where,
      max - where
    );
    if (size <= 0 || from < 0 || where < 0) continue;
    end = Math.max(end, where + size);
    for (const ch of channels) {
      for (let i = 0; i < size; i++)
        out[where + i] += ch[from + i] / channels.length;
    }
  }
  if (end < SPEECH_RATE * 0.3)
    throw Error('알아들을 수 있는 말소리가 너무 짧아요.');
  let peak = 0,
    energy = 0;
  for (const value of out) {
    peak = Math.max(peak, Math.abs(value));
    energy += value * value;
  }
  if (!(peak > 0.002 && Math.sqrt(energy / end) > 0.00025))
    throw Error('소리가 거의 없어요. 말소리가 녹음된 파일로 시도해 주세요.');
  const gain = Math.min(8, 0.92 / peak);
  for (let i = 0; i < end; i++) out[i] *= gain;
  return out.slice(0, end);
}

function duration(blob: Blob, signal: AbortSignal) {
  return new Promise<number>((resolve, reject) => {
    const media = document.createElement('audio');
    const url = URL.createObjectURL(blob);
    const finish = (seconds: number) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', fail);
      media.onloadedmetadata = null;
      media.onerror = null;
      media.removeAttribute('src');
      media.load();
      URL.revokeObjectURL(url);
      if (Number.isFinite(seconds) && seconds > 0) resolve(seconds);
      else
        reject(
          Error('오디오 정보를 읽지 못했어요. MP3나 WAV 파일로 시도해 주세요.')
        );
    };
    const fail = () => finish(0);
    const timer = setTimeout(fail, 8000);
    signal.addEventListener('abort', fail, { once: true });
    media.preload = 'metadata';
    media.onloadedmetadata = () => finish(media.duration);
    media.onerror = fail;
    media.src = url;
  });
}

export async function decodeSpeech(
  source: File | SoundSource,
  signal: AbortSignal,
  frames = TOTAL_FRAMES
) {
  const maxBytes = 96 * 1024 * 1024;
  let blob: Blob;
  let spans: SoundSpan[] = [];
  if (source instanceof File) blob = source;
  else {
    const path = source.prepare ? await source.prepare() : source.url;
    signal.throwIfAborted();
    if (!path)
      throw Error('속도가 바뀐 영상을 미리 재생한 뒤 다시 시도해 주세요.');
    const url = new URL(path, location.href);
    if (url.origin !== location.origin)
      throw Error('현재 작업실의 소리만 불러올 수 있어요.');
    const response = await fetch(url, {
      signal,
      mode: 'same-origin',
      credentials: 'same-origin',
      cache: 'no-store'
    });
    if (!response.ok)
      throw Error(
        '선택한 소리를 불러오지 못했어요. 파일을 직접 선택해 주세요.'
      );
    if (Number(response.headers.get('content-length')) > maxBytes) {
      await response.body?.cancel();
      throw Error('96MB 이내의 파일로 시도해 주세요.');
    }
    blob = await response.blob();
    spans = source.prepare ? [] : source.spans;
  }
  signal.throwIfAborted();
  if (!blob.size || blob.size > maxBytes)
    throw Error('96MB 이내의 파일로 시도해 주세요.');
  const seconds = await duration(blob, signal);
  if (seconds > 300) throw Error('5분 이내로 잘라서 다시 시도해 주세요.');
  signal.throwIfAborted();
  const context = new OfflineAudioContext(1, 1, SPEECH_RATE);
  const raw = await blob.arrayBuffer();
  signal.throwIfAborted();
  const decoded = await context.decodeAudioData(raw).catch(() => {
    throw Error(
      '소리를 분리할 수 없어요. 말소리가 있는 MP3 또는 WAV를 선택해 주세요.'
    );
  });
  signal.throwIfAborted();
  if (decoded.sampleRate !== SPEECH_RATE)
    throw Error('이 브라우저에서 음성 형식을 변환할 수 없어요.');
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
    decoded.getChannelData(i)
  );
  return conformAudio(channels, spans, frames);
}

export function waveFile(
  samples: Float32Array,
  sampleRate: number,
  channels = 1
) {
  const bytes = samples.length * 2;
  const data = new ArrayBuffer(44 + bytes);
  const writer = new DataView(data);
  function tag(offset: number, value: string) {
    for (let n = 0; n < value.length; n++)
      writer.setUint8(offset + n, value.charCodeAt(n));
  }
  tag(0, 'RIFF');
  writer.setUint32(4, 36 + bytes, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  writer.setUint32(16, 16, true);
  writer.setUint16(20, 1, true);
  writer.setUint16(22, channels, true);
  writer.setUint32(24, sampleRate, true);
  writer.setUint32(28, sampleRate * channels * 2, true);
  writer.setUint16(32, channels * 2, true);
  writer.setUint16(34, 16, true);
  tag(36, 'data');
  writer.setUint32(40, bytes, true);
  for (let i = 0; i < samples.length; i++)
    writer.setInt16(
      44 + 2 * i,
      Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767),
      true
    );
  return new Blob([data], { type: 'audio/wav' });
}
