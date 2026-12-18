import { expect, it } from 'vitest';
import { initialPlan, validatePlan, exchangeStops } from '../shared/plan';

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
