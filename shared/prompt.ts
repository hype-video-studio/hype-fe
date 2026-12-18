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
