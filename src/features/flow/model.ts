export const IDEA_KINDS = ['story', 'education', 'trend'] as const;

export type IdeaKind = (typeof IDEA_KINDS)[number];

export type Idea = {
  kind: IdeaKind;
  title: string;
  hook: string;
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
