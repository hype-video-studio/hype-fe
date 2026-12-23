import type { VideoPlan } from '#shared/studio';
import type { Tier, VideoCut } from './external-video';
import type { NativeTask, WanProfile } from '../device/wan';

// Durations are wall-clock seconds, never the playback length or a progress percentage.
export type TimeEstimate = { low: number; high: number; note?: string };

export function elapsedLabel(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  return [
    hours && hours + '시간',
    minutes && minutes + '분',
    (!s || s % 60) && (s % 60) + '초'
  ]
    .filter(Boolean)
    .join(' ');
}

function minutesLabel(minutes: number) {
  if (minutes < 60) return minutes + '분';
  const rest = minutes % 60;
  return Math.floor(minutes / 60) + '시간' + (rest ? ' ' + rest + '분' : '');
}

export function rangeLabel(estimate: TimeEstimate, elapsed = 0) {
  const low = Math.max(0, estimate.low - elapsed);
  const high = estimate.high - elapsed;
  if (high <= 0) return '';
  if (high <= 60) {
    // Keep a short lower bound (for example 3–15 s) when rounding longer jobs.
    const step = high <= 10 || (low > 0 && low < 5) ? 1 : 5;
    const end = Math.ceil(high / step) * step;
    const start = Math.floor(low / step) * step;
    if (!start) return end + '초 이내';
    return (start < end ? start + '~' : '') + end + '초';
  }
  const end = Math.ceil(high / 60);
  if (low < 5) return minutesLabel(end) + ' 이내';
  const start = Math.floor(low / 60);
  if (!start) return Math.floor(low / 5) * 5 + '초~' + minutesLabel(end);
  if (start === end) return minutesLabel(end);
  return (
    (end < 60 ? String(start) : minutesLabel(start)) + '~' + minutesLabel(end)
  );
}

// Benchmarks, not a service guarantee. CHECKLIST.md records a 23 s 30-second photo
// movie, a 3.39 s depth preview, 18.72 s for four depth cuts and 133 s for ACE-Step.
export const photoEstimate: TimeEstimate = { low: 15, high: 40 };
export const depthPreviewEstimate: TimeEstimate = { low: 3, high: 10 };
export function depthEstimate(count: number): TimeEstimate | undefined {
  if (!count) return;
  return { low: 8 + count * 2, high: 18 + count * 5 };
}

export function musicEstimate(
  local: boolean,
  recommended: boolean,
  lastSeconds?: number
): TimeEstimate {
  if (!local)
    return recommended
      ? {
          low: 3,
          high: 20,
          note: '처음에는 스타일 추천 모델을 불러오는 시간이 더 걸릴 수 있어요.'
        }
      : { low: 1, high: 5 };
  if (lastSeconds && Number.isFinite(lastSeconds) && lastSeconds > 0)
    return {
      low: Math.max(1, Math.floor(lastSeconds * 0.8)),
      high: Math.ceil(lastSeconds * 1.25) + (recommended ? 10 : 0),
      note:
        '이 작업의 최근 음악 생성 시간 ' + elapsedLabel(lastSeconds) + ' 기준'
    };
  return { low: 120, high: 180 };
}

export function photoMovieEstimate(score: boolean): TimeEstimate {
  if (!score) return photoEstimate;
  const music = musicEstimate(true, false);
  return {
    low: photoEstimate.low + music.low,
    high: photoEstimate.high + music.high,
    note: 'ACE-Step 연주곡 생성과 사진 합성을 포함해요.'
  };
}

export function exportEstimate(
  fhd: boolean,
  durationSeconds = 30
): TimeEstimate {
  const ratio = Math.max(1, durationSeconds) / 30;
  return {
    low: Math.max(1, Math.ceil((fhd ? 10 : 3) * ratio)),
    high: Math.max(3, Math.ceil((fhd ? 40 : 15) * ratio))
  };
}

// Per-cut diffusion cost depends on the sampling profile, not the length of
// the edited cut. Only the finishing pass scales with timeline seconds.
// The RTX 2080 measurements are in tools/motion/README.md. DETAIL and CINEMA
// are rough extrapolations for higher pixel/frame counts, not measured results.
const generation: Record<WanProfile, [number, number]> = {
  COMPACT: [90, 140],
  DETAIL: [180, 420],
  STAGED: [780, 960],
  STAGED_HD: [900, 1200],
  STAGED_HD_45: [1440, 1800],
  STAGED_FHD_AREA: [1440, 1860],
  CINEMA: [900, 1500]
};

