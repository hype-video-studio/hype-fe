import type { FrameRange } from '#shared/edit-assistant';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import { normalizeCaptionTrack, rollPicture } from '#shared/studio-timeline';
import { insertionAt } from '~/utils/editor/captionForm';
import {
  at,
  cues,
  overlaps,
  scenes,
  seconds,
  wholeFor,
  type EditContext
} from './context';

export type TimingEdit = FrameRange & {
  kind:
    | 'SHIFT_CAPTION'
    | 'SPLIT_CAPTION'
    | 'RESET_CAPTIONS'
    | 'ROLL'
    | 'REMOVE_MARKER';
  delta: number;
};

export function timingRequest(
  s: string,
  ctx: EditContext,
  point: () => number,
  scene: () => FrameRange
): TimingEdit | undefined {
  if (/마커|책갈피|타임라인표시/.test(s) && /빼|없애|삭제|지워|제거/.test(s)) {
    if (/전부|모든|전체/.test(s))
      throw Error('지울 마커의 시간을 하나씩 알려 주세요.');
    return { kind: 'REMOVE_MARKER', ...at(point()), delta: 0 };
  }
  const subtitle = /자막|문구|캡션/.test(s);
  if (subtitle && /자동자막복원|원래자막으로|기본자막복원/.test(s))
    return { kind: 'RESET_CAPTIONS', ...wholeFor(ctx), delta: 0 };
  if (subtitle && /분할|나눠|나누기|쪼개/.test(s))
    return { kind: 'SPLIT_CAPTION', ...at(point()), delta: 0 };
  const join = /경계|컷끝|장면끝|컷의끝|장면의끝/.test(s);
  if (!subtitle && !join) return;
  const earlier = /앞당|당겨|앞으로|빠르게|일찍|왼쪽|먼저/.test(s);
  const later = /뒤로|늦춰|늦게|오른쪽|미뤄|밀어/.test(s);
  // In “5초 자막을 1초 앞당겨” the first timestamp selects the cue.
  const cueAt =
    subtitle &&
    s.match(/(\d+(?:\.\d+)?)초(?:에있는|에나오는|의|에)?(?:자막|문구|캡션)/);
  const amount = (cueAt ? s.replace(cueAt[0], '') : s).match(
    /(\d+(?:\.\d+)?|한|두|세)(초|프레임|칸)/
  );
  if (earlier === later || !amount) return;
  const quantity =
    ({ 한: 1, 두: 2, 세: 3 } as Record<string, number>)[amount[1]!] ??
    Number(amount[1]);
  const delta =
    (earlier ? -1 : 1) * Math.round(quantity * (amount[2] === '초' ? fps : 1));
  if (!delta || Math.abs(delta) >= wholeFor(ctx).end)
    throw Error('1프레임 이상, 현재 영상 길이보다 짧게 이동할 수 있어요.');
  if (!subtitle) return { kind: 'ROLL', ...scene(), delta };
  const range = cueAt
    ? at(Math.round(Number(cueAt[1]) * fps))
    : /전체|전부|모든/.test(s)
      ? wholeFor(ctx)
      : /컷|장면|씬/.test(s)
        ? scene()
        : at(ctx.frame);
  return { kind: 'SHIFT_CAPTION', ...range, delta };
}

export function editTiming(ctx: EditContext, action: TimingEdit) {
  const { picture, audio } = ctx;
  const { kind, start, end, delta } = action;
  const change = (
    title: string,
    before: string,
    after: string,
    patch: Partial<typeof picture>,
    frame = start
  ) => ({
    picture: { ...picture, ...patch },
    audio,
    step: { action, title, before, after, frame }
  });
  if (kind === 'REMOVE_MARKER') {
    const marker = picture.markers.find((m) => m.frame === start);
    if (!marker)
      throw Error('이 위치에 마커가 없어요. 지울 마커의 시간을 확인해 주세요.');
    return change('타임라인 표시', marker.label, '삭제', {
      markers: picture.markers.filter((m) => m !== marker)
    });
  }
  if (kind === 'ROLL') {
    const index = scenes(ctx).findIndex(
      (c) => c.start === start && c.end === end
    );
    const old = picture.clips;
    const clips = rollPicture(old, index, delta);
    if (
      clips === old ||
      clips[index]!.sourceOutFrame - old[index]!.sourceOutFrame !== delta
    )
      throw Error(
        '이어지는 두 장면 사이에서만 경계를 바꿀 수 있어요. 위치와 이동 시간을 확인해 주세요.'
      );
    return change(
      '컷 경계',
      seconds(end),
      seconds(end + delta),
      { clips },
      end + delta
    );
  }
  const track = cues(ctx);
  if (kind === 'RESET_CAPTIONS') {
    const reset = { ...picture, captions: null };
    const count = cues({ ...ctx, picture: reset }).length;
    return change(
      '전체 자막 복원',
      '현재 자막 ' + track.length + '개',
      count ? '기본 자막 ' + count + '개' : '기본 자막 없음',
      { captions: null }
    );
  }
  if (kind === 'SPLIT_CAPTION') {
    const insert = insertionAt(track, start, picture.durationFrames);
    if (insert?.kind !== 'split')
      throw Error('나눌 수 있는 자막 위로 재생 위치를 옮겨 주세요.');
    const { current, boundary } = insert;
    const next = track.flatMap((c) =>
      c === current
        ? [
            { ...c, endFrame: boundary },
            { ...c, startFrame: boundary }
          ]
        : [c]
    );
    return change(
      '자막 나누기',
      track.length + '개',
      next.length + '개 · ' + seconds(boundary),
      { captions: normalizeCaptionTrack(next, wholeFor(ctx).end) },
      boundary
    );
  }
  const selected = track.filter((c) =>
    overlaps({ start: c.startFrame, end: c.endFrame }, action)
  );
  if (!selected.length)
    throw Error(
      '이 위치에 이동할 자막이 없어요. 재생 위치나 장면을 먼저 골라 주세요.'
    );
  const shifted = track.map((c) =>
    selected.includes(c)
      ? { ...c, startFrame: c.startFrame + delta, endFrame: c.endFrame + delta }
      : c
  );
  const first = selected[0]!.startFrame;
  return change(
    '자막 ' + selected.length + '개 이동',
    seconds(first),
    seconds(first + delta),
    { captions: normalizeCaptionTrack(shifted, wholeFor(ctx).end) },
    first + delta
  );
}
