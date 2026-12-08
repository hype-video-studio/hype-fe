export const IDEA_KINDS = ['story', 'education', 'trend'] as const;

export type IdeaKind = (typeof IDEA_KINDS)[number];

export type Idea = {
  kind: IdeaKind;
  title: string;
  hook: string;
};
