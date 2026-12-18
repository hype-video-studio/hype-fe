import { expect, it } from 'vitest';
import {
  describeRoute,
  initialPlan,
  validatePlan,
  exchangeStops
} from '../shared/plan';

const choices = ['바다', '숲', '항구', '모래', '시장', '전망대'];
const idea = {
  kind: 'kind1' as const,
  title: '푸른 길',
  hook: '파도를 따라서',
  itinerary: choices.slice(0, 4),
  treatment: {
    choices,
    photos: {},
    placeholders: false,
    transition: '페이드',
    style: '걷기',
    reason: '산책'
  }
};

it('keeps locked places intact and changes only the requested stop', () => {
  const draft = initialPlan(idea);
  draft.locked[0] = true;
  expect(exchangeStops(draft, choices, 0).route).toEqual(idea.itinerary);
  expect(exchangeStops(draft, choices, 1).route).toEqual([
    '바다',
    '시장',
    '항구',
    '모래'
  ]);
  expect(exchangeStops(draft, choices).route).toEqual([
    '바다',
    '시장',
    '전망대',
    '모래'
  ]);
  expect(draft.route).toEqual(idea.itinerary);
});

it('keeps a valid local selection and ignores changed or broken browser data', () => {
  const draft = exchangeStops(initialPlan(idea), choices, 2);
  draft.audio = 'SILENT';
  expect(validatePlan(idea, JSON.parse(JSON.stringify(draft)))).toEqual(draft);
  for (const value of [
    null,
    {},
    { ...draft, locked: [false] },
    { ...draft, route: ['바다', '숲', '항구', '항구'] },
    { ...draft, route: ['바다', '숲', '항구', '미등록'] }
  ]) {
    expect(validatePlan(idea, value)).toEqual(initialPlan(idea));
  }
});

it('uses the selected first and last stops without changing the identity of the stored plan', () => {
  const original = {
    ...idea,
    title: '바다로',
    hook: '바다에서',
    lyrics: {
      title: '바다로',
      genre: '팝',
      lines: ['바다에', '숲 너머', '모래 앞'] as [string, string, string]
    }
  };
  const route = ['숲', '바다', '모래', '항구'];
  const revised = describeRoute(original, route);
  expect(revised.title).toBe('숲 · 걷기');
  expect(revised.hook).toBe('숲에서');
  expect(revised.lyrics?.lines).toEqual(['숲에', '바다 너머', '항구 앞']);
  expect(original.title).toBe('바다로');
  expect(describeRoute(original, idea.itinerary)).toBe(original);
});
