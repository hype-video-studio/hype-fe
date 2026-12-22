import { useTrackHistory } from './useTrackHistory';
import { computed, onMounted, proxyRefs, shallowRef, watch } from 'vue';
import { editorRead } from '~/utils/editorRead';
import { parsePictureDraft } from '~/utils/pictureDraft';
import {
  followsSource,
  picturePositions,
  pictureNeedsRender,
  restoreSceneCuts,
  samePictureEdit,
  type PictureArrangement,
  type PictureTimelineView
} from '#shared/studio-timeline';

function storageKey(endpoint: string) {
  return 'hype-picture-draft:' + endpoint;
}

function readDraft(endpoint: string, cutCount: number) {
  try {
    const raw = sessionStorage.getItem(storageKey(endpoint));
    return raw ? parsePictureDraft(raw, cutCount) : null;
  } catch {
    return null;
  }
}
export function usePictureTimeline(endpoint: () => string | null) {
  const view = shallowRef<PictureTimelineView | null>(null);
  const saved = shallowRef<PictureArrangement | null>(null);
  const draft = shallowRef<PictureArrangement | null>(null);
  const history = useTrackHistory<PictureArrangement>();
  const conflict = shallowRef(false);
  const error = shallowRef('');
  const loading = shallowRef(false);
  const saving = shallowRef(false);
  const reloadCount = shallowRef(0);
  const dirty = computed(() => !samePictureEdit(draft.value, saved.value));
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
  let currentRequest: AbortSignal;

  function syncDraftStorage() {
    const url = endpoint();
    if (!url || !draft.value || !saved.value) return;
    try {
      if (dirty.value) {
        sessionStorage.setItem(
          storageKey(url),
          JSON.stringify({ ...draft.value, revision: saved.value.revision })
        );
      } else {
        sessionStorage.removeItem(storageKey(url));
      }
    } catch {
      // Explicit server saves remain available when the browser blocks draft storage.
    }
  }

  onMounted(() => {
    watch(
      [endpoint, reloadCount],
      ([url], previous, onCleanup) => {
        const request = new AbortController();
        currentRequest = request.signal;
        onCleanup(() => request.abort());
        loading.value = Boolean(url);
        saving.value = false;
        conflict.value = false;
        error.value = '';
        if (url !== previous?.[0]) {
          view.value = null;
          saved.value = null;
          draft.value = null;
          history.reset();
        }
        if (!url) return;
        void editorRead(url, request.signal)
          .then(async (response) => {
            if (response.status === 404) return null;
            if (!response.ok) throw Error();
            return (await response.json()) as PictureTimelineView;
          })
          .then((data) => {
            if (request.signal.aborted) return;
            view.value = data;
            saved.value = data
              ? restoreSceneCuts(data, data.arrangement)
              : null;
            const stored = data ? readDraft(url, data.sourceCuts.length) : null;
            const local =
              data && stored ? restoreSceneCuts(data, stored) : null;
            const recovered =
              local && !samePictureEdit(local, saved.value) ? local : null;
            draft.value = recovered ?? saved.value;
            if (!recovered) syncDraftStorage();
            if (recovered && recovered.revision !== saved.value?.revision) {
              conflict.value = true;
              error.value = '다른 창에서 영상 타임라인이 변경됐어요.';
            }
            history.reset(recovered && !conflict.value ? saved.value : null);
          })
          .catch(() => {
            if (!request.signal.aborted)
              error.value = '영상 타임라인을 불러오지 못했어요.';
          })
          .finally(() => {
            if (!request.signal.aborted) loading.value = false;
          });
      },
      { immediate: true }
    );
  });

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
    if (!draft.value || saving.value || loading.value || conflict.value) return;
    const next = { ...draft.value, ...changes };
    if (samePictureEdit(next, draft.value)) return;
    history.record(draft.value, group);
    draft.value = next;
    error.value = '';
    syncDraftStorage();
  }

  function stepHistory(from: 'undo' | 'redo') {
    if (!draft.value || saving.value || loading.value || conflict.value) return;
    const previous = history.step(from, draft.value);
    if (!previous) return;
    draft.value = {
      ...previous,
      revision: saved.value?.revision ?? previous.revision
    };
    syncDraftStorage();
  }

  async function persist() {
    const url = endpoint();
    const signal = currentRequest;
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
      const response = await fetch(url, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...draft.value,
          revision: saved.value.revision
        }),
        signal
      });
      if (signal.aborted) return null;
      if (response.status === 409) {
        conflict.value = true;
        throw Error('다른 창에서 영상 타임라인이 변경됐어요.');
      }
      if (!response.ok) throw Error('영상 타임라인을 저장하지 못했어요.');
      const next: PictureArrangement = await response.json();
      if (signal.aborted) return null;
      saved.value = next;
      draft.value = next;
      conflict.value = false;
      syncDraftStorage();
      return next;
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
    canUndo: computed(() => !conflict.value && !!history.top('undo')),
    canRedo: computed(() => !conflict.value && !!history.top('redo')),
    historyGroup: (direction: 'undo' | 'redo') => history.top(direction)?.group,
    edit,
    persist,
    undo: () => stepHistory('undo'),
    redo: () => stepHistory('redo'),
    reload: () => {
      if (saving.value) return;
      const url = endpoint();
      try {
        if (url) sessionStorage.removeItem(storageKey(url));
      } catch {}
      reloadCount.value++;
    }
  });
}

export type PictureTimeline = ReturnType<typeof usePictureTimeline>;
