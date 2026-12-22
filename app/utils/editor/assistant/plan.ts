import {
  editKinds,
  type EditAction,
  type FrameRange
} from '#shared/edit-assistant';
import { TOTAL_FRAMES, sameAudioEdit } from '#shared/studio-audio';
import {
  MAX_PICTURE_CLIPS,
  MAX_PICTURE_FADE_FRAMES,
  MAX_TIMELINE_MARKERS,
  movePicture,
  normalizeCaptionTrack,
  picturePositions,
  samePictureEdit,
  splitPicture
} from '#shared/studio-timeline';
import { cues, seconds, type EditContext, type EditState } from './context';
import { editMedia } from './media';
import { editTiming } from './timing';
import type { Operation } from './operation';
import { applyAdvanced } from './advanced';
import { editMusic } from './music';

export type EditStep = {
  action: Operation;
  title: string;
  before: string;
  after: string;
  frame: number;
  playFrom?: number;
  track?: number;
};
export type EditPlan = EditState & { steps: EditStep[] };

function invalid(): never {
  throw Error(
    '이 변경은 적용할 수 없어요. 장면과 바꿀 내용을 다시 알려 주세요.'
  );
}

function validate(action: EditAction, frames = TOTAL_FRAMES) {
  const { kind, start, end, value, text } = action;
  if (
    !editKinds.includes(kind) ||
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start >= end ||
    end > frames
  )
    invalid();
  if (['SEEK', 'MARKER', 'SPLIT'].includes(kind) && end !== start + 1)
    invalid();
  if (
    ['ORIGINAL', 'CAPTIONS'].includes(kind) &&
    (start !== 0 || end !== frames)
  )
    invalid();
  if (
    ['ORIGINAL', 'CAPTIONS', 'MUTE'].includes(kind) &&
    value !== 0 &&
    value !== 1
  )
    invalid();
  if (
    ['CAPTION', 'REMOVE_CAPTION', 'MARKER', 'SPLIT', 'SEEK'].includes(kind)
      ? value !== null
      : !Number.isInteger(value)
  )
    invalid();
  if (kind === 'CAPTION' || kind === 'MARKER') {
    if (
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > (kind === 'MARKER' ? 50 : 300) ||
      /[^\P{Cc}\n]/u.test(text) ||
      (kind === 'MARKER' && text.includes('\n'))
    )
      invalid();
  } else if (text !== null) invalid();
}

// Decode the transport shape before creating proposals. Never dispatch a server-supplied method name.
export function readSuggestion(data: unknown, frames = TOTAL_FRAMES) {
  if (
    !data ||
    typeof data !== 'object' ||
    !('actions' in data) ||
    !('question' in data) ||
    Object.keys(data).length !== 2 ||
    !Array.isArray(data.actions) ||
    data.actions.length > 8 ||
    typeof data.question !== 'string' ||
    data.question.length > 200 ||
    Boolean(data.actions.length) === Boolean(data.question.trim())
  )
    invalid();
  const actions: EditAction[] = data.actions.map((a) => {
    if (!a || typeof a !== 'object' || Object.keys(a).length !== 5) invalid();
    validate(a, frames);
    return a;
  });
  return { actions, question: data.question };
}

function replaceText(
  context: EditContext,
  range: FrameRange,
  text: string | null
) {
  const before: string[] = [];
  const next = cues(context).flatMap((cue) => {
    if (cue.endFrame <= range.start || range.end <= cue.startFrame)
      return [cue];
    before.push(cue.text);
    return [
      ...(cue.startFrame < range.start
        ? [{ ...cue, endFrame: range.start }]
        : []),
      ...(cue.endFrame > range.end ? [{ ...cue, startFrame: range.end }] : [])
    ];
  });
  const style = cues(context).find(
    (c) => c.startFrame < range.end && c.endFrame > range.start
  )?.style;
  if (text)
    next.push({
      startFrame: range.start,
      endFrame: range.end,
      text,
      ...(style && { style })
    });
  else if (!before.length) throw Error('이 구간에는 지울 자막이 없어요.');
  return {
    before: before.join(' / ') || '없음',
    captions: normalizeCaptionTrack(next, context.picture.durationFrames)
  };
}

