import { computed, shallowRef } from 'vue';

const HISTORY_LIMIT = 50;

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
  const past = shallowRef<T[]>([]);
  const future = shallowRef<T[]>([]);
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
    past.value = [];
    future.value = [];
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
    else past.value = [arrangement];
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

  function edit(next: T) {
    if (!draft.value || busy() || conflict.value || sameEdit(next, draft.value))
      return;
    past.value = [...past.value.slice(1 - HISTORY_LIMIT), draft.value];
    future.value = [];
    draft.value = next;
    error.value = '';
    syncStorage();
  }

  function step(from: typeof past, to: typeof future) {
    const previous = from.value.at(-1);
    if (!previous || !draft.value || !saved.value || busy() || conflict.value)
      return;
    to.value = [...to.value, draft.value];
    from.value = from.value.slice(0, -1);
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
    canUndo: computed(() => !conflict.value && past.value.length > 0),
    canRedo: computed(() => !conflict.value && future.value.length > 0),
    undo: () => step(past, future),
    redo: () => step(future, past)
  };
}
