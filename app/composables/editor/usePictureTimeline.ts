import { useEditorDraft } from './useEditorDraft';
import { computed, proxyRefs, shallowRef } from 'vue';
import { useEditorResource } from './useEditorResource';
import { parsePictureDraft } from '~/utils/editor/pictureDraft';
import {
  restoreSceneCuts,
  followsSource,
  picturePositions,
  pictureNeedsRender,
  samePictureEdit,
  type PictureArrangement,
  type PictureTimelineView
} from '#shared/studio-timeline';

export function usePictureTimeline(
  endpoint: () => string | null,
  initial?: PictureTimelineView | null
) {
  const view = shallowRef<PictureTimelineView | null>(null);
  const saving = shallowRef(false);
  const history = useEditorDraft<PictureArrangement>(
    samePictureEdit,
    () => saving.value || loading.value,
    '다른 창에서 영상 타임라인이 변경됐어요.'
  );
  const { saved, draft, conflict, error, dirty, undo, redo, canUndo, canRedo } =
    history;
  const positions = computed(() => picturePositions(draft.value?.clips ?? []));
  const reordered = computed(() =>
    Boolean(draft.value && !followsSource(draft.value.clips))
  );
  const needsRender = computed(() =>
    Boolean(
      draft.value &&
      (draft.value.visuals?.length ||
        (draft.value.canvas && draft.value.canvas !== 'PORTRAIT') ||
        pictureNeedsRender(draft.value.clips))
    )
  );
  function reset() {
    view.value = null;
    saving.value = false;
    history.reset();
  }

  const resource = useEditorResource<PictureTimelineView>(
    endpoint,
    {
      reset,
      missing: reset,
      receive(data, url) {
        view.value = data;
        history.restore(
          'hype-picture-draft:' + url,
          restoreSceneCuts(data, data.arrangement),
          (raw) => {
            const local = parsePictureDraft(raw, data.sourceCuts.length);
            return local && restoreSceneCuts(data, local);
          }
        );
      },
      failed() {
        error.value = '영상 타임라인을 불러오지 못했어요.';
      }
    },
    initial
  );
  const { loading } = resource;

  function edit(
    changes: Partial<
      Pick<
        PictureArrangement,
        | 'clips'
        | 'markers'
        | 'captions'
        | 'captionsEnabled'
        | 'visuals'
        | 'canvas'
        | 'durationFrames'
      >
    >,
    group?: symbol
  ) {
    if (draft.value) history.edit({ ...draft.value, ...changes }, group);
  }

  async function persist() {
    const url = endpoint();
    const signal = resource.signal;
    if (
      !url ||
      !draft.value ||
      !saved.value ||
      loading.value ||
      saving.value ||
      conflict.value
    )
      return null;
    if (!dirty.value) return saved.value;
    saving.value = true;
    error.value = '';
    try {
      return await history.persist(
        url,
        signal,
        '영상 타임라인을 저장하지 못했어요.'
      );
    } catch (cause) {
      if (!signal.aborted)
        error.value =
          cause instanceof Error
            ? cause.message
            : '영상 타임라인을 저장하지 못했어요.';
      return null;
    } finally {
      if (!signal.aborted) saving.value = false;
    }
  }

  return proxyRefs({
    view,
    draft,
    positions,
    reordered,
    needsRender,
    conflict,
    error,
    loading,
    saving,
    dirty,
    historyGroup: history.historyGroup,
    canUndo,
    canRedo,
    edit,
    persist,
    undo,
    redo,
    reload: () => {
      if (saving.value) return;
      history.discardLocal();
      error.value = '';
      resource.reload();
    }
  });
}

export type PictureTimeline = ReturnType<typeof usePictureTimeline>;
