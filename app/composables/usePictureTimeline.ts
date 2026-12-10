import { computed, onMounted, proxyRefs, shallowRef, watch } from 'vue';
import {
  followsSource,
  picturePositions,
  pictureNeedsRender,
  samePictureEdit,
  type PictureArrangement,
  type PictureTimelineView
} from '#shared/studio-timeline';

const HISTORY_LIMIT = 50;

function storageKey(endpoint: string) {
  return 'hype-picture-draft:' + endpoint;
}

function readDraft(endpoint: string) {
  try {
    const raw = sessionStorage.getItem(storageKey(endpoint));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PictureArrangement;
    return Number.isSafeInteger(parsed.revision) &&
      Array.isArray(parsed.clips) &&
      parsed.clips.length > 0 &&
      Array.isArray(parsed.markers)
      ? parsed
      : null;
  } catch {
    return null;
  }
}
export function usePictureTimeline(endpoint: () => string | null) {
  const view = shallowRef<PictureTimelineView | null>(null);
  const saved = shallowRef<PictureArrangement | null>(null);
  const draft = shallowRef<PictureArrangement | null>(null);
  const past = shallowRef<PictureArrangement[]>([]);
  const future = shallowRef<PictureArrangement[]>([]);
  const conflict = shallowRef(false);
  const error = shallowRef('');
  const loading = shallowRef(false);
  const saving = shallowRef(false);
  const reloadCount = shallowRef(0);
  const dirty = computed(() => !samePictureEdit(draft.value, saved.value));
  const edited = computed(() => {
    if (!draft.value || !view.value) return false;
    const original = view.value.original.clips;
    const clips = draft.value.clips;
    return (
      Boolean(draft.value.visuals?.length) ||
      clips.length !== original.length ||
      clips.some((clip, index) => {
        const baseline = original[index];
        return (
          clip.id !== baseline.id ||
          clip.sourceInFrame !== baseline.sourceInFrame ||
          clip.sourceOutFrame !== baseline.sourceOutFrame ||
          clip.cutIndex !== baseline.cutIndex ||
          Boolean(clip.fadeInFrames || clip.fadeOutFrames)
        );
      })
    );
  });
  const positions = computed(() => picturePositions(draft.value?.clips ?? []));
  const reordered = computed(() =>
    Boolean(draft.value && !followsSource(draft.value.clips))
  );
  const needsRender = computed(() =>
    Boolean(
      draft.value &&
      (draft.value.visuals?.length || pictureNeedsRender(draft.value.clips))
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
        }
        if (!url) return;
        void fetch(url, {
          credentials: 'include',
          cache: 'no-store',
          signal: request.signal
        })
          .then(async (response) => {
            if (response.status === 404) return null;
            if (!response.ok) throw Error();
            return (await response.json()) as PictureTimelineView;
          })
          .then((data) => {
            if (request.signal.aborted) return;
            view.value = data;
            saved.value = data?.arrangement ?? null;
            const local = saved.value ? readDraft(url) : null;
            const recovered =
              local && !samePictureEdit(local, saved.value) ? local : null;
            draft.value = recovered ?? saved.value;
            if (!recovered) syncDraftStorage();
            if (recovered && recovered.revision !== saved.value?.revision) {
              conflict.value = true;
              error.value = '다른 창에서 영상 타임라인이 변경됐어요.';
            }
            past.value = [];
            future.value = [];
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
      Pick<PictureArrangement, 'clips' | 'markers' | 'captions' | 'visuals'>
    >
  ) {
    if (!draft.value || saving.value || loading.value || conflict.value) return;
    const next = { ...draft.value, ...changes };
    if (samePictureEdit(next, draft.value)) return;
    past.value = [...past.value.slice(1 - HISTORY_LIMIT), draft.value];
    draft.value = next;
    future.value = [];
    error.value = '';
    syncDraftStorage();
  }

  function stepHistory(from: 'undo' | 'redo') {
    const [source, destination] =
      from === 'undo' ? [past, future] : [future, past];
    const previous = source.value.at(-1);
    if (
      !previous ||
      !draft.value ||
      saving.value ||
      loading.value ||
      conflict.value
    )
      return;
    destination.value = [...destination.value, draft.value];
    source.value = source.value.slice(0, -1);
    draft.value = previous;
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
    edited,
    conflict,
    error,
    loading,
    saving,
    dirty,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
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
