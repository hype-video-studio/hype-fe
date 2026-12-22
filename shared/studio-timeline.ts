import { EDITOR_FPS, TOTAL_FRAMES } from './studio-audio';
import type { Script } from './studio';
import type { VisualClip } from './studio-visual';

export const MAX_PICTURE_CLIPS = 48;
export const MAX_TIMELINE_MARKERS = 24;
export const MAX_PICTURE_FADE_FRAMES = 48;
export const PICTURE_MEDIA_DRAG = 'application/x-hype-picture-clip';
export const STORYBOARD_MEDIA_DRAG = 'application/x-hype-storyboard-cut';
export const CAPTION_MEDIA_DRAG = 'application/x-hype-caption-cue';

// A 24 fps boundary is not always representable on the browser's microsecond clock.
const MICROSECONDS = 1_000_000;
export function frameAtTime(seconds: number) {
  return Math.floor((seconds + 1 / MICROSECONDS) * EDITOR_FPS);
}
export function mediaSeekTime(seconds: number) {
  const ticks = seconds * MICROSECONDS;
  // Allow for truncation when a decimal timestamp is converted back to ticks.
  return Number.isInteger(ticks)
    ? seconds
    : (Math.ceil(ticks) + 1) / MICROSECONDS;
}

export type PictureMediaDrag = { scope: string } & (
  { id: string } | { sourceRange: [number, number] }
);
export type StoryboardMediaDrag = { scope: string; indices: number[] };

export type Canvas = 'PORTRAIT' | 'LANDSCAPE' | 'SQUARE';
export type PictureLook = {
  brightness?: number;
  contrast?: number;
  saturation?: number;
  warmth?: number;
  stabilize?: boolean;
  mosaic?: 'FULL' | 'FACES' | 'TOP' | 'CENTER' | 'BOTTOM' | 'LEFT' | 'RIGHT';
};
export type CaptionStyle = {
  color?: string;
  size?: number;
  position?: 'TOP' | 'CENTER' | 'BOTTOM';
  font?: 'SANS' | 'SERIF' | 'BOLD';
  box?: boolean;
};
export type PictureClip = {
  id: string;
  cutIndex: number;
  sourceInFrame: number;
  sourceOutFrame: number;
  playFrames?: number;
  look?: PictureLook;
  fadeInFrames?: number | null;
  fadeOutFrames?: number | null;
};

export type TimelineMarker = { frame: number; label: string };
export type CaptionCue = {
  startFrame: number;
  endFrame: number;
  text: string;
  style?: CaptionStyle;
};
export type CaptionDrag = { startFrame: number; scope: string };

export type PictureArrangement = {
  revision: number;
  clips: PictureClip[];
  markers: TimelineMarker[];
  captions?: CaptionCue[] | null;
  captionsEnabled?: boolean;
  visuals?: VisualClip[];
  durationFrames?: number;
  canvas?: Canvas;
};

export type PictureSourceCut = {
  title: string;
  caption: string;
  photo?: boolean;
  scriptIndex?: number;
  scene?: string;
  startFrame: number;
  endFrame: number;
};

export type PictureTimelineView = {
  sourceCuts: PictureSourceCut[];
  original: PictureArrangement;
  arrangement: PictureArrangement;
};

// The production script still describes two physical videos. Use the server's
// frame boundaries in both the read-only script and the source thumbnail list.
export function sceneScript(
  script: Script | null,
  sources?: PictureSourceCut[]
): Script | null {
  if (
    !script ||
    !sources?.length ||
    sources.some(
      (cut) => cut.scriptIndex == null || !script.cuts[cut.scriptIndex]
    )
  )
    return script;
  return {
    ...script,
    cuts: sources.map((source) => {
      const original = script.cuts[source.scriptIndex!];
      return {
        ...original,
        scene: source.scene || original.scene,
        title: source.title,
        startSecond: source.startFrame / EDITOR_FPS,
        endSecond: source.endFrame / EDITOR_FPS
      };
    })
  };
}

