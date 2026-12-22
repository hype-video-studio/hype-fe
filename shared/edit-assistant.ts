/** POST /studio/edit-assistant. Ranges are [start,end) in 24fps playback order. */
export type EditInput = {
  message: string;
  frame: number;
  durationFrames?: number;
  cuts: { end: number; title: string }[];
  music: { start: number; end: number; volume: number; muted: boolean }[];
  original: boolean;
  captionsOn: boolean;
  caption: string | null;
};

export type EditOptions = {
  csrf: string;
  available: boolean;
  remaining: number;
};

export const editKinds = [
  'CAPTION',
  'REMOVE_CAPTION',
  'CAPTIONS',
  'VOLUME',
  'MUTE',
  'ORIGINAL',
  'MUSIC_IN',
  'MUSIC_OUT',
  'FADE_IN',
  'FADE_OUT',
  'SPLIT',
  'MOVE',
  'MARKER',
  'SEEK'
] as const;

export type EditKind = (typeof editKinds)[number];
export type FrameRange = { start: number; end: number };
export type EditAction = FrameRange & {
  kind: EditKind;
  value: number | null;
  text: string | null;
};

export function editAction(
  kind: EditKind,
  range: FrameRange,
  value: number | null = null,
  text: string | null = null
): EditAction {
  return { kind, start: range.start, end: range.end, value, text };
}
