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

// Matches the server's local storyboard title. The original card still identifies the saved choice.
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
  const focus =
    route[0] !== previous[0]
      ? route[0]
      : route.at(-1) !== previous.at(-1)
        ? route.at(-1)
        : null;
  const title = focus ? `${focus} · ${idea.treatment.style}` : idea.title;
  function line(text: string) {
    const i = previous!.findIndex((stop) => text.startsWith(stop));
    return i < 0 ? text : route![i] + text.slice(previous![i].length);
  }
  const lyrics = idea.lyrics;
  return {
    ...idea,
    title,
    hook: idea.hook.replaceAll(previous[0], () => route[0]),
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
