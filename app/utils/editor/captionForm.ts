import {
  EDITOR_FPS,
  MAX_EDIT_FRAMES,
  TOTAL_FRAMES
} from '#shared/studio-audio';
import {
  normalizeCaptionTrack,
  parseCaptionFile,
  type CaptionCue
} from '#shared/studio-timeline';

export type CaptionForm = {
  source: CaptionCue | null;
  split?: boolean;
  start: number | '';
  end: number | '';
  text: string;
};
export const sameCue = (a: CaptionCue, b: CaptionCue | null) =>
  a.startFrame === b?.startFrame &&
  a.endFrame === b.endFrame &&
  a.text === b.text;

export function readForm(raw: string | null): CaptionForm | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (
      !v ||
      typeof v.text !== 'string' ||
      (v.split != null && typeof v.split !== 'boolean') ||
      v.text.length > 300 ||
      ![v.start, v.end].every((n) => n === '' || Number.isFinite(n))
    )
      return null;
    if (v.source !== null) normalizeCaptionTrack([v.source], MAX_EDIT_FRAMES);
    return v;
  } catch {
    return null;
  }
}
export function replaceCue(
  track: CaptionCue[],
  form: CaptionForm,
  frames = TOTAL_FRAMES
) {
  const { start, end, source, text } = form;
  if (!Number.isFinite(start) || !Number.isFinite(end))
    throw Error('시작과 끝 시간을 입력해 주세요.');
  if (source && !track.some((cue) => sameCue(cue, source)))
    throw Error(
      '원래 자막이 변경됐어요. 입력한 문장을 새 자막으로 추가하거나 취소해 주세요.'
    );
  return normalizeCaptionTrack(
    [
      ...track.filter((cue) => !sameCue(cue, source)),
      ...(form.split && source
        ? [{ ...source, endFrame: Math.round(Number(start) * EDITOR_FPS) }]
        : []),
      {
        startFrame: Math.round(Number(start) * EDITOR_FPS),
        endFrame: Math.round(Number(end) * EDITOR_FPS),
        text,
        ...(source?.style && { style: source.style })
      }
    ],
    frames
  );
}

// A fully captioned film has no blank space for a new cue. Offer a split in place.
export function insertionAt(
  track: CaptionCue[],
  frame: number,
  frames = TOTAL_FRAMES
) {
  if (track.length >= 80 || frame < 0 || frame >= frames) return null;
  const current = track.find(
    (c) => c.startFrame <= frame && frame < c.endFrame
  );
  if (current && current.endFrame - current.startFrame > 1) {
    const boundary =
      frame > current.startFrame
        ? frame
        : Math.floor((current.startFrame + current.endFrame) / 2);
    return { kind: 'split' as const, current, boundary };
  }
  let start = frame;
  for (const cue of track) {
    if (cue.endFrame <= start) continue;
    if (cue.startFrame > start) break;
    start = cue.endFrame;
  }
  if (start >= frames) return null;
  const next = track.find((c) => c.startFrame > start);
  return {
    kind: 'add' as const,
    start,
    end: Math.min(start + 2 * EDITOR_FPS, next?.startFrame ?? frames)
  };
}

export async function readCaptionFile(file: File, frames: number) {
  if (!/\.(vtt|srt)$/i.test(file.name) || file.size > 128_000)
    throw Error('128KB 이하의 SRT 또는 VTT 파일을 선택해 주세요.');
  return parseCaptionFile(await file.text(), frames);
}
