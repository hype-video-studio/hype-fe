import { EDITOR_FPS, TOTAL_FRAMES } from './studio-audio';

export const VISUAL_ASSET_DRAG = 'application/x-hype-visual-asset';
export const VISUAL_CLIP_DRAG = 'application/x-hype-visual-clip';
export const MAX_VISUAL_PLACEMENTS = 8;

export type VisualLayer = 'REPLACEMENT' | 'OVERLAY';
export type VisualAsset = {
  id: string;
  name: string;
  kind: 'PHOTO' | 'VIDEO';
  durationFrames: number;
};
export type VisualClip = {
  id: string;
  assetId: string;
  layer: VisualLayer;
  startFrame: number;
  sourceInFrame: number;
  durationFrames: number;
};
export type VisualDrag = { scope: string; id: string };

export function visualThumbnail(url: string, id: string) {
  return url + '/' + encodeURIComponent(id) + '/thumbnail';
}

export function placeVisual(
  asset: VisualAsset,
  id: string,
  layer: VisualLayer,
  startFrame: number,
  durationFrames = 3 * EDITOR_FPS
): VisualClip {
  return {
    id,
    assetId: asset.id,
    layer,
    startFrame,
    sourceInFrame: 0,
    durationFrames: Math.min(
      durationFrames,
      asset.durationFrames,
      TOTAL_FRAMES - startFrame
    )
  };
}

export function fitVisuals(
  clips: VisualClip[],
  clip: VisualClip,
  asset: VisualAsset
) {
  const others = clips.filter((item) => item.id !== clip.id);
  if (
    others.length >= MAX_VISUAL_PLACEMENTS ||
    ![clip.startFrame, clip.sourceInFrame, clip.durationFrames].every(
      Number.isInteger
    ) ||
    clip.startFrame < 0 ||
    clip.sourceInFrame < 0 ||
    (asset.kind === 'PHOTO' && clip.sourceInFrame !== 0) ||
    clip.durationFrames < 1 ||
    clip.startFrame + clip.durationFrames > TOTAL_FRAMES ||
    clip.sourceInFrame + clip.durationFrames > asset.durationFrames ||
    others.some(
      (item) =>
        item.layer === clip.layer &&
        item.startFrame < clip.startFrame + clip.durationFrames &&
        clip.startFrame < item.startFrame + item.durationFrames
    )
  )
    return null;
  return [...others, clip].sort(
    (a, b) =>
      Number(a.layer === 'OVERLAY') - Number(b.layer === 'OVERLAY') ||
      a.startFrame - b.startFrame
  );
}

export function visualDropFrame(event: DragEvent) {
  const { left, width } = (
    event.currentTarget as HTMLElement
  ).getBoundingClientRect();
  if (!width) return null;
  return Math.max(
    0,
    Math.min(
      TOTAL_FRAMES - 1,
      Math.floor(((event.clientX - left) * TOTAL_FRAMES) / width)
    )
  );
}

export function hasVisualDrag(event: DragEvent) {
  return (
    event.dataTransfer?.types.some(
      (type) => type === VISUAL_ASSET_DRAG || type === VISUAL_CLIP_DRAG
    ) ?? false
  );
}
