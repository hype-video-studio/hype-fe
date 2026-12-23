import type { Idea } from './types/idea';

export type PlanningStep = {
  kind: 'delta' | 'place' | 'db' | 'web' | 'status' | 'message' | 'summary';
  label: string;
  details: string[];
  sources: string[];
};
export type PlanningTurn = {
  message: string;
  answer?: string;
  steps: PlanningStep[];
  ideas: Idea[];
  elapsedMs: number;
};
export type PlanningThread = {
  topic?: string;
  general?: boolean;
  pending?: {
    brief: string;
    general: boolean;
    research?: boolean | null;
  } | null;
  turns: PlanningTurn[];
};
