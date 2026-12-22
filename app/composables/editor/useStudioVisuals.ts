import { type Ref, shallowRef, computed, watch } from 'vue';
import { EDITOR_FPS as fps, TOTAL_FRAMES } from '#shared/studio-audio';
import { pictureAt } from '#shared/studio-timeline';
import {
  fitVisuals,
  placeVisual,
  VISUAL_ASSET_DRAG,
  VISUAL_CLIP_DRAG,
  type VisualClip,
  type VisualDrag,
  type VisualLayer
} from '#shared/studio-visual';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
import type { StudioTimeline } from '~/composables/editor/useStudioTimeline';
export function useStudioVisuals(
  timeline: StudioTimeline,
  playback: StudioPlayback,
  timelineEndpoint: Ref<string | null>,
  openVisualEditor: () => void,
  previewClips: () => VisualClip[] | undefined
) {
  const {
    visualMedia,
    visualEndpoint,
    pictureTimeline,
    selectedPicture,
    historyTrack,
    timelineBusy
  } = timeline;
  const { seek, audioFrame } = playback;
  const visualClips = computed(() => pictureTimeline.draft?.visuals ?? []);
  const visualTitles = computed(() =>
    Object.fromEntries(
      visualMedia.assets.map((asset) => [asset.id, asset.name])
    )
  );
  const visualSelection = shallowRef<string | null>(null);
  const draggingVisual = shallowRef(false);
  const visualError = shallowRef('');
  const selectedVisual = computed(
    () =>
      visualClips.value.find((clip) => clip.id === visualSelection.value) ??
      null
  );
  const replacements = computed(() =>
    visualClips.value.filter((clip) => clip.layer === 'REPLACEMENT')
  );
  const overlays = computed(() =>
    visualClips.value.filter((clip) => clip.layer === 'OVERLAY')
  );
  watch(timelineEndpoint, () => {
    visualSelection.value = null;
    draggingVisual.value = false;
    visualError.value = '';
  });
  const layers = computed(() =>
    (previewClips() ?? visualClips.value).flatMap((layer) => {
      const asset = visualMedia.assets.find((a) => a.id === layer.assetId);
      return asset ? [{ layer, asset }] : [];
    })
  );
  function selectVisual(clip: VisualClip, inspect = true) {
    historyTrack.value = 'picture';
    if (inspect) openVisualEditor();
    visualSelection.value = clip.id;
    seek(clip.startFrame / fps);
  }

  function updateVisual(clip: VisualClip, inspect = true) {
    if (timelineBusy.value || pictureTimeline.conflict) return;
    const asset = visualMedia.assets.find((item) => item.id === clip.assetId);
    if (!asset) return;
    const next = fitVisuals(
      visualClips.value,
      clip,
      asset,
      pictureTimeline.draft?.durationFrames
    );
    if (!next) {
      visualError.value =
        '다른 미디어와 겹치지 않도록 위치를 조정하고 영상과 원본 길이를 확인해 주세요. 배치는 8개까지 할 수 있어요.';
      return;
    }
    visualError.value = '';
    pictureTimeline.edit({ visuals: next });
    selectVisual(clip, inspect);
  }

  function placeVisualAsset(
    id: string,
    layer: VisualLayer,
    frame?: number,
    inspect = true
  ) {
    const asset = visualMedia.assets.find((item) => item.id === id);
    if (!asset) return;
    const anchor = Math.min(
      (pictureTimeline.draft?.durationFrames ?? TOTAL_FRAMES) - 1,
      frame ?? audioFrame.value
    );
    const position =
      frame === undefined
        ? (pictureTimeline.positions.find(
            (item) => item.clip.id === selectedPicture.value
          ) ?? pictureAt(pictureTimeline.positions, anchor))
        : pictureAt(pictureTimeline.positions, anchor);
    const start =
      layer === 'REPLACEMENT' ? (position?.startFrame ?? anchor) : anchor;
    const duration =
      layer === 'REPLACEMENT' && position ? position.endFrame - start : fps * 3;
    updateVisual(
      placeVisual(
        asset,
        crypto.randomUUID(),
        layer,
        start,
        duration,
        pictureTimeline.draft?.durationFrames
      ),
      inspect
    );
  }

  function dropVisual(event: DragEvent, layer: VisualLayer, frame: number) {
    draggingVisual.value = false;
    const data = event.dataTransfer;
    if (!data) return;
    const moving = data.types.includes(VISUAL_CLIP_DRAG);
    try {
      const payload: VisualDrag = JSON.parse(
        data.getData(moving ? VISUAL_CLIP_DRAG : VISUAL_ASSET_DRAG)
      );
      if (payload.scope !== timelineEndpoint.value) return;
      if (!moving) {
        placeVisualAsset(payload.id, layer, frame);
        return;
      }
      const clip = visualClips.value.find((item) => item.id === payload.id);
      if (!clip) return;
      const position = pictureAt(pictureTimeline.positions, frame);
      updateVisual({
        ...clip,
        layer,
        ...(layer === 'OVERLAY' && clip.layer !== 'OVERLAY'
          ? { corner: 'TOP_RIGHT' as const, size: 'MEDIUM' as const }
          : {}),
        startFrame:
          layer === 'REPLACEMENT' ? (position?.startFrame ?? frame) : frame
      });
    } catch (cause) {
      if (!(cause instanceof SyntaxError)) throw cause;
    }
  }

  function removeVisual(id: string) {
    historyTrack.value = 'picture';
    pictureTimeline.edit({
      visuals: visualClips.value.filter((clip) => clip.id !== id)
    });
    visualSelection.value = null;
    visualError.value = '';
  }

  function uploadVisuals(files: File[]) {
    visualError.value = '';
    return visualMedia.upload(files);
  }

  return {
    layers,
    visualEndpoint,
    overlays,
    replacements,
    visualTitles,
    visualSelection,
    selectedVisual,
    visualError,
    draggingVisual,
    selectVisual,
    removeVisual,
    dropVisual,
    placeVisualAsset,
    updateVisual,
    uploadVisuals
  };
}
export type StudioVisuals = ReturnType<typeof useStudioVisuals>;
