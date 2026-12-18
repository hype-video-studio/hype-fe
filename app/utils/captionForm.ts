import { EDITOR_FPS } from '#shared/studio-audio';
import {
  normalizeCaptionTrack,
  type CaptionCue
} from '#shared/studio-timeline';

export type CaptionForm = {
  source: CaptionCue | null;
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
      v.text.length > 300 ||
      ![v.start, v.end].every((n) => n === '' || Number.isFinite(n))
    )
      return null;
    if (v.source !== null) normalizeCaptionTrack([v.source]);
    return v;
  } catch {
    return null;
  }
}
export function replaceCue(track: CaptionCue[], form: CaptionForm) {
  const { start, end, source, text } = form;
  if (!Number.isFinite(start) || !Number.isFinite(end))
    throw Error('시작과 끝 시간을 입력해 주세요.');
  if (source && !track.some((cue) => sameCue(cue, source)))
    throw Error(
      '원래 자막이 변경됐어요. 입력한 문장을 새 자막으로 추가하거나 취소해 주세요.'
    );
  return normalizeCaptionTrack([
    ...track.filter((cue) => !sameCue(cue, source)),
    {
      startFrame: Math.round(Number(start) * EDITOR_FPS),
      endFrame: Math.round(Number(end) * EDITOR_FPS),
      text
    }
  ]);
}