function perform(context: EditContext, action: Operation, id: () => string) {
  if ('tool' in action) return applyAdvanced(context, action, id);
  if ('delta' in action) return editTiming(context, action);
  if (action.kind === 'VISUAL' || action.kind === 'SONG')
    return editMedia(context, action, id);
  const { picture, audio } = context;
  const { start, end } = action;
  const step = (
    title: string,
    before: string,
    after: string,
    changes: Partial<EditState>,
    frame = start
  ) => ({
    picture,
    audio,
    ...changes,
    step: { action, title, before, after, frame }
  });
  if (action.kind === 'SWAP') {
    const { first, last } = action;
    const positions = picturePositions(picture.clips);
    if (
      first >= last ||
      positions[first]?.startFrame !== start ||
      positions[last]?.endFrame !== end
    )
      invalid();
    const clips = picture.clips.slice();
    [clips[first], clips[last]] = [clips[last]!, clips[first]!];
    return step(
      '장면 맞바꾸기 · 음악과 직접 쓴 자막 위치 유지',
      first + 1 + '번 · ' + (last + 1) + '번',
      last + 1 + '번 · ' + (first + 1) + '번',
      { picture: { ...picture, clips } }
    );
  }
  validate(action, picture.durationFrames);
  const { kind, value, text } = action;
  switch (kind) {
    case 'VOLUME':
    case 'MUTE':
    case 'MUSIC_IN':
    case 'MUSIC_OUT': {
      const music = editMusic(context, action, id);
      const result = step(
        music.title,
        music.before,
        music.after,
        { audio: music.audio },
        kind === 'MUSIC_OUT' ? Math.max(start, end - value!) : start
      );
      return { ...result, step: { ...result.step, track: music.track } };
    }
    case 'ORIGINAL':
    case 'CAPTIONS': {
      const original = kind === 'ORIGINAL';
      const was = original
        ? audio.keepOriginal
        : picture.captionsEnabled !== false;
      if (!original && value && !cues(context).length)
        throw Error('아직 자막이 없어요. 넣고 싶은 문구를 알려 주세요.');
      return step(
        original ? '현장음' : '전체 자막',
        was ? '켜짐' : '꺼짐',
        value ? '켜짐' : '꺼짐',
        original
          ? { audio: { ...audio, keepOriginal: !!value } }
          : { picture: { ...picture, captionsEnabled: !!value } },
        context.frame
      );
    }
    case 'CAPTION':
    case 'REMOVE_CAPTION': {
      const { captions, before } = replaceText(context, action, text);
      const enabling = !!text && picture.captionsEnabled === false;
      return step(
        enabling ? '자막 추가 · 전체 자막 켜기' : '자막',
        before,
        text || '삭제',
        {
          picture: {
            ...picture,
            captions,
            ...(enabling ? { captionsEnabled: true } : {})
          }
        }
      );
    }
    case 'MARKER': {
      const markers = picture.markers.filter((m) => m.frame !== start);
      const old = picture.markers.find((m) => m.frame === start);
      if (markers.length >= MAX_TIMELINE_MARKERS)
        throw Error('표시는 24개까지 넣을 수 있어요.');
      markers.push({ frame: start, label: text!.trim() });
      markers.sort((a, b) => a.frame - b.frame);
      return step('타임라인 표시', old?.label || '없음', text!, {
        picture: { ...picture, markers }
      });
    }
    case 'SPLIT': {
      const clips = splitPicture(picture.clips, start, id());
      if (clips === picture.clips)
        throw Error('이미 나뉜 지점이거나 장면 수가 한도에 도달했어요.');
      return step(
        '장면 나누기',
        picture.clips.length + '개',
        clips.length + '개',
        { picture: { ...picture, clips } }
      );
    }
    case 'MOVE':
    case 'FADE_IN':
    case 'FADE_OUT': {
      const index = picturePositions(picture.clips).findIndex(
        (p) => p.startFrame === start && p.endFrame === end
      );
      const clip = picture.clips[index];
      if (!clip || value === null) invalid();
      if (kind === 'MOVE') {
        if (value < 1 || value > picture.clips.length) invalid();
        const clips = movePicture(
          picture.clips,
          clip.id,
          value > index + 1 ? value : value - 1
        );
        return step(
          '장면 순서 · 음악과 직접 쓴 자막 위치 유지',
          index + 1 + '번째',
          value + '번째',
          { picture: { ...picture, clips } },
          picturePositions(clips)[value - 1]!.startFrame
        );
      }
      const field = kind === 'FADE_IN' ? 'fadeInFrames' : 'fadeOutFrames';
      const next = { ...clip, [field]: value };
      if (
        value < 0 ||
        value > MAX_PICTURE_FADE_FRAMES ||
        (next.fadeInFrames ?? 0) + (next.fadeOutFrames ?? 0) >= end - start
      )
        throw Error('화면 효과는 장면보다 짧게, 최대 2초까지 쓸 수 있어요.');
      return step(
        kind === 'FADE_IN' ? '화면이 서서히 밝아짐' : '화면이 서서히 어두워짐',
        seconds(clip[field] ?? 0),
        seconds(value),
        {
          picture: {
            ...picture,
            clips: picture.clips.map((c) => (c === clip ? next : c))
          }
        },
        kind === 'FADE_IN' ? start : Math.max(start, end - value - 1)
      );
    }
    case 'SEEK':
      return step('재생 위치', seconds(context.frame), seconds(start), {});
  }
}

