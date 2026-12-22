import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEditorDraft } from '~/composables/editor/useEditorDraft';

const key = 'project:1';
const initial = { revision: 4, frame: 0 };
const edited = { ...initial, frame: 10 };
const entries = new Map<string, string>();
const save = vi.fn<typeof fetch>();
const conflict = 'conflicting revision';

function history(busy = () => false) {
  const state = useEditorDraft<typeof initial>(
    (left, right) => left.frame === right.frame,
    busy,
    conflict
  );
  state.restore(key, initial, JSON.parse);
  return state;
}

beforeEach(() => {
  entries.clear();
  vi.stubGlobal('fetch', save.mockReset());
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => entries.get(k) ?? null,
    setItem: (k: string, value: string) => entries.set(k, value),
    removeItem: (k: string) => entries.delete(k)
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('shared picture and audio draft history', () => {
  it('keeps the paired edit group through undo and redo but never stores it', () => {
    const picture = history();
    const audio = history();
    audio.restore('audio', initial, JSON.parse);
    const group = Symbol('proposal');
    for (const track of [picture, audio]) {
      track.edit(edited, group);
      expect(track.historyGroup('undo')).toBe(group);
      track.undo();
      expect(track.historyGroup('redo')).toBe(group);
      track.redo();
      expect(track.historyGroup('undo')).toBe(group);
    }
    expect(history().historyGroup('undo')).toBeUndefined();
    audio.edit({ ...edited, frame: 20 });
    expect(audio.historyGroup('undo')).toBeUndefined();
    expect(picture.historyGroup('undo')).toBe(group);
  });

  it('restores the local edit, saves once and undoes using the next server revision', async () => {
    history().edit(edited);
    const state = history();
    expect(state.draft.value).toEqual(edited);
    expect(state.canUndo.value).toBe(true);
    const { signal } = new AbortController();
    const saved = { ...edited, revision: 5 };
    save.mockResolvedValueOnce(Response.json(saved));
    expect(await state.persist('/save', signal, 'failed')).toEqual(saved);
    expect(await state.persist('/save', signal, 'failed')).toEqual(saved);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(
      '/save',
      expect.objectContaining({
        method: 'PUT',
        credentials: 'include',
        body: JSON.stringify(edited),
        signal
      })
    );
    expect(entries.has(key)).toBe(false);
    state.undo();
    expect(state.draft.value).toEqual({ ...initial, revision: 5 });
    expect(state.dirty.value).toBe(true);
    state.redo();
    expect(state.dirty.value).toBe(false);
    expect(entries.has(key)).toBe(false);
  });

  it('keeps stale work for review and blocks writes until explicitly discarded', async () => {
    const local = { ...edited, revision: 3 };
    entries.set(key, JSON.stringify(local));
    const state = history();
    expect(state.conflict.value).toBe(true);
    expect(state.error.value).toBe(conflict);
    state.edit(initial);
    state.undo();
    expect(state.draft.value).toEqual(local);
    expect(
      await state.persist('/save', new AbortController().signal, 'failed')
    ).toBeNull();
    expect(save).not.toHaveBeenCalled();
    expect(entries.has(key)).toBe(true);
    state.discardLocal();
    state.restore(key, initial, JSON.parse);
    expect(state.conflict.value).toBe(false);
    expect(state.dirty.value).toBe(false);
  });

  it('recognizes a previously committed edit despite an older stored revision', () => {
    entries.set(key, JSON.stringify({ ...initial, revision: 2 }));
    const state = history();
    expect(state.draft.value).toEqual(initial);
    expect(state.conflict.value).toBe(false);
    expect(entries.has(key)).toBe(false);
  });

  it('retains edits on failure and prevents a retry after HTTP 409', async () => {
    const state = history();
    const { signal } = new AbortController();
    state.edit(edited);
    save
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 409 }));
    await expect(state.persist('/save', signal, 'failed')).rejects.toThrow(
      'failed'
    );
    expect(state.conflict.value).toBe(false);
    await expect(state.persist('/save', signal, 'failed')).rejects.toThrow(
      conflict
    );
    expect(state.canUndo.value).toBe(false);
    expect(await state.persist('/save', signal, 'failed')).toBeNull();
    expect(save).toHaveBeenCalledTimes(2);
    expect(entries.get(key)).toBe(JSON.stringify(edited));
  });

  it('never commits a late response to a newly opened project', async () => {
    const state = history();
    state.edit(edited);
    const controller = new AbortController();
    const pending = Promise.withResolvers<Response>();
    save.mockReturnValueOnce(pending.promise);
    const result = state.persist('/save', controller.signal, 'failed');
    controller.abort();
    state.restore('project:2', initial, JSON.parse);
    pending.resolve(Response.json({ ...edited, revision: 5 }));
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(state.draft.value).toEqual(initial);
    expect(state.canUndo.value).toBe(false);
    expect(entries.get(key)).toBe(JSON.stringify(edited));
  });

  it('supports 50 steps and drops the redo branch on the next edit', () => {
    let busy = true;
    const state = history(() => busy);
    state.edit(edited);
    expect(state.canUndo.value).toBe(false);
    busy = false;
    for (let frame = 1; frame <= 52; frame++) state.edit({ ...initial, frame });
    for (let n = 0; n < 51; n++) state.undo();
    expect(state.draft.value?.frame).toBe(2);
    state.redo();
    expect(state.draft.value?.frame).toBe(3);
    state.edit(edited);
    expect(state.canRedo.value).toBe(false);
  });

  it('keeps memory-only edits available when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    vi.stubGlobal('sessionStorage', {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked
    });
    const state = history();
    state.edit(edited);
    expect(state.dirty.value).toBe(true);
    state.undo();
    expect(state.dirty.value).toBe(false);
  });
});