// Older drafts and saves refer to generation parts 0 and 1. Preserve manual
// boundaries and fades, expanding only intact parts, in their playback order.
export function restoreSceneCuts(
  view: PictureTimelineView,
  edit: PictureArrangement
) {
  const { sourceCuts, original } = view;
  if (
    edit.durationFrames != null ||
    sourceCuts[0]?.scriptIndex == null ||
    edit.clips.some((c) => c.cutIndex > 1)
  )
    return edit;
  const clips = edit.clips.flatMap((clip) => {
    const parts = original.clips.filter(
      (c) => sourceCuts[c.cutIndex].scriptIndex === clip.cutIndex
    );
    const first = parts[0],
      last = parts.at(-1);
    if (
      first &&
      last &&
      first.sourceInFrame === clip.sourceInFrame &&
      last.sourceOutFrame === clip.sourceOutFrame &&
      (clip.fadeInFrames ?? 0) < first.sourceOutFrame - first.sourceInFrame &&
      (clip.fadeOutFrames ?? 0) < last.sourceOutFrame - last.sourceInFrame
    ) {
      return parts.map((part) => ({
        ...part,
        fadeInFrames: part === first ? clip.fadeInFrames : null,
        fadeOutFrames: part === last ? clip.fadeOutFrames : null
      }));
    }
    const index = sourceCuts.findIndex((c) => clip.sourceInFrame < c.endFrame);
    return [{ ...clip, cutIndex: index < 0 ? clip.cutIndex : index }];
  });
  if (clips.length > MAX_PICTURE_CLIPS) return edit;
  return { ...edit, clips };
}

export function samePictureEdit(
  left: PictureArrangement | null,
  right: PictureArrangement | null
) {
  if (left === right) return true;
  if (
    !left ||
    !right ||
    left.durationFrames !== right.durationFrames ||
    (left.canvas ?? 'PORTRAIT') !== (right.canvas ?? 'PORTRAIT') ||
    left.clips.length !== right.clips.length ||
    left.markers.length !== right.markers.length
  )
    return false;
  const sameClips = left.clips.every((clip, index) => {
    const other = right.clips[index];
    return (
      clip.id === other.id &&
      clip.cutIndex === other.cutIndex &&
      clip.sourceInFrame === other.sourceInFrame &&
      clip.sourceOutFrame === other.sourceOutFrame &&
      clipFrames(clip) === clipFrames(other) &&
      JSON.stringify(clip.look ?? null) ===
        JSON.stringify(other.look ?? null) &&
      (clip.fadeInFrames ?? 0) === (other.fadeInFrames ?? 0) &&
      (clip.fadeOutFrames ?? 0) === (other.fadeOutFrames ?? 0)
    );
  });
  return (
    sameClips &&
    left.markers.every(
      (marker, index) =>
        marker.frame === right.markers[index].frame &&
        marker.label === right.markers[index].label
    ) &&
    JSON.stringify(left.captions ?? null) ===
      JSON.stringify(right.captions ?? null) &&
    (left.captionsEnabled !== false) === (right.captionsEnabled !== false) &&
    JSON.stringify(left.visuals ?? []) === JSON.stringify(right.visuals ?? [])
  );
}

export function clipFrames(clip: PictureClip) {
  return clip.playFrames ?? clip.sourceOutFrame - clip.sourceInFrame;
}
export function pictureDuration(clips: PictureClip[]) {
  return clips.reduce((sum, clip) => sum + clipFrames(clip), 0);
}
export function playbackOffset(clip: PictureClip, sourceFrame: number) {
  return Math.round(
    ((sourceFrame - clip.sourceInFrame) * clipFrames(clip)) /
      (clip.sourceOutFrame - clip.sourceInFrame)
  );
}
export function clipSourceAt(clip: PictureClip, offset: number) {
  return (
    clip.sourceInFrame +
    Math.floor(
      (offset * (clip.sourceOutFrame - clip.sourceInFrame)) / clipFrames(clip)
    )
  );
}
export function usesServerPreview(edit: PictureArrangement | null | undefined) {
  return (
    !!edit &&
    ((edit.canvas ?? 'PORTRAIT') !== 'PORTRAIT' ||
      edit.durationFrames != null ||
      edit.clips.some((c) => c.look || c.playFrames != null))
  );
}
export function picturePositions(clips: PictureClip[]) {
  let endFrame = 0;
  return clips.map((clip) => {
    const startFrame = endFrame;
    endFrame += clipFrames(clip);
    return { clip, startFrame, endFrame };
  });
}

