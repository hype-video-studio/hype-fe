import { expect, it } from 'vitest';
import {
  describeRoute,
  directedRoute,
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

it('previews a requested opening, numbered stop and ending using only approved destinations', () => {
  const draft = initialPlan(idea);
  const note = '첫 장면은 전망대, 2번 컷은 시장. 마지막은 바다로 마무리해 줘';
  expect(directedRoute(draft, idea, note)).toEqual([
    '전망대',
    '시장',
    '항구',
    '바다'
  ]);
  expect(draft.route).toEqual(idea.itinerary);
  expect(directedRoute(draft, idea, '첫 장면은 없는 곳')).toEqual(draft.route);
  expect(directedRoute(draft, idea, '마지막은 시장과 모래')).toEqual(
    draft.route
  );
  expect(
    directedRoute({ ...draft, reviewedDirection: note }, idea, note)
  ).toEqual(draft.route);
  draft.locked[0] = true;
  expect(directedRoute(draft, idea, note)).toEqual([
    '바다',
    '시장',
    '항구',
    '모래'
  ]);
});

it('understands Korean shot numbers and never promotes an excluded place', () => {
  const draft = initialPlan(idea);
  const note =
    '첫 장면은 시장 빼 주세요. 두 번째 컷은 전망대에서 시작해 줘. 세번째는 바다';
  expect(directedRoute(draft, idea, note)).toEqual([
    '항구',
    '전망대',
    '바다',
    '모래'
  ]);
  expect(directedRoute(draft, idea, '')).toEqual(idea.itinerary);
});

it('can swap the same two existing stops and accepts an unambiguous short name', () => {
  const stops = ['경주 불국사', '경주 첨성대', '월정교', '경주 보문관광단지'];
  const saved = {
    ...idea,
    itinerary: stops,
    treatment: { ...idea.treatment, choices: stops }
  };
  const note = '월정교로 시작하고 마지막은 첨성대';
  const preview = directedRoute(initialPlan(saved), saved, note);
  expect(preview).toEqual([
    '월정교',
    '경주 보문관광단지',
    '경주 불국사',
    '경주 첨성대'
  ]);
  expect(new Set(preview).size).toEqual(4);
});

it('keeps a valid local selection and ignores changed or broken browser data', () => {
  const draft = exchangeStops(initialPlan(idea), choices, 2);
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

it('restores route, locks and direction from a legacy plan without storing its score', () => {
  const draft = {
    ...exchangeStops(initialPlan(idea), choices, 2),
    locked: [false, true, false, false],
    reviewedDirection: '마지막 장면은 바다'
  };
  expect(validatePlan(idea, { ...draft, audio: 'INSTRUMENTAL' })).toEqual(
    draft
  );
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

const closeUps = [
  { scene: '파도를 담아요.', motion: '흐름을 따라가요.' },
  { scene: '물결을 가까이 담아요.', motion: '시선을 고정해요.' },
  { scene: '나뭇잎을 담아요.', motion: '위로 움직여요.' },
  { scene: '숲의 풍경을 담아요.', motion: '뒤로 물러나요.' }
];

it('moves the original close-up shots with their place when the route is reordered', () => {
  const original = {
    ...idea,
    itinerary: ['바다', '숲'],
    treatment: { ...idea.treatment, sequence: closeUps }
  };
  const revised = describeRoute(original, ['숲', '바다']);
  expect(revised.kind).toBe(original.kind);
  expect(revised.title).toBe('숲 · 걷기');
  expect(revised.hook).toBe('숲 · 나뭇잎을 담아요.');
  expect(revised.treatment?.sequence).toEqual([
    closeUps[2],
    closeUps[3],
    closeUps[0],
    closeUps[1]
  ]);
  expect(original.treatment.sequence).toBe(closeUps);
});

it.each([
  { before: ['바다'], after: ['전망대'], count: 4, kept: [] },
  {
    before: ['바다', '숲'],
    after: ['전망대', '숲'],
    count: 2,
    kept: closeUps.slice(2)
  }
])(
  'uses place-neutral shots for the new first stop of $after',
  ({ before, after, count, kept }) => {
    const original = {
      ...idea,
      itinerary: before,
      treatment: { ...idea.treatment, sequence: closeUps }
    };
    const revised = describeRoute(original, after);
    const sequence = revised.treatment?.sequence;
    expect(revised.hook).toBe('전망대 · 장소를 알아볼 수 있는 특징을 담아요.');
    expect(sequence).toHaveLength(4);
    expect(sequence?.[0]).toEqual({
      scene: '장소를 알아볼 수 있는 특징을 담아요.',
      motion: '눈높이에서 천천히 시야를 넓혀요.'
    });
    expect(sequence?.slice(count)).toEqual(kept);
    expect(sequence?.slice(0, count)).not.toEqual(closeUps.slice(0, count));
  }
);

it('uses a place-neutral legacy hook only when its first stop changes', () => {
  const original = { ...idea, hook: '바다 · 음식이 나오는 모습을 담아요.' };
  const revised = describeRoute(original, ['시장', '숲', '항구', '모래']);
  expect(revised.hook).toBe('시장 · 장소를 알아볼 수 있는 특징을 담아요.');
  const lastChanged = describeRoute(original, ['바다', '숲', '항구', '시장']);
  expect(lastChanged.hook).toBe(original.hook);
});
