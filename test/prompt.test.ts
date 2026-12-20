import { it, expect } from 'vitest';
import {
  durationConflict,
  asThirtySeconds,
  destinationError,
  isTopicError,
  topicIssue,
  travelIssue
} from '#shared/prompt';
it('recognizes only travel rejections and leaves other error responses to their own flow', async () => {
  const body = { code: 'TRAVEL_DESTINATION_REQUIRED' };
  expect(await topicIssue(Response.json(body, { status: 422 }))).toEqual({
    error: destinationError
  });
  expect(await topicIssue(Response.json(body, { status: 401 }))).toBeNull();
  expect(await topicIssue(new Response('', { status: 422 }))).toBeNull();
  expect(
    await topicIssue(Response.json({ code: 'BAD_PLAN' }, { status: 422 }))
  ).toBeNull();
});
it('distinguishes a searchable destination from unsupported listings, unavailable themes and unrelated errors', async () => {
  const notice = (code: string, suggestion?: string) =>
    topicIssue(Response.json({ code, suggestion }, { status: 422 }));
  const dining = await notice('TRAVEL_DINING_UNSUPPORTED', '서울 먹거리 골목');
  expect(dining?.error).toContain('맛집');
  expect(dining?.suggestion).toBe('서울 먹거리 골목');
  expect(isTopicError(dining!.error)).toBe(true);
  expect(
    (await notice('TRAVEL_CAFE_UNSUPPORTED', '성수동 카페거리'))?.suggestion
  ).toBe('성수동 카페거리');
  expect((await notice('TRAVEL_BUSINESS_UNSUPPORTED'))?.error).toContain(
    '업체'
  );
  expect(
    (await notice('TRAVEL_THEME_UNAVAILABLE', '서울 먹거리 골목'))?.suggestion
  ).toBeUndefined();
  expect(
    (await notice('TRAVEL_DINING_UNSUPPORTED', '서울 명소'))?.suggestion
  ).toBeUndefined();
  expect(await notice('TRAVEL_DIRECTION_REQUIRED')).toBeNull();
  expect(await notice('constructor')).toBeNull();
  const response = Response.json({ id: 'not-consumed' });
  expect(await topicIssue(response)).toBeNull();
  expect(await response.json()).toEqual({ id: 'not-consumed' });
});
it('distinguishes rejected direction and media from unrelated errors and preserves success bodies', async () => {
  const rejected = (code: string) => Response.json({ code }, { status: 422 });
  expect(await travelIssue(rejected('TRAVEL_DIRECTION_REQUIRED'))).toContain(
    '추가 지시'
  );
  expect(await travelIssue(rejected('TRAVEL_MEDIA_REQUIRED'))).toContain(
    '추천 사진'
  );
  expect(await travelIssue(rejected('OTHER'))).toBeNull();
  const success = Response.json({ ideas: [] });
  expect(await travelIssue(success)).toBeNull();
  expect(await success.json()).toEqual({ ideas: [] });
});
it('acknowledges incompatible requests before setting up a 30 second project', () => {
  expect(durationConflict('부산 15초 관광 홍보 영상')).toBe('15초');
  expect(durationConflict('여수 30초 영상')).toBeNull();
  expect(durationConflict('Busan 60s')).toBe('60s');
  expect(durationConflict('30대 1분 여행')).toBe('1분');
  expect(asThirtySeconds('부산 15초짜리 관광 영상')).toBe(
    '부산 30초 관광 영상'
  );
});
