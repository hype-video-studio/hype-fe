import { EDITOR_FPS, TOTAL_FRAMES } from './studio-audio';

export const VISUAL_ASSET_DRAG = 'application/x-hype-visual-asset';
export const VISUAL_CLIP_DRAG = 'application/x-hype-visual-clip';
export const MAX_VISUAL_PLACEMENTS = 8;

export const OVERLAY_CORNERS = [
  'TOP_LEFT',
  'TOP_RIGHT',
  'BOTTOM_LEFT',
  'BOTTOM_RIGHT'
] as const;
export const OVERLAY_SIZES = ['SMALL', 'MEDIUM', 'LARGE'] as const;
export type OverlayCorner = (typeof OVERLAY_CORNERS)[number];
export type OverlaySize = (typeof OVERLAY_SIZES)[number];
const dimensions = {
  SMALL: [180, 250],
  MEDIUM: [260, 360],
  LARGE: [360, 496]
} as const;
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
  corner?: OverlayCorner | null;
  size?: OverlaySize | null;
  startFrame: number;
  sourceInFrame: number;
  durationFrames: number;
};
export type VisualDrag = { scope: string; id: string };

export function visualStyle(clip: VisualClip) {
  if (clip.layer === 'REPLACEMENT')
    return {
      inset: '0',
      width: '100%',
      height: '100%',
      objectPosition: 'center',
      backgroundColor: '#000'
    };
  const [width, height] = dimensions[clip.size ?? 'MEDIUM'];
  const right = !clip.corner || clip.corner.endsWith('RIGHT'),
    bottom = clip.corner?.startsWith('BOTTOM');
  const x = (24 / 720) * 100 + '%',
    y = ((bottom ? 346 : clip.corner ? 154 : 24) / 1280) * 100 + '%';
  return {
    width: (width / 720) * 100 + '%',
    height: (height / 1280) * 100 + '%',
    left: right ? undefined : x,
    right: right ? x : undefined,
    top: bottom ? undefined : y,
    bottom: bottom ? y : undefined,
    objectPosition:
      (right ? 'right' : 'left') + ' ' + (bottom ? 'bottom' : 'top')
  };
}
export function validGeometry(clip: VisualClip) {
  return (
    (clip.corner == null || OVERLAY_CORNERS.includes(clip.corner)) &&
    (clip.size == null || OVERLAY_SIZES.includes(clip.size))
  );
}

export function visualThumbnail(url: string, id: string) {
  return url + '/' + encodeURIComponent(id) + '/thumbnail';
}

export function placeVisual(
  asset: VisualAsset,
  id: string,
  layer: VisualLayer,
  startFrame: number,
  durationFrames = 3 * EDITOR_FPS,
  timelineFrames = TOTAL_FRAMES
): VisualClip {
  return {
    id,
    assetId: asset.id,
    layer,
    ...(layer === 'OVERLAY'
      ? { corner: 'TOP_RIGHT' as const, size: 'MEDIUM' as const }
      : {}),
    startFrame,
    sourceInFrame: 0,
    durationFrames: Math.min(
      durationFrames,
      asset.durationFrames,
      timelineFrames - startFrame
    )
  };
}

export function fitVisuals(
  clips: VisualClip[],
  clip: VisualClip,
  asset: VisualAsset,
  timelineFrames = TOTAL_FRAMES
) {
  const others = clips.filter((item) => item.id !== clip.id);
  if (
    others.length >= MAX_VISUAL_PLACEMENTS ||
    !validGeometry(clip) ||
    ![clip.startFrame, clip.sourceInFrame, clip.durationFrames].every(
      Number.isInteger
    ) ||
    clip.startFrame < 0 ||
    clip.sourceInFrame < 0 ||
    (asset.kind === 'PHOTO' && clip.sourceInFrame !== 0) ||
    clip.durationFrames < 1 ||
    clip.startFrame + clip.durationFrames > timelineFrames ||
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

export function visualDropFrame(
  event: DragEvent,
  timelineFrames = TOTAL_FRAMES
) {
  const { left, width } = (
    event.currentTarget as HTMLElement
  ).getBoundingClientRect();
  if (!width) return null;
  return Math.max(
    0,
    Math.min(
      timelineFrames - 1,
      Math.floor(((event.clientX - left) * timelineFrames) / width)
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