export function buildPlan(
  context: EditContext,
  actions: Operation[],
  id = () => crypto.randomUUID()
): EditPlan {
  // A local pass can add a title and both fades per clip, including a
  // checkbox-selected subset. readSuggestion still caps remote batches at 8.
  const other = actions.filter(
    (a) => !['CAPTION', 'FADE_IN', 'FADE_OUT'].includes(a.kind)
  );
  if (other.length > 8 || actions.length - other.length > MAX_PICTURE_CLIPS * 3)
    throw Error(
      '한 번에 편집할 항목이 너무 많아요. 장면별 자막·전환 외에는 최대 8개씩 요청해 주세요.'
    );
  if (
    actions.length > 1 &&
    actions.some((a) =>
      [
        'MOVE',
        'SWAP',
        'SPLIT',
        'SEEK',
        'ROLL',
        'REMOVE_RANGE',
        'RETIME'
      ].includes(a.kind)
    )
  )
    throw Error(
      '장면을 나누거나 경계, 순서, 재생 위치를 바꿀 때는 하나씩 요청해 주세요.'
    );
  let state: EditState = { picture: context.picture, audio: context.audio };
  const steps: EditStep[] = [];
  for (const action of actions) {
    const { picture, audio, step } = perform(
      { ...context, ...state },
      action,
      id
    );
    if (
      action.kind === 'SEEK' ||
      !samePictureEdit(state.picture, picture) ||
      !sameAudioEdit(state.audio, audio)
    ) {
      steps.push(step);
      state = { picture, audio };
    }
  }
  // A paused fade-in should show the subject, even when a title and the fade
  // are separate steps. Play from the exact original boundary on preview.
  const positions = picturePositions(state.picture.clips);
  for (const step of steps) {
    const a = step.action;
    if (a.kind === 'FADE_OUT' && a.value) {
      step.playFrom = step.frame;
      step.frame = a.end - Math.ceil(a.value * 0.8) - 1;
    } else if (
      a.kind === 'FADE_IN' ||
      a.kind === 'CAPTION' ||
      a.kind === 'LOOK' ||
      a.kind === 'CAPTION_STYLE' ||
      a.kind === 'CANVAS' ||
      a.kind === 'VISUAL'
    ) {
      const shot = positions.find(
        (p) => step.frame >= p.startFrame && step.frame < p.endFrame
      );
      const fade = shot?.clip.fadeInFrames;
      if (shot && fade && step.frame < shot.startFrame + fade) {
        step.playFrom = step.frame;
        step.frame = Math.min(a.end - 1, shot.startFrame + fade);
      }
    }
  }
  return { ...state, steps };
}