export function pictureAt(
  positions: ReturnType<typeof picturePositions>,
  at: number
) {
  const frame = Math.min(at, (positions.at(-1)?.endFrame ?? TOTAL_FRAMES) - 1);
  const item = positions.find(
    ({ startFrame, endFrame }) => startFrame <= frame && frame < endFrame
  );
  return (
    item && {
      ...item,
      sourceFrame: clipSourceAt(item.clip, frame - item.startFrame)
    }
  );
}

export function pictureOpacity(active: ReturnType<typeof pictureAt>) {
  if (!active) return 1;
  const { clip, sourceFrame } = active;
  const start = clip.fadeInFrames ?? 0,
    end = clip.fadeOutFrames ?? 0;
  return Math.max(
    0,
    Math.min(
      1,
      start ? playbackOffset(clip, sourceFrame) / start : 1,
      end ? (clipFrames(clip) - 1 - playbackOffset(clip, sourceFrame)) / end : 1
    )
  );
}

export function followsSource(clips: PictureClip[]) {
  return (
    pictureDuration(clips) === TOTAL_FRAMES &&
    picturePositions(clips).every(
      ({ clip, startFrame, endFrame }) =>
        clip.sourceInFrame === startFrame && clip.sourceOutFrame === endFrame
    )
  );
}

export function pictureNeedsRender(clips: PictureClip[]) {
  return (
    !followsSource(clips) ||
    clips.some((clip) =>
      Boolean(clip.fadeInFrames || clip.fadeOutFrames || clip.look)
    )
  );
}
export function fitPictureFades(clip: PictureClip) {
  if (!clip.fadeInFrames && !clip.fadeOutFrames) return clip;
  const available = clipFrames(clip) - 1;
  const fadeInFrames = Math.min(clip.fadeInFrames ?? 0, available);
  return {
    ...clip,
    fadeInFrames,
    fadeOutFrames: Math.min(clip.fadeOutFrames ?? 0, available - fadeInFrames)
  };
}

export function movePicture(clips: PictureClip[], id: string, slot: number) {
  const clip = clips.find((clip) => clip.id === id);
  return clip ? moveSelection(clips, [clip], slot) : clips;
}

export function moveSelection<T>(items: T[], selected: T[], slot: number) {
  if (!Number.isInteger(slot) || slot < 0 || slot > items.length) return items;
  const selection = new Set(selected);
  const moving = items.filter((item) => selection.has(item));
  if (!moving.length) return items;
  const target = items
    .slice(0, slot)
    .filter((item) => !selection.has(item)).length;
  const next = items.filter((item) => !selection.has(item));
  next.splice(target, 0, ...moving);
  return next.every((item, index) => item === items[index]) ? items : next;
}

export function splitPicture(
  clips: PictureClip[],
  frame: number,
  newId: string
) {
  const found = pictureAt(picturePositions(clips), frame);
  if (
    !found ||
    frame <= found.startFrame ||
    frame >= found.endFrame ||
    clips.length >= MAX_PICTURE_CLIPS
  )
    return clips;
  const { clip, sourceFrame } = found;
  if (sourceFrame <= clip.sourceInFrame || sourceFrame >= clip.sourceOutFrame)
    return clips;
  return clips.flatMap((item) =>
    item.id === clip.id
      ? [
          fitPictureFades({
            ...item,
            sourceOutFrame: sourceFrame,
            ...(clip.playFrames != null && {
              playFrames: frame - found.startFrame
            }),
            fadeOutFrames: 0
          }),
          fitPictureFades({
            ...item,
            id: newId,
            sourceInFrame: sourceFrame,
            ...(clip.playFrames != null && {
              playFrames: found.endFrame - frame
            }),
            fadeInFrames: 0
          })
        ]
      : [item]
  );
}

