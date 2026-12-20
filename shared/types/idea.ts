export const MAX_IDEAS = 8;
export const IDEA_KINDS = ['kind1', 'kind2', 'kind3'] as const;

export type IdeaKind = (typeof IDEA_KINDS)[number];

export type Idea = {
  kind: IdeaKind;
  topic?: string | null; // Older saved cards only have a title.
  title: string;
  hook: string;
  itinerary?: string[];
  treatment?: Treatment | null;
  lyrics?: Lyrics | null; // Older saved cards predate generated lyrics.
};

/** One lyric line per cut, so the 30-second video maps to three lines. */
export type Lyrics = {
  title: string;
  genre: string;
  lines: [string, string, string];
};

export type Treatment = {
  style: string;
  transition: string;
  reason: string;
  choices: string[];
  photos: Record<string, number>;
  placeholders: boolean;
  sequence?: { scene: string; motion: string }[];
};
