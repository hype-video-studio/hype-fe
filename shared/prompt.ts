export const travelNotice = '지금은 여행지 관련 영상만 만들 수 있어요.';
export const destinationHint =
  '‘경주 월정교 야경’처럼 지역이나 명소 이름을 넣어 주세요.';
export const destinationError = travelNotice + ' ' + destinationHint;

export async function travelIssue(response: Response): Promise<string | null> {
  if (response.status !== 422) return null;
  const data = await response.json().catch(() => null);
  switch (data?.code) {
    case 'TRAVEL_DESTINATION_REQUIRED':
      return destinationError;
    case 'TRAVEL_DIRECTION_REQUIRED':
      return '추가 지시에는 여행 장면에 관한 내용만 적어 주세요. 예를 들어 “첫 장면은 넓게, 마지막은 천천히 줌인”처럼요.';
    case 'TRAVEL_MEDIA_REQUIRED':
      return '공용 AI에서는 등록된 여행지의 추천 사진과 기본 가사를 사용해 주세요. 장면 설명과 연출 지시도 여행에 맞는지 확인해 주세요.';
    default:
      return null;
  }
}

export async function needsDestination(response: Response) {
  return (await travelIssue(response)) === destinationError;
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
