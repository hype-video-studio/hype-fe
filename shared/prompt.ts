export const travelNotice = '지금은 여행지 관련 영상만 만들 수 있어요.';
export const destinationHint =
  '‘경주 월정교 야경’처럼 지역이나 명소 이름을 넣어 주세요.';
export const destinationError = travelNotice + ' ' + destinationHint;

export async function needsDestination(response: Response) {
  if (response.status !== 422) return false;
  const data = await response.json().catch(() => null);
  return data?.code === 'TRAVEL_DESTINATION_REQUIRED';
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
