import type { FrameRange } from '#shared/edit-assistant';
import {
  normalizeCaptionTrack,
  type Canvas,
  type CaptionStyle,
  type PictureLook
} from '#shared/studio-timeline';
import { cues, wholeFor, type EditContext, type EditState } from './context';
import { partition, ripple, validPlayback } from './ripple';

export type AdvancedEdit = FrameRange & { tool: 'editor' } & (
    | { kind: 'REMOVE_RANGE' }
    | { kind: 'RETIME'; rate?: number; frames?: number }
    | {
        kind: 'LOOK';
        look: PictureLook;
        title: string;
        reset?: 'color' | 'mosaic' | 'stabilize';
      }
    | { kind: 'CAPTION_STYLE'; style: CaptionStyle; reset?: boolean }
    | { kind: 'CANVAS'; canvas: Canvas }
    | { kind: 'MIX'; keepOriginal: boolean }
  );

const aspects = {
  PORTRAIT: '세로 9:16',
  LANDSCAPE: '가로 16:9',
  SQUARE: '정사각형 1:1'
};
const positions = { TOP: '위', CENTER: '가운데', BOTTOM: '아래' };
const fonts = { SANS: '고딕', SERIF: '명조', BOLD: '굵게' };
const colors: Record<string, string> = {
  '#FFFFFF': '흰색',
  '#FFDE36': '노란색',
  '#FF4949': '빨간색',
  '#56C0FF': '하늘색',
  '#3680FF': '파란색',
  '#000000': '검은색',
  '#5EE986': '초록색',
  '#FFA640': '주황색',
  '#FF94D2': '분홍색',
  '#C18AFF': '보라색'
};
export const captionColors = colors;
function description(style: CaptionStyle = {}) {
  return [
    colors[style.color ?? '#FFFFFF'] ?? style.color,
    (style.size ?? 30) + 'px',
    positions[style.position ?? 'BOTTOM'],
    fonts[style.font ?? 'SANS'],
    style.box === false ? '배경 없음' : '배경 켬'
  ].join(' · ');
}
const masks = {
  FULL: '전체',
  FACES: '감지한 얼굴',
  TOP: '상단',
  CENTER: '중앙',
  BOTTOM: '하단',
  LEFT: '왼쪽',
  RIGHT: '오른쪽'
};
function effect(look: PictureLook = {}) {
  const values = [
    look.brightness != null && '밝기 ' + look.brightness,
    look.contrast != null && '대비 ' + look.contrast + '%',
    look.saturation != null && '채도 ' + look.saturation + '%',
    look.warmth != null && '온기 ' + look.warmth,
    look.stabilize && '흔들림 보정',
    look.mosaic && masks[look.mosaic] + ' 모자이크'
  ];
  return values.filter(Boolean).join(' · ') || '원본';
}
export function applyAdvanced(
  ctx: EditContext,
  action: AdvancedEdit,
  id: () => string
) {
  const { picture, audio } = ctx;
  const { start, end } = action;
  const whole = wholeFor(ctx);
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end > whole.end ||
    start >= end
  )
    throw Error('영상 안에서 편집할 구간을 지정해 주세요.');
  const change = (
    title: string,
    before: string,
    after: string,
    next: Partial<EditState>,
    frame = start
  ) => ({
    picture,
    audio,
    ...next,
    step: { action, title, before, after, frame }
  });
  switch (action.kind) {
    case 'RETIME':
    case 'REMOVE_RANGE':
      return ripple(ctx, action, id);
    case 'CANVAS':
      return change(
        '화면 비율',
        aspects[picture.canvas ?? 'PORTRAIT'],
        aspects[action.canvas] +
          (action.canvas === 'PORTRAIT' ? '' : ' · 여백은 흐린 배경'),
        { picture: { ...picture, canvas: action.canvas } },
        ctx.frame
      );
    case 'MIX':
      return change(
        '전체 소리',
        audio.keepOriginal ? '현장음 켬' : '현장음 끔',
        action.keepOriginal ? '현장음만 남기기' : '모든 소리 끔',
        {
          audio: {
            ...audio,
            keepOriginal: action.keepOriginal,
            clips: audio.clips.map((c) => ({ ...c, muted: true }))
          }
        },
        ctx.frame
      );
    case 'CAPTION_STYLE': {
      const previous = new Set<string>(),
        updated = new Set<string>();
      const captions = cues(ctx).flatMap((c) => {
        if (c.startFrame >= end || c.endFrame <= start) return [c];
        const current = {
          ...c,
          startFrame: Math.max(c.startFrame, start),
          endFrame: Math.min(c.endFrame, end)
        };
        if (action.reset) delete current.style;
        else current.style = { ...c.style, ...action.style };
        previous.add(description(c.style));
        updated.add(description(current.style));
        return [
          ...(c.startFrame < start ? [{ ...c, endFrame: start }] : []),
          current,
          ...(c.endFrame > end ? [{ ...c, startFrame: end }] : [])
        ];
      });
      if (!updated.size)
        throw Error(
          '이 구간에는 자막이 없어요. “장면마다 자막 넣어 줘”로 문구를 만든 다음 스타일을 바꿔 주세요.'
        );
      const first = captions.find(
        (c) => c.startFrame >= start && c.startFrame < end
      )!;
      return change(
        '자막 스타일',
        previous.size === 1 ? [...previous][0]! : '여러 스타일',
        updated.size === 1
          ? [...updated][0]!
          : '여러 스타일 · ' + description(action.style),
        {
          picture: {
            ...picture,
            captionsEnabled: true,
            captions: normalizeCaptionTrack(captions, whole.end)
          }
        },
        first.startFrame
      );
    }
    case 'LOOK': {
      const previous = new Set<string>(),
        updated = new Set<string>();
      const clips = partition(picture.clips, action, id).map(
        ({ clip, startFrame, endFrame }) => {
          if (startFrame < start || endFrame > end) return clip;
          const look = { ...clip.look, ...action.look };
          if (action.reset === 'color') {
            delete look.brightness;
            delete look.contrast;
            delete look.saturation;
            delete look.warmth;
          } else if (action.reset) delete look[action.reset];
          previous.add(effect(clip.look));
          updated.add(effect(look));
          const next = { ...clip };
          if (Object.keys(look).length) next.look = look;
          else delete next.look;
          return next;
        }
      );
      if (!clips.every(validPlayback))
        throw Error(
          '이 배속으로는 편집 경계를 나눌 수 없어요. 장면 전체를 지정해 주세요.'
        );
      const title =
        action.look.mosaic === 'FACES'
          ? '얼굴 모자이크 · 미리 재생으로 누락 확인'
          : action.title;
      return change(
        title,
        previous.size === 1 ? [...previous][0]! : '여러 효과',
        updated.size === 1 ? [...updated][0]! : effect(action.look),
        { picture: { ...picture, clips } }
      );
    }
  }
}
