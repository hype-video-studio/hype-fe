export const destinationError =
  '지금은 여행지 관련 영상만 만들 수 있어요. ‘경주 월정교 야경’처럼 지역이나 명소 이름을 넣어 주세요.';
export const directionError =
  '추가 지시에는 여행 장면에 관한 내용만 적어 주세요. 예를 들어 “첫 장면은 넓게, 마지막은 천천히 줌인”처럼요.';

const topicErrors: Record<string, string> = {
  TRAVEL_DESTINATION_REQUIRED: destinationError,
  TRAVEL_DINING_UNSUPPORTED:
    '지금은 여행지 영상만 만들 수 있어요. 개별 맛집이나 식당 추천은 지원하지 않아요.',
  TRAVEL_CAFE_UNSUPPORTED:
    '지금은 여행지 영상만 만들 수 있어요. 개별 카페 추천은 지원하지 않아요.',
  TRAVEL_BUSINESS_UNSUPPORTED:
    '지금은 여행지 영상만 만들 수 있어요. 업체나 상품 대신 둘러볼 명소를 입력해 주세요.',
  TRAVEL_THEME_UNAVAILABLE:
    '이 지역에서 조건에 맞는 여행지를 찾지 못했어요. 지역이나 조건을 바꾸거나 명소 이름을 입력해 주세요.'
};
export type TopicNotice = { error: string; suggestion?: string };
export function isTopicError(message: string) {
  return Object.values(topicErrors).includes(message);
}
export function topicNotice(
  data?: { code?: string; suggestion?: string } | null
): TopicNotice | null {
  const code = data?.code;
  if (typeof code !== 'string' || !Object.hasOwn(topicErrors, code))
    return null;
  const suggestion = data?.suggestion;
  const offer =
    typeof suggestion === 'string' &&
    suggestion.length <= 100 &&
    ((code === 'TRAVEL_DINING_UNSUPPORTED' &&
      suggestion.endsWith(' 먹거리 골목')) ||
      (code === 'TRAVEL_CAFE_UNSUPPORTED' && suggestion.endsWith(' 카페거리')));
  return { error: topicErrors[code], ...(offer ? { suggestion } : {}) };
}
async function rejection(response: Response) {
  return response.status === 422 ? response.json().catch(() => null) : null;
}
export async function topicIssue(response: Response) {
  return topicNotice(await rejection(response));
}
export async function travelIssue(response: Response): Promise<string | null> {
  const data = await rejection(response);
  switch (data?.code) {
    case 'TRAVEL_DIRECTION_REQUIRED':
      return directionError;
    case 'TRAVEL_MEDIA_REQUIRED':
      return '공용 AI에서는 등록된 여행지의 추천 사진과 기본 가사를 사용해 주세요. 장면 설명과 연출 지시도 여행에 맞는지 확인해 주세요.';
    default:
      return topicNotice(data)?.error ?? null;
  }
}

// The timeline is fixed at 720 frames. Resolve duration conflicts before creating a row.
const requested =
  /(?<!\d)(\d{1,4}(?:\.\d+)?)\s*(초(?:짜리|간)?|분(?:짜리|간)?|seconds?\b|secs?\b|s\b|min(?:utes?)?\b)/gi;
export function durationConflict(prompt: string) {
  const match = Array.from(prompt.matchAll(requested)).find(
    (m) => Number(m[1]) * (/^(분|min)/i.test(m[2]) ? 60 : 1) !== 30
  );
  return match?.[0] ?? null;
}
export function asThirtySeconds(prompt: string) {
  return prompt.replace(requested, '30초');
}
