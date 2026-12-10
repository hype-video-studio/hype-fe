import { EDITOR_FPS, TOTAL_FRAMES } from './studio-audio';

export const MAX_PICTURE_CLIPS = 48;
export const MAX_TIMELINE_MARKERS = 24;
export const MAX_PICTURE_FADE_FRAMES = 48;
export const PICTURE_MEDIA_DRAG = 'application/x-hype-picture-clip';
export const STORYBOARD_MEDIA_DRAG = 'application/x-hype-storyboard-cut';

export type PictureMediaDrag = { scope: string } & (
  { id: string } | { sourceRange: [number, number] }
);
export type StoryboardMediaDrag = { scope: string; indices: number[] };

export type PictureClip = {
  id: string;
  cutIndex: number;
  sourceInFrame: number;
  sourceOutFrame: number;
  fadeInFrames?: number | null;
  fadeOutFrames?: number | null;
};

export type TimelineMarker = { frame: number; label: string };

export type PictureArrangement = {
  revision: number;
  clips: PictureClip[];
  markers: TimelineMarker[];
};

export type PictureSourceCut = {
  title: string;
  caption: string;
  photo?: boolean;
  startFrame: number;
  endFrame: number;
};

export type PictureTimelineView = {
  sourceCuts: PictureSourceCut[];
  original: PictureArrangement;
  arrangement: PictureArrangement;
};

export function samePictureEdit(
  left: PictureArrangement | null,
  right: PictureArrangement | null
) {
  if (left === right) return true;
  if (
    !left ||
    !right ||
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
    )
  );
}

export function picturePositions(clips: PictureClip[]) {
  let endFrame = 0;
  return clips.map((clip) => {
    const startFrame = endFrame;
    endFrame += clip.sourceOutFrame - clip.sourceInFrame;
    return { clip, startFrame, endFrame };
  });
}

export function pictureAt(
  positions: ReturnType<typeof picturePositions>,
  at: number
) {
  const frame = Math.min(at, TOTAL_FRAMES - 1);
  const item = positions.find(
    ({ startFrame, endFrame }) => startFrame <= frame && frame < endFrame
  );
  return (
    item && {
      ...item,
      sourceFrame: item.clip.sourceInFrame + frame - item.startFrame
    }
  );
}

export function followsSource(clips: PictureClip[]) {
  return picturePositions(clips).every(
    ({ clip, startFrame }) => clip.sourceInFrame === startFrame
  );
}

export function pictureNeedsRender(clips: PictureClip[]) {
  return (
    !followsSource(clips) ||
    clips.some((clip) => Boolean(clip.fadeInFrames || clip.fadeOutFrames))
  );
}
function fitPictureFades(clip: PictureClip) {
  if (!clip.fadeInFrames && !clip.fadeOutFrames) return clip;
  const available = clip.sourceOutFrame - clip.sourceInFrame - 1;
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
  return clips.flatMap((item) =>
    item.id === clip.id
      ? [
          fitPictureFades({
            ...item,
            sourceOutFrame: sourceFrame,
            fadeOutFrames: 0
          }),
          fitPictureFades({
            ...item,
            id: newId,
            sourceInFrame: sourceFrame,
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
        overlap.startFrame + boundary - overlap.clip.sourceInFrame,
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

export function timelineCaptions(
  clips: PictureClip[],
  cuts: PictureSourceCut[]
) {
  const captions: Array<{
    startFrame: number;
    endFrame: number;
    text: string;
  }> = [];
  for (const { clip, startFrame: timelineStart } of picturePositions(clips)) {
    for (const source of cuts) {
      const first = Math.max(clip.sourceInFrame, source.startFrame);
      const end = Math.min(clip.sourceOutFrame, source.endFrame);
      const text = source.caption?.trim();
      if (first >= end || !text) continue;
      const startFrame = timelineStart + first - clip.sourceInFrame;
      const endFrame = timelineStart + end - clip.sourceInFrame;
      const previous = captions.at(-1);
      if (previous?.endFrame === startFrame && previous.text === text)
        previous.endFrame = endFrame;
      else captions.push({ startFrame, endFrame, text });
    }
  }
  return captions;
}

function cueTimestamp(frame: number) {
  const milliseconds = Math.round((frame * 1000) / EDITOR_FPS);
  return `00:00:${String(Math.floor(milliseconds / 1000)).padStart(2, '0')}.${String(milliseconds % 1000).padStart(3, '0')}`;
}

export function captionsFile(clips: PictureClip[], cuts: PictureSourceCut[]) {
  const cues = timelineCaptions(clips, cuts).map(
    ({ startFrame, endFrame, text }) => {
      const safe = text
        .replace(/\s+/g, ' ')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
      return `${cueTimestamp(startFrame)} --> ${cueTimestamp(endFrame)}\n${safe}\n`;
    }
  );
  return 'WEBVTT\n\n' + cues.join('\n');
}
