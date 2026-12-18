import type { Idea } from './types/idea';
import type { AudioMode } from './studio';

export type PlanDraft = {
  route: string[];
  locked: boolean[];
  audio: Exclude<AudioMode, 'VOCAL'>;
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
  return { route: saved.route, locked: saved.locked, audio: saved.audio };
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
