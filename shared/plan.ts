import type { Idea } from './types/idea';
import type { AudioMode } from './studio';

export type PlanDraft = {
  route: string[];
  locked: boolean[];
  audio: Exclude<AudioMode, 'VOCAL'>;
  reviewedDirection?: string;
};

export const initialPlan = (idea: Idea): PlanDraft => ({
  route: [...(idea.itinerary ?? [])],
  locked: (idea.itinerary ?? []).map(() => false),
  audio: 'INSTRUMENTAL'
});

export function validatePlan(idea: Idea, value: unknown): PlanDraft {
  const clean = initialPlan(idea);
  if (!value || typeof value !== 'object') return clean;
  const saved = value as Partial<PlanDraft>;
  const allowed = idea.treatment?.choices ?? clean.route;
  if (
    !Array.isArray(saved.route) ||
    !Array.isArray(saved.locked) ||
    saved.route.length !== clean.route.length ||
    saved.locked.length !== clean.locked.length ||
    !saved.locked.every((item) => typeof item === 'boolean') ||
    new Set(saved.route).size !== saved.route.length ||
    !saved.route.every((item) => allowed.includes(item)) ||
    (saved.audio !== 'SILENT' && saved.audio !== 'INSTRUMENTAL')
  )
    return clean;
  return {
    route: saved.route,
    locked: saved.locked,
    audio: saved.audio,
    ...(typeof saved.reviewedDirection === 'string'
      ? { reviewedDirection: saved.reviewedDirection.slice(0, 300) }
      : {})
  };
}

// Keep these cue positions aligned with LocalStoryboards, including 한글 ordinals.
function cueIndex(text: string, length: number) {
  const number = text.match(/(?<!\d)([1-8])\s*(?:번|컷|장면)/u);
  if (number) return Number(number[1]) - 1;
  const ordinal = text.match(/(첫|두|세|네|다섯|여섯|일곱|여덟)\s*번째/u);
  if (ordinal)
    return ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟'].indexOf(
      ordinal[1]
    );
  if (/마지막|마무리|엔딩|끝\s*(컷|장면)/u.test(text)) return length - 1;
  return /첫|시작|오프닝/u.test(text) ? 0 : -1;
}

// Use the same allowed choices as PlanStops. A deliberate manual edit wins over
// an unchanged note. A place can never displace a locked stop or appear twice.
export function directedRoute(plan: PlanDraft, idea: Idea, direction: string) {
  const note = direction.trim();
  const choices = idea.treatment?.choices;
  if (
    !note ||
    !choices?.length ||
    !plan.route.length ||
    plan.reviewedDirection === note
  )
    return plan.route;
  const route = [...plan.route];
  for (const part of note.split(/[,，.!?。;\n]+|(?<=하고)\s+/u)) {
    if (/빼|제외|말고|넣지|않|아닌|아니라|대신/u.test(part)) continue;
    const index = cueIndex(part, route.length);
    if (index < 0 || index >= route.length || plan.locked[index]) continue;
    const compact = part.replaceAll(/\s/g, '');
    const names = choices.filter((place) =>
      compact.includes(place.replaceAll(/\s/g, ''))
    );
    const hits = names.length
      ? names
      : choices.filter((place) => {
          const short = place
            .replace(/^\S+\s+/, '')
            .replace(/(해수욕장|해변| 일원)$/, '')
            .replaceAll(/\s/g, '');
          return short.length >= 2 && compact.includes(short);
        });
    if (hits.length !== 1) continue;
    const from = route.indexOf(hits[0]);
    if (from >= 0 && plan.locked[from]) continue;
    if (from >= 0) route[from] = route[index];
    route[index] = hits[0];
  }
  return route;
}

export function exchangeStops(
  plan: PlanDraft,
  choices: string[],
  index?: number
) {
  const available = choices.filter((place) => !plan.route.includes(place));
  const route = plan.route.map((stop, i) => {
    if (plan.locked[i] || (index !== undefined && i !== index)) return stop;
    return available.shift() ?? stop;
  });
  return { ...plan, route };
}

// Keep the fallback shots aligned with LocalStoryboards.
const replacementShots = [
  {
    scene: '장소를 알아볼 수 있는 특징을 담아요.',
    motion: '눈높이에서 천천히 시야를 넓혀요.'
  },
  {
    scene: '표면의 질감이나 무늬를 가까이 담아요.',
    motion: '가까이 다가가 화면을 잠시 고정해요.'
  },
  {
    scene: '빛이나 색이 달라지는 부분을 찾아요.',
    motion: '시선을 한 지점에 두고 짧게 멈춰요.'
  },
  {
    scene: '장소의 전체 모습을 한눈에 보여 주세요.',
    motion: '천천히 물러나면서 마지막 2초에 여백을 남겨요.'
  }
];

// Matches the server's local storyboard. The original card still identifies the saved choice.
export function describeRoute(idea: Idea, route?: string[]): Idea {
  const previous = idea.itinerary;
  if (
    !previous?.length ||
    !idea.treatment ||
    !route ||
    previous.length !== route.length ||
    route.every((p, i) => p === previous[i])
  )
    return idea;
  let treatment = idea.treatment;
  const firstChanged = route[0] !== previous[0];
  const focus = firstChanged
    ? route[0]
    : route.at(-1) !== previous.at(-1)
      ? route.at(-1)
      : null;
  const title = focus ? `${focus} · ${treatment.style}` : idea.title;
  let hook = idea.hook.replaceAll(previous[0], () => route[0]);
  const originalSequence = treatment.sequence;
  if (route.length < 3 && originalSequence?.length === 4) {
    const shotsPerPlace = originalSequence.length / route.length;
    const sequence = route.flatMap((place, index) => {
      const previousIndex = previous.indexOf(place);
      const shots = previousIndex < 0 ? replacementShots : originalSequence;
      const start = (previousIndex < 0 ? index : previousIndex) * shotsPerPlace;
      return shots.slice(start, start + shotsPerPlace);
    });
    hook = `${route[0]} · ${sequence[0].scene}`;
    treatment = { ...treatment, sequence };
  } else if (firstChanged && idea.hook.startsWith(previous[0] + ' · ')) {
    hook = `${route[0]} · ${replacementShots[0].scene}`;
  }
  function line(text: string) {
    const i = previous!.findIndex((stop) => text.startsWith(stop));
    return i < 0 ? text : route![i] + text.slice(previous![i].length);
  }
  const lyrics = idea.lyrics;
  return {
    ...idea,
    title,
    hook,
    treatment,
    itinerary: route,
    lyrics: lyrics
      ? {
          ...lyrics,
          title,
          lines: [
            line(lyrics.lines[0]),
            line(lyrics.lines[1]),
            line(lyrics.lines[2])
          ]
        }
      : lyrics
  };
}