type ShotTime = NonNullable<NativeTask['shotTimes']>[number];
function typical(values: number[]) {
  const samples = values
    .filter((s) => Number.isFinite(s) && s > 0)
    .sort((a, b) => a - b);
  return samples.length ? samples[Math.floor(samples.length / 2)] : undefined;
}

export function wanEstimate(
  profile: WanProfile | undefined,
  seconds: number[],
  enhanced: boolean,
  recent?: NativeTask,
  active = false
): TimeEstimate | undefined {
  if (!profile || !generation[profile] || !seconds.length) return;
  const times: ShotTime[] =
    recent?.profile === profile && (active || recent.phase === 'COMPLETE')
      ? (recent.shotTimes ?? [])
      : [];
  const observed = typical(times.map((t) => t.generationMillis / 1000));
  const [baseLow, baseHigh] = generation[profile];
  const area = profile === 'STAGED_FHD_AREA';
  // Include setup and one final 30s assembly, even for a single selected cut.
  let low = 10,
    high = 35;
  for (const [i, duration] of seconds.entries()) {
    const completed = active && times[i];
    if (
      completed &&
      completed.generationMillis > 0 &&
      completed.finishingMillis >= 0
    ) {
      const actual =
        (completed.generationMillis + completed.finishingMillis) / 1000;
      low += actual;
      high += actual;
      continue;
    }
    const length = duration > 0 ? duration : 5;
    low += observed ? observed * 0.8 : baseLow;
    high += observed ? observed * 1.25 : baseHigh;
    low += enhanced ? length * (area ? 3 : 12) : 2;
    high += enhanced ? length * (area ? 6 : 35) : 15;
  }
  const basis = observed
    ? active
      ? '완료된 컷 기준'
      : '같은 모델의 최근 기록 기준'
    : profile === 'DETAIL' || profile === 'CINEMA'
      ? '비슷한 해상도와 프레임 수로 추정'
      : 'RTX 2080 기준';
  return {
    low,
    high,
    note:
      basis +
      ' · ' +
      seconds.length +
      '컷' +
      (enhanced ? ' · AI 후처리 포함' : ' · 기본 보간 포함')
  };
}

// External queues have no guaranteed latency. Use wide planning ranges and
// distinguish polling an existing file from generating a new one.
export function googleEstimate(
  cuts: readonly Pick<VideoCut, 'billableSeconds'>[],
  resolution: Tier,
  received = false
): TimeEstimate | undefined {
  if (!cuts.length && !received) return;
  let { low, high } = exportEstimate(resolution === 'OMNI_1080P');
  if (received) {
    low += 5;
    high += 60;
  }
  for (const cut of cuts) {
    low += 30;
    high += cut.billableSeconds <= 5 ? 120 : 200;
  }
  return {
    low,
    high,
    note: cuts.length
      ? '계획용 추정치예요. Google 대기 상황에 따라 더 걸릴 수 있어요.'
      : '접수된 영상을 받아 합치는 시간이에요.'
  };
}

// Original HYPE FLOW provider plan. Submitted clips remain in progress but
// must not be included in new billable requests. READY segments are reused.
export function planEstimate(
  plan?: VideoPlan | null
): TimeEstimate | undefined {
  if (!plan) return;
  if (plan.provider === 'local-photo')
    return photoMovieEstimate(!!plan.newAudio);
  const remaining = plan.segmentStatuses?.length
    ? plan.segments.filter((_, i) => plan.segmentStatuses?.[i] !== 'READY')
        .length
    : Math.max(0, plan.segments.length - plan.readySegments);
  if (!remaining && !plan.newAudio)
    return plan.segments.length
      ? { low: 5, high: 30, note: '저장된 영상을 합치는 시간이에요.' }
      : undefined;
  return providerEstimate(remaining, plan.provider, !!plan.newAudio);
}

export function providerEstimate(
  count?: number | null,
  provider?: string | null,
  newAudio = false
): TimeEstimate | undefined {
  const remaining = count ?? 0;
  if (!remaining && !newAudio) return;
  const agnes = provider === 'agnes-video-2.5-flash';
  const audio = newAudio ? musicEstimate(true, false) : undefined;
  return {
    low: remaining * (agnes ? 180 : 60) + (audio?.low ?? 0) + 5,
    high: remaining * (agnes ? 600 : 900) + (audio?.high ?? 0) + 30,
    note: '생성 대기 시간에 따라 달라져요.'
  };
}
