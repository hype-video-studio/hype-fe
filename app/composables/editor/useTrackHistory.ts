import { shallowRef } from 'vue';

type Entry<T> = { state: T; group?: symbol };
type Direction = 'undo' | 'redo';
const limit = 50;

// A group belongs to a transition, not a particular revision of a saved project.
// Keep it on both stacks and out of the wire format and session storage.
export function useTrackHistory<T>() {
  const undo = shallowRef<Entry<T>[]>([]);
  const redo = shallowRef<Entry<T>[]>([]);
  const stacks = { undo, redo };

  function reset(saved?: T | null) {
    undo.value = saved == null ? [] : [{ state: saved }];
    redo.value = [];
  }
  function record(state: T, group?: symbol) {
    undo.value = [...undo.value.slice(1 - limit), { state, group }];
    redo.value = [];
  }
  function top(direction: Direction) {
    return stacks[direction].value.at(-1);
  }
  function step(direction: Direction, current: T) {
    const entry = top(direction);
    if (!entry) return;
    const from = stacks[direction];
    const to = direction === 'undo' ? redo : undo;
    from.value = from.value.slice(0, -1);
    to.value = [
      ...to.value.slice(1 - limit),
      { state: current, group: entry.group }
    ];
    return entry.state;
  }
  return { reset, record, top, step };
}
