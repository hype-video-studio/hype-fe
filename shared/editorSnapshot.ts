import type { AudioView } from './studio-audio';
import type { PictureTimelineView } from './studio-timeline';
import type { VisualAsset } from './studio-visual';
import type { StudioView } from './studio';

// Undefined reads can retry in the browser. A missing optional resource is final.
export type EditorSnapshot = {
  audio?: AudioView | null;
  timeline?: PictureTimelineView | null;
  media?: VisualAsset[];
};

export function linkedVideo(view: StudioView, version: unknown) {
  return (
    view.renders?.versions.find((entry) => entry.id === version)?.id ?? null
  );
}

export function versionSuffix(version?: string | null) {
  return version ? '?version=' + encodeURIComponent(version) : '';
}
