export const IDEA_KINDS = ['kind1', 'kind2', 'kind3'] as const;

export type IdeaKind = (typeof IDEA_KINDS)[number];

export type Idea = {
  kind: IdeaKind;
  topic?: string | null; // Older saved cards only have a title.
  title: string;
  hook: string;
  lyrics?: Lyrics | null; // Older saved cards predate generated lyrics.
};

export const CUT_SECONDS = 10;

export const PLATFORMS = ['tiktok', 'youtube', 'instagram'] as const;

export type Platform = (typeof PLATFORMS)[number];

/** One lyric line per cut, so the 30-second video maps to three lines. */
export type Lyrics = {
  title: string;
  genre: string;
  lines: [string, string, string];
};

export type Cut = {
  index: number;
  startSecond: number;
  endSecond: number;
  scene: string;
  lyric: string;
};
