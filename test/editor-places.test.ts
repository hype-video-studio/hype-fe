import { expect, it } from 'vitest';
import { withEditorPlaces } from '../shared/editor-places';
import type { Script } from '../shared/studio';

const script: Script = {
  title: '경주로 떠나요',
  musicStyle: null,
  cuts: ['월정교', '경주 첨성대', '경주 첨성대'].map((place, index) => ({
    title: index === 1 ? '나만의 첫인상' : place,
    place,
    scene: place + '의 아침',
    motion: place + ' 앞에서 천천히',
    lyric: null,
    photo: {
      origin: index === 1 ? 'UPLOAD' : null,
      url: 'source-' + index,
      credit: '',
      license: '',
      sourceUrl: null
    },
    continuePrevious: index === 2,
    startSecond: index * 10,
    endSecond: index * 10 + 10
  }))
};

it('renames only selected shots, including old place references and automatic captions', () => {
  const result = withEditorPlaces(script, [
    '  영도대교  ',
    '경주 첨성대',
    '경주 첨성대'
  ]);
  expect(result.cuts[0]).toMatchObject({
    place: '영도대교',
    title: '영도대교',
    scene: '영도대교의 아침',
    motion: '영도대교 앞에서 천천히',
    photo: null,
    startSecond: 0,
    endSecond: 10
  });
  expect(result.cuts[1]).toBe(script.cuts[1]);
  expect(result.cuts[2]).toBe(script.cuts[2]);
  expect(script.cuts[0].place).toBe('월정교');
  expect(result.title).toBe(script.title);
});
it('keeps a custom caption and personal upload and separates shots at different places', () => {
  const changed = withEditorPlaces(script, [
    '월정교',
    '퇴근길 쉼터',
    '경주 황리단길'
  ]);
  expect(changed.cuts[1].title).toBe('나만의 첫인상');
  expect(changed.cuts[1].photo).toEqual(script.cuts[1].photo);
  expect(changed.cuts[2].continuePrevious).toBe(false);
  expect(
    withEditorPlaces(script, ['월정교', '정동길', '정동길']).cuts[2]
      .continuePrevious
  ).toBe(true);
});
it('respects title limits, preserves literal names and does not split a surrogate pair', () => {
  const place = '길'.repeat(59) + '🌳 광장';
  const changed = withEditorPlaces(script, [place, '달빛 $& 길', '']);
  expect(changed.cuts[0].title).toBe('길'.repeat(59));
  expect(changed.cuts[0].place).toBe(place);
  expect(changed.cuts[1].scene).toBe('달빛 $& 길의 아침');
  expect(changed.cuts[2]).toBe(script.cuts[2]);
});
