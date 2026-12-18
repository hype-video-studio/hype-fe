import { it, expect } from 'vitest';
import { replaceCue, readForm } from '~/utils/captionForm';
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
