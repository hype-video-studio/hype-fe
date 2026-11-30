import { PLATFORMS, type Idea, type Lyrics, type Platform } from './model';
import { createMockIdeas } from './mocks/mock-ideas';
import { createMockLyrics } from './mocks/mock-production';

export type Production =
  | { stage: 'writing' }
  | { stage: 'lyrics-ready'; lyrics: Lyrics }
  | { stage: 'rendering'; lyrics: Lyrics; renderedCuts: number }
  | { stage: 'merging'; lyrics: Lyrics }
  | { stage: 'publishing'; lyrics: Lyrics; published: Platform[] };

export type Session =
  | { phase: 'discovering'; prompt: string }
  | {
      phase: 'choosing';
      prompt: string;
      ideas: Idea[];
      /** The card the user clicked, held on screen until the board opens. */
      picked: Idea | null;
    }
  | { phase: 'producing'; prompt: string; idea: Idea; production: Production };

export type ProducingSession = Extract<Session, { phase: 'producing' }>;

export const DISCOVERY_MS = 2000;
/** Long enough for the picked card to rise and the others to fall away. */
export const PICK_MS = 650;
export const LYRICS_MS = 2000;
export const CUT_RENDER_MS = 1500;
export const MERGE_MS = 1200;
export const PLATFORM_UPLOAD_MS: Record<Platform, number> = {
  tiktok: 1400,
  youtube: 2600,
  instagram: 2000
};

// Platforms finish in order of their mock upload time.
const UPLOAD_ORDER = [...PLATFORMS].sort(
  (a, b) => PLATFORM_UPLOAD_MS[a] - PLATFORM_UPLOAD_MS[b]
);

export function isFullyPublished(session: Session): boolean {
  return (
    session.phase === 'producing' &&
    session.production.stage === 'publishing' &&
    session.production.published.length === PLATFORMS.length
  );
}

function nextProduction(
  idea: Idea,
  production: Production
): { after: number; production: Production } | null {
  switch (production.stage) {
    case 'writing':
      return {
        after: LYRICS_MS,
        production: { stage: 'lyrics-ready', lyrics: createMockLyrics(idea) }
      };
    case 'lyrics-ready':
      // Waits for the user to confirm the lyrics.
      return null;
    case 'rendering': {
      const { lyrics, renderedCuts } = production;
      const isLastCut = renderedCuts + 1 >= lyrics.lines.length;
      return {
        after: CUT_RENDER_MS,
        production: isLastCut
          ? { stage: 'merging', lyrics }
          : { stage: 'rendering', lyrics, renderedCuts: renderedCuts + 1 }
      };
    }
    case 'merging':
      return {
        after: MERGE_MS,
        production: {
          stage: 'publishing',
          lyrics: production.lyrics,
          published: []
        }
      };
    case 'publishing': {
      const { lyrics, published } = production;
      const platform = UPLOAD_ORDER[published.length];
      if (!platform) return null;
      const previous = UPLOAD_ORDER[published.length - 1];
      return {
        after:
          PLATFORM_UPLOAD_MS[platform] -
          (previous ? PLATFORM_UPLOAD_MS[previous] : 0),
        production: {
          stage: 'publishing',
          lyrics,
          published: [...published, platform]
        }
      };
    }
  }
}

/** The mock pipeline's next automatic transition, or null when it must wait. */
export function getNextStep(
  session: Session
): { after: number; session: Session } | null {
  switch (session.phase) {
    case 'discovering':
      return {
        after: DISCOVERY_MS,
        session: {
          phase: 'choosing',
          prompt: session.prompt,
          ideas: createMockIdeas(session.prompt),
          picked: null
        }
      };
    case 'choosing':
      // Unpicked ideas are dropped here; only the chosen one reaches the board.
      return session.picked
        ? {
            after: PICK_MS,
            session: {
              phase: 'producing',
              prompt: session.prompt,
              idea: session.picked,
              production: { stage: 'writing' }
            }
          }
        : null;
    case 'producing': {
      const step = nextProduction(session.idea, session.production);
      return step
        ? {
            after: step.after,
            session: { ...session, production: step.production }
          }
        : null;
    }
  }
}
