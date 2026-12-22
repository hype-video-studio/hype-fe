import { computed, getCurrentInstance, onMounted, shallowRef } from 'vue';

import { useTrackHistory } from './useTrackHistory';

// Snapshots are immutable. Undo changes the edit, never the server revision.
export function useEditorDraft<T extends { revision: number }>(
  sameEdit: (left: T, right: T) => boolean,
  busy: () => boolean,
  conflictMessage: string
) {
  const saved = shallowRef<T | null>(null);
  const draft = shallowRef<T | null>(null);
  const conflict = shallowRef(false);
  const error = shallowRef('');
  const history = useTrackHistory<T>();
  const dirty = computed(
    () => !!draft.value && !!saved.value && !sameEdit(draft.value, saved.value)
  );
  let storageKey: string | null = null;

  function discardLocal() {
    try {
      if (storageKey) sessionStorage.removeItem(storageKey);
    } catch {
      // Editing and explicit saves also work without session storage.
    }
  }

  function syncStorage() {
    if (!storageKey || !draft.value || !saved.value) return;
    if (!dirty.value) return discardLocal();
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(draft.value));
    } catch {
      // Browser storage may be blocked or full.
    }
  }

  function markConflict() {
    conflict.value = true;
    error.value = conflictMessage;
    return Error(conflictMessage);
  }

  function reset() {
    storageKey = null;
    saved.value = draft.value = null;
    history.reset();
    conflict.value = false;
    error.value = '';
  }

  function restore(
    key: string,
    arrangement: T,
    parse: (raw: string) => T | null
  ) {
    reset();
    storageKey = key;
    saved.value = draft.value = arrangement;
    // Render the server revision first on both sides of hydration.
    const instance = getCurrentInstance();
    if (instance && !instance.isMounted) {
      onMounted(() => {
        if (storageKey === key && draft.value === arrangement)
          restoreLocal(key, arrangement, parse);
      });
    } else restoreLocal(key, arrangement, parse);
  }

  function restoreLocal(
    key: string,
    arrangement: T,
    parse: (raw: string) => T | null
  ) {
    let raw: string | null;
    try {
      raw = sessionStorage.getItem(key);
    } catch {
      return;
    }
    if (raw === null) return;
    const local = parse(raw);
    if (!local || sameEdit(local, arrangement)) return discardLocal();
    draft.value = local;
    if (local.revision !== arrangement.revision) markConflict();
    else history.reset(arrangement);
  }

  async function persist(url: string, signal: AbortSignal, failure: string) {
    if (!saved.value || !draft.value || conflict.value) return null;
    if (!dirty.value) return saved.value;
    const response = await fetch(url, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft.value),
      signal
    });
    signal.throwIfAborted();
    if (response.status === 409) throw markConflict();
    if (!response.ok) throw Error(failure);
    const next: T = await response.json();
    signal.throwIfAborted();
    saved.value = draft.value = next;
    discardLocal();
    return next;
  }

  function edit(next: T, group?: symbol) {
    if (!draft.value || busy() || conflict.value || sameEdit(next, draft.value))
      return;
    history.record(draft.value, group);
    draft.value = next;
    error.value = '';
    syncStorage();
  }

  function step(direction: 'undo' | 'redo') {
    if (!draft.value || !saved.value || busy() || conflict.value) return;
    const previous = history.step(direction, draft.value);
    if (!previous) return;
    draft.value = { ...previous, revision: saved.value.revision };
    error.value = '';
    syncStorage();
  }

  return {
    saved,
    draft,
    conflict,
    error,
    dirty,
    reset,
    restore,
    persist,
    discardLocal,
    edit,
    canUndo: computed(() => !conflict.value && !!history.top('undo')),
    canRedo: computed(() => !conflict.value && !!history.top('redo')),
    historyGroup: (direction: 'undo' | 'redo') => history.top(direction)?.group,
    undo: () => step('undo'),
    redo: () => step('redo')
  };
}
