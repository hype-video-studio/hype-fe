export const frameMoves = {
  PUSH: '다가가기',
  PULL: '멀어지기',
  LEFT: '왼쪽으로',
  RIGHT: '오른쪽으로',
  STILL: '고정'
} as const;
export type FrameMove = keyof typeof frameMoves;

export interface FrameView {
  index: number;
  position: number;
  move: FrameMove;
}
export interface FrameChoice extends FrameView {
  included: boolean;
  ready: boolean;
  available: boolean;
}

export function selectedFrames(choices: FrameChoice[]): FrameView[] {
  return choices
    .filter((c) => c.included && c.available && c.ready)
    .map(({ index, position, move }) => ({ index, position, move }))
    .sort((a, b) => a.index - b.index);
}

// Match the source rectangle that the local renderer samples for the given time.
export function frameTransform(move: FrameMove, progress: number) {
  if (move === 'STILL') return 'none';
  const t = Math.max(0, Math.min(1, progress));
  const eased = (1 - Math.cos(Math.PI * t)) / 2;
  const p = move === 'PULL' || move === 'LEFT' ? 1 - eased : eased;
  if (move === 'PUSH' || move === 'PULL')
    return 'scale(' + 1 / (1 - 0.07 * p) + ')';
  return 'translateX(' + (8 * (0.5 - p)) / 0.92 + '%) scale(' + 1 / 0.92 + ')';
}