export function movePictureRange(
  clips: PictureClip[],
  range: [number, number],
  slot: number,
  newId: () => string
) {
  const [first, end] = range;
  if (
    !Number.isInteger(first) ||
    !Number.isInteger(end) ||
    first < 0 ||
    end <= first ||
    end > TOTAL_FRAMES ||
    slot < 0 ||
    slot > clips.length
  )
    return clips;
  let partition = clips;
  // A provider request can begin or end in the middle of an editable clip.
  for (const boundary of range) {
    const overlap = picturePositions(partition).find(
      ({ clip }) =>
        clip.sourceInFrame < boundary && boundary < clip.sourceOutFrame
    );
    if (overlap) {
      if (partition.length >= MAX_PICTURE_CLIPS) return clips;
      partition = splitPicture(
        partition,
        overlap.startFrame + playbackOffset(overlap.clip, boundary),
        newId()
      );
    }
  }
  const selected = partition.filter(
    (clip) => clip.sourceInFrame >= first && clip.sourceOutFrame <= end
  );
  const anchor = clips[slot];
  const target = anchor
    ? partition.findIndex((clip) => clip.id === anchor.id)
    : partition.length;
  const next = moveSelection(partition, selected, target);
  return next === partition ? clips : next;
}

export function rollPicture(
  clips: PictureClip[],
  index: number,
  frames: number
) {
  const left = clips[index];
  const right = clips[index + 1];
  if (
    !left ||
    !right ||
    left.playFrames != null ||
    right.playFrames != null ||
    left.sourceOutFrame !== right.sourceInFrame ||
    !Number.isInteger(frames)
  )
    return clips;
  const boundary = Math.max(
    left.sourceInFrame + 1,
    Math.min(right.sourceOutFrame - 1, left.sourceOutFrame + frames)
  );
  if (boundary === left.sourceOutFrame) return clips;
  return clips.map((clip, i) => {
    if (i === index)
      return fitPictureFades({ ...clip, sourceOutFrame: boundary });
    if (i === index + 1)
      return fitPictureFades({ ...clip, sourceInFrame: boundary });
    return clip;
  });
}

export function snapPictureFrame(
  frame: number,
  points: number[],
  distance: number
) {
  let closest = frame;
  let nearest = distance + 1;
  for (const point of points) {
    const delta = Math.abs(point - frame);
    if (delta < nearest) {
      nearest = delta;
      closest = point;
    }
  }
  return closest;
}

export type ScriptSegment = {
  index: number;
  startFrame: number;
  endFrame: number;
  sourceInFrame: number;
};

// A rolled or split clip may include parts of several source cuts.
export function timelineScriptSegments(
  clips: PictureClip[],
  cuts: Pick<PictureSourceCut, 'startFrame' | 'endFrame'>[]
) {
  const segments: ScriptSegment[] = [];
  for (const { clip, startFrame: timelineStart } of picturePositions(clips)) {
    for (const [index, source] of cuts.entries()) {
      const first = Math.max(clip.sourceInFrame, source.startFrame);
      const end = Math.min(clip.sourceOutFrame, source.endFrame);
      if (first >= end) continue;
      const startFrame = timelineStart + playbackOffset(clip, first);
      const endFrame = timelineStart + playbackOffset(clip, end);
      if (endFrame <= startFrame) continue;
      segments.push({
        index,
        sourceInFrame: first,
        startFrame,
        endFrame
      });
    }
  }
  return segments;
}

export function timelineCaptions(
  clips: PictureClip[],
  cuts: PictureSourceCut[]
) {
  const captions: CaptionCue[] = [];
  for (const { index, startFrame, endFrame } of timelineScriptSegments(
    clips,
    cuts
  )) {
    const text = cuts[index].caption?.trim().replace(/\s+/g, ' ');
    if (!text) continue;
    const previous = captions.at(-1);
    if (previous?.endFrame === startFrame && previous.text === text)
      previous.endFrame = endFrame;
    else captions.push({ startFrame, endFrame, text });
  }
  return captions;
}

function cueTimestamp(frame: number) {
  const milliseconds = Math.round((frame * 1000) / EDITOR_FPS);
  return `00:${String(Math.floor(milliseconds / 60000)).padStart(2, '0')}:${String(Math.floor(milliseconds / 1000) % 60).padStart(2, '0')}.${String(milliseconds % 1000).padStart(3, '0')}`;
}

