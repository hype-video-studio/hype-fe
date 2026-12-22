import { describe, it, expect } from 'vitest';
import { useTrackHistory } from '~/composables/editor/useTrackHistory';

describe('editor history groups', () => {
  it('matches successive turns in both directions even when a save replaces the draft', () => {
    const picture = useTrackHistory<string>();
    const audio = useTrackHistory<number>();
    const first = Symbol();
    const second = Symbol();
    picture.record('시작', first);
    audio.record(40, first);
    picture.record('아침', second);
    audio.record(30, second);
    expect(picture.top('undo')?.group).toBe(second);
    expect(picture.step('undo', '밤')).toBe('아침');
    expect(audio.step('undo', 20)).toBe(30);
    for (const t of [picture, audio]) {
      expect(t.top('undo')?.group).toBe(first);
      expect(t.top('redo')?.group).toBe(second);
    }
    expect(picture.step('undo', '아침')).toBe('시작');
    expect(audio.step('undo', 30)).toBe(40);
    expect(picture.step('redo', '시작')).toBe('아침');
    expect(audio.step('redo', 40)).toBe(30);
    expect(picture.step('redo', '아침')).toBe('밤');
    expect(audio.step('redo', 30)).toBe(20);
  });
  it('never groups a manual change or a recovered draft with another operation', () => {
    const stack = useTrackHistory<number>();
    const group = Symbol();
    stack.record(1, group);
    stack.record(2);
    expect(stack.top('undo')?.group).toBeUndefined();
    expect(stack.step('undo', 3)).toBe(2);
    expect(stack.top('undo')?.group).toBe(group);
    stack.record(2);
    expect(stack.top('redo')).toBeUndefined();
    stack.reset(9);
    expect(stack.top('undo')?.group).toBeUndefined();
    expect(stack.step('undo', 10)).toBe(9);
    stack.reset();
    expect(stack.top('undo')).toBeUndefined();
    expect(stack.top('redo')).toBeUndefined();
  });
  it('retains the existing 50 entry limit', () => {
    const stack = useTrackHistory<number>();
    for (let i = 0; i < 56; i++) stack.record(i);
    for (let i = 56; i > 6; i--) expect(stack.step('undo', i)).toBe(i - 1);
    expect(stack.step('undo', 6)).toBeUndefined();
  });
});
