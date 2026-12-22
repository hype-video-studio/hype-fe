import { it, expect } from 'vitest';
import { insertionAt, replaceCue, readForm } from '~/utils/editor/captionForm';
const cue = { startFrame: 24, endFrame: 96, text: '처음' };
const form = { source: cue, start: 1, end: 4, text: ' 바꾼 문장 ' };
it('edits exactly the original cue and applies the same time validation as import', () => {
  expect(replaceCue([cue], form)[0].text).toBe('바꾼 문장');
  expect(() => replaceCue([{ ...cue, text: '다른 변경' }], form)).toThrow(
    /변경/
  );
  expect(() => replaceCue([cue], { ...form, source: null })).toThrow(/겹치/);
  expect(() => replaceCue([cue], { ...form, start: '' })).toThrow(/시간/);
  expect(
    replaceCue([cue], { ...form, source: null, start: 4, end: 6 })
  ).toHaveLength(2);
});
it('retains invalid, unfinished fields across tabs, and ignores corrupt storage', () => {
  expect(readForm(JSON.stringify({ ...form, start: '' }))?.start).toBe('');
  expect(readForm('{}')).toBeNull();
  expect(readForm('{')).toBeNull();
});

it('offers a split on occupied time, defaults to the middle, and fills only a gap', () => {
  const later = { ...cue, startFrame: 96, endFrame: 132 };
  expect(insertionAt([cue, later], 24)).toEqual({
    kind: 'split',
    boundary: 60,
    current: cue
  });
  expect(insertionAt([cue, later], 34)).toEqual({
    kind: 'split',
    boundary: 34,
    current: cue
  });
  expect(insertionAt([cue, later], 10)).toEqual({
    kind: 'add',
    start: 10,
    end: 24
  });
  expect(insertionAt([cue, later], 132)).toEqual({
    kind: 'add',
    start: 132,
    end: 180
  });
  expect(insertionAt([cue], 720)).toBeNull();
  expect(insertionAt(Array(80).fill(cue), 240)).toBeNull();
});
it('names the invalid cue and offending interval', () => {
  expect(() => replaceCue([cue], { ...form, text: '  ' })).toThrow(
    /1번 자막 문구/
  );
  expect(() => replaceCue([cue], { ...form, start: 8 })).toThrow(/끝 시간/);
  expect(() =>
    replaceCue([cue], { ...form, source: null, start: 2, end: 4 })
  ).toThrow(/1번과 2번.+2~4초/);
});

it('preserves the first half of a split caption through preview and draft recovery', () => {
  const restored = readForm(JSON.stringify({ ...form, split: true, start: 2 }));
  expect(replaceCue([cue], restored!)).toEqual([
    { ...cue, endFrame: 48 },
    { ...cue, startFrame: 48, text: '바꾼 문장' }
  ]);
});
