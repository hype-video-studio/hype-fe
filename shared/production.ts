import type { AudioMode } from './studio';

export type Production = {
  ideaId: string;
  revision: string;
  phase:
    | 'PLAN'
    | 'REFERENCES'
    | 'REVIEW'
    | 'VIDEO'
    | 'POLL_VIDEO'
    | 'DOWNLOAD'
    | 'SUGGEST'
    | 'MUSIC'
    | 'SCORE'
    | 'MIX'
    | 'COMPLETE';
  error: string | null;
  index: number;
  summary: string | null;
  cuts: {
    title: string;
    prompt: string;
    credit: string | null;
    sourceUrl: string | null;
    license: string | null;
    hash: string | null;
    missingReference: boolean;
    ready: boolean;
    stage?: Production['phase'] | null;
    stopped?: boolean;
  }[];
  instruction: string | null;
  history: { message: string; reply: string }[];
  music: { reason: string; instrumental: string; vocal: string } | null;
  mode: AudioMode | null;
  direction: string | null;
  scored: boolean;
};