export function captionFileName(title: string, version: string | null) {
  const safe = title
    .normalize('NFC')
    .replace(/[\p{C}\p{Z}\\/:*?"<>|]+/gu, ' ')
    .replace(/^[. ]+|[. ]+$/g, '');
  const project = Array.from(safe).slice(0, 40).join('').trimEnd() || 'Hype';
  const suffix = version?.match(/^[a-f0-9]{8}/i)?.[0];
  return project + ' - 자막' + (suffix ? ' ' + suffix : '') + '.vtt';
}

export function captionsFile(captions: CaptionCue[]) {
  const cues = captions.map(({ startFrame, endFrame, text }) => {
    const safe = text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
    return `${cueTimestamp(startFrame)} --> ${cueTimestamp(endFrame)}\n${safe}\n`;
  });
  return 'WEBVTT\n\n' + cues.join('\n');
}

export function normalizeCaptionTrack(
  captions: CaptionCue[],
  frames = TOTAL_FRAMES
) {
  const ordered = captions
    .map((cue) => ({
      ...cue,
      text: cue.text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
    }))
    .sort((a, b) => a.startFrame - b.startFrame);
  if (ordered.length > 80) throw Error('자막은 80개까지 넣을 수 있어요.');
  for (const [i, cue] of ordered.entries()) {
    const label = `${i + 1}번 자막`;
    if (!cue.text) throw Error(`${label} 문구를 입력해 주세요.`);
    if (cue.text.length > 300)
      throw Error(`${label} 문구를 300자 이내로 줄여 주세요.`);
    if (/[^\P{Cc}\n\t]/u.test(cue.text))
      throw Error(`${label} 문구에서 제어 문자를 지워 주세요.`);
    if (
      !Number.isInteger(cue.startFrame) ||
      !Number.isInteger(cue.endFrame) ||
      cue.startFrame < 0 ||
      cue.endFrame > frames
    )
      throw Error(
        `${label} 시간을 0~${Number((frames / EDITOR_FPS).toFixed(3))}초 안에서 설정해 주세요.`
      );
    if (cue.startFrame >= cue.endFrame)
      throw Error(`${label} 끝 시간을 시작 시간보다 늦게 설정해 주세요.`);
    const prev = ordered[i - 1];
    if (prev && cue.startFrame < prev.endFrame)
      throw Error(
        `${i}번과 ${i + 1}번 자막이 겹쳐요. ${Number((cue.startFrame / EDITOR_FPS).toFixed(3))}~${Number((Math.min(prev.endFrame, cue.endFrame) / EDITOR_FPS).toFixed(3))}초 구간이 겹치지 않게 조정해 주세요.`
      );
  }
  return ordered;
}

export function parseCaptionFile(source: string, frames = TOTAL_FRAMES) {
  function frame(timestamp: string) {
    const match = /^(?:(\d+):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(timestamp);
    if (!match) throw Error('SRT 또는 VTT 자막의 시간 형식을 확인해 주세요.');
    const [, hours = '0', minutes, seconds, milliseconds] = match;
    return Math.round(
      (Number(hours) * 3600 +
        Number(minutes) * 60 +
        Number(seconds) +
        Number(milliseconds) / 1000) *
        EDITOR_FPS
    );
  }
  const cues: CaptionCue[] = [];
  for (const block of source
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n[\t ]*\n/)) {
    if (/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue;
    const lines = block.split('\n');
    const timing = lines.findIndex((line) => line.includes('-->'));
    const match = /^(\S+)\s+-->\s+(\S+)/.exec(lines[timing]?.trim() ?? '');
    if (timing < 0 || timing > 1 || !match)
      throw Error('SRT 또는 VTT 자막의 시간 형식을 확인해 주세요.');
    const text = lines
      .slice(timing + 1)
      .join('\n')
      .replace(/<[^>\n]*>/g, '')
      .replace(
        /&(amp|lt|gt);/g,
        (_, name: 'amp' | 'lt' | 'gt') => ({ amp: '&', lt: '<', gt: '>' })[name]
      );
    cues.push({ startFrame: frame(match[1]), endFrame: frame(match[2]), text });
  }
  if (!cues.length) throw Error('파일에 불러올 자막이 없어요.');
  return normalizeCaptionTrack(cues, frames);
}
