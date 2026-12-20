import { it, expect } from 'vitest';
import {
  durationConflict,
  asThirtySeconds,
  needsDestination,
  travelIssue
} from '#shared/prompt';
it('recognizes only travel rejections and leaves other error responses to their own flow', async () => {
  const body = { code: 'TRAVEL_DESTINATION_REQUIRED' };
  expect(await needsDestination(Response.json(body, { status: 422 }))).toBe(
    true
  );
  expect(await needsDestination(Response.json(body, { status: 401 }))).toBe(
    false
  );
  expect(await needsDestination(new Response('', { status: 422 }))).toBe(false);
  expect(
    await needsDestination(Response.json({ code: 'BAD_PLAN' }, { status: 422 }))
  ).toBe(false);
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
