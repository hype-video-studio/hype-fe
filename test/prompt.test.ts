import { it, expect } from 'vitest';
import { durationConflict, asThirtySeconds } from '#shared/prompt';
it('acknowledges incompatible requests before setting up a 30 second project', () => {
  expect(durationConflict('부산 15초 관광 홍보 영상')).toBe('15초');
  expect(durationConflict('여수 30초 영상')).toBeNull();
  expect(durationConflict('Busan 60s')).toBe('60s');
  expect(durationConflict('30대 1분 여행')).toBe('1분');
  expect(asThirtySeconds('부산 15초짜리 관광 영상')).toBe(
    '부산 30초 관광 영상'
  );
});
