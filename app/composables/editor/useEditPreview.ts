import { computed, shallowRef, type Ref } from 'vue';
import {
  followsSource,
  pictureNeedsRender,
  picturePositions,
  timelineCaptions
} from '#shared/studio-timeline';
import type { EditPlan } from '~/utils/editor/assistant/plan';
import type { AudioEditor } from './useAudioEditor';
import type { PictureTimeline } from './usePictureTimeline';

// Preview lanes and the player may read proposals. Saves, history and session
// recovery read only the real draft until the user accepts selected changes.
export function useEditPreview(
  picture: PictureTimeline,
  audio: AudioEditor,
  visible: Ref<boolean>
) {
  const proposal = shallowRef<EditPlan | null>(null);
  const before = shallowRef(false);
  const shown = computed(() =>
    visible.value && !before.value ? proposal.value : null
  );
  const positions = computed(() =>
    shown.value
      ? picturePositions(shown.value.picture.clips)
      : picture.positions
  );
  const captions = computed(() => {
    const draft = shown.value?.picture;
    if (!draft) return null;
    if (draft.captionsEnabled === false) return [];
    return (
      draft.captions ??
      timelineCaptions(draft.clips, picture.view?.sourceCuts ?? [])
    );
  });
  const playbackPicture = {
    get draft() {
      return shown.value?.picture ?? picture.draft;
    },
    get positions() {
      return positions.value;
    },
    get reordered() {
      return shown.value
        ? !followsSource(shown.value.picture.clips)
        : picture.reordered;
    },
    get needsRender() {
      const draft = shown.value?.picture;
      return draft
        ? Boolean(
            draft.visuals?.length ||
            (draft.canvas && draft.canvas !== 'PORTRAIT') ||
            pictureNeedsRender(draft.clips)
          )
        : picture.needsRender;
    }
  };
  const playbackAudio = {
    get voicePreview() {
      return audio.voicePreview;
    },
    get draft() {
      return shown.value?.audio ?? audio.draft;
    }
  };
  return { proposal, before, captions, playbackPicture, playbackAudio };
}
