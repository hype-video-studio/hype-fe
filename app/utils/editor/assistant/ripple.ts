import {
  MAX_EDIT_FRAMES,
  endFrame,
  fitAudioFades,
  canPlace
} from '#shared/studio-audio';
import {
  MAX_PICTURE_CLIPS,
  clipFrames,
  fitPictureFades,
  pictureDuration,
  picturePositions,
  splitPicture,
  type PictureClip
} from '#shared/studio-timeline';
import type { FrameRange } from '#shared/edit-assistant';
import { seconds, wholeFor, type EditContext } from './context';
import type { AdvancedEdit } from './advanced';

// All edits use half-open output ranges. Splits keep the original source positions
// so a later save, render, undo or reorder does not re-encode or lose the source.
export function partition(
  clips: PictureClip[],
  range: FrameRange,
  id: () => string
) {
  let result = clips;
  for (const boundary of [range.start, range.end]) {
    const hit = picturePositions(result).find(
      (p) => p.startFrame < boundary && boundary < p.endFrame
    );
    if (!hit) continue;
    const next = splitPicture(result, boundary, id());
    if (result === next)
      throw Error(
        '이 지점은 더 나눌 수 없어요. 가까운 장면 경계를 선택해 주세요.'
      );
    result = next;
  }
  return picturePositions(result);
}

export function ripple(
  ctx: EditContext,
  action: Extract<AdvancedEdit, { kind: 'REMOVE_RANGE' | 'RETIME' }>,
  id: () => string
) {
  const { picture, audio } = ctx;
  const { start, end } = action;
  const length = end - start;
  const before = wholeFor(ctx).end;
  const removing = action.kind === 'REMOVE_RANGE';
  const positions = partition(picture.clips, action, id);
  const spans: {
    start: number;
    end: number;
    output: number;
    frames: number;
  }[] = [];
  let cursor = 0,
    sourceCount = 0;
  const clips: PictureClip[] = [];
  for (const { clip, startFrame: first, endFrame: last } of positions) {
    const included = first >= start && last <= end;
    const source = clip.sourceOutFrame - clip.sourceInFrame;
    let frames = last - first;
    if (included) {
      if (removing) frames = 0;
      else {
        // Round at cumulative boundaries, not once per cut.
        if (action.rate != null) {
          if (
            action.rate < 0.25 ||
            action.rate > 4 ||
            !Number.isFinite(action.rate)
          )
            throw Error('배속은 0.25배에서 4배까지 가능해요.');
          frames =
            Math.round((sourceCount + source) / action.rate) -
            Math.round(sourceCount / action.rate);
        } else {
          const target = action.frames!;
          frames =
            Math.round(((last - start) * target) / length) -
            Math.round(((first - start) * target) / length);
        }
        if (
          !Number.isSafeInteger(frames) ||
          frames < 1 ||
          frames > source * 4 ||
          source > frames * 4 + 2
        )
          throw Error(
            '한 컷이 너무 짧거나 0.25~4배속 범위를 벗어나요. 길이나 속도를 다시 지정해 주세요.'
          );
      }
      sourceCount += source;
    }
    spans.push({ start: first, end: last, output: cursor, frames });
    cursor += frames;
    if (!frames) continue;
    const updated = { ...clip };
    if (frames !== source) updated.playFrames = frames;
    else delete updated.playFrames;
    clips.push(fitPictureFades(updated));
  }
  const durationFrames = pictureDuration(clips);
  if (!durationFrames)
    throw Error(
      '영상을 전부 지울 수 없어요. 남길 장면이 있도록 구간을 선택해 주세요.'
    );
  if (durationFrames > MAX_EDIT_FRAMES || clips.length > MAX_PICTURE_CLIPS)
    throw Error('영상은 최대 120초, 48컷까지 편집할 수 있어요.');
  const map = (at: number) => {
    const span = spans.find((s) => at >= s.start && at < s.end);
    return span
      ? span.output +
          Math.round(
            ((at - span.start) * span.frames) / (span.end - span.start)
          )
      : durationFrames;
  };
  const captions = picture.captions?.flatMap((cue) => {
    const startFrame = map(cue.startFrame),
      endFrame = map(cue.endFrame);
    return endFrame > startFrame ? [{ ...cue, startFrame, endFrame }] : [];
  });
  const markers = picture.markers
    .filter((m) => !removing || m.frame < start || m.frame >= end)
    .map((m) => ({ ...m, frame: map(m.frame) }))
    .filter((m, i, all) => m.frame !== all[i - 1]?.frame);
  const visuals = picture.visuals?.flatMap((c) => {
    const startFrame = map(c.startFrame);
    const asset = ctx.assets?.find((a) => a.id === c.assetId);
    const durationFrames = Math.min(
      map(c.startFrame + c.durationFrames) - startFrame,
      asset ? asset.durationFrames - c.sourceInFrame : c.durationFrames
    );
    return durationFrames > 0 ? [{ ...c, startFrame, durationFrames }] : [];
  });
  // A backing song stays at its original tempo. Shorten or extend its placement
  // to the new boundary without reading past the uploaded recording.
  const music = audio.clips.flatMap((c) => {
    const startFrame = map(c.startFrame);
    const asset = ctx.media.find((m) => m.id === c.mediaId);
    const available =
      (asset?.durationFrames ?? c.sourceInFrame + c.durationFrames) -
      c.sourceInFrame;
    const durationFrames = Math.min(map(endFrame(c)) - startFrame, available);
    return durationFrames > 0
      ? [fitAudioFades({ ...c, startFrame, durationFrames })]
      : [];
  });
  if (
    music.some(
      (c) =>
        !canPlace(
          c,
          music,
          ctx.media.find((m) => m.id === c.mediaId)?.durationFrames ?? 0,
          durationFrames
        )
    )
  )
    throw Error(
      '음원의 길이와 위치가 맞지 않아요. 타임라인에서 확인해 주세요.'
    );
  const now = map(end) - map(start);
  const title = removing
    ? '구간 삭제'
    : action.rate != null
      ? '재생 속도 ' + action.rate + '배'
      : '영상 길이 조절';
  return {
    picture: {
      ...picture,
      clips,
      durationFrames,
      markers,
      ...(captions && { captions }),
      ...(visuals && { visuals })
    },
    audio: { ...audio, clips: music },
    step: {
      action,
      title: title + ' · 자막과 소리 맞춤',
      before: seconds(length) + ' 구간 · 전체 ' + seconds(before),
      after:
        (removing ? '삭제' : seconds(now)) +
        ' · 전체 ' +
        seconds(durationFrames),
      frame: Math.min(start, durationFrames - 1),
      playFrom: Math.max(0, start - 12)
    }
  };
}

export function validPlayback(clip: PictureClip) {
  const length = clip.sourceOutFrame - clip.sourceInFrame;
  return (
    length > 0 &&
    clipFrames(clip) > 0 &&
    clipFrames(clip) <= length * 4 &&
    length <= clipFrames(clip) * 4 + 2
  );
}
