import type { StudioView } from '../studio';
type RecentFlow = {
  id: string;
  title: string;
  status: StudioView['status'];
  coverCutIndex: number | null;
};

export type RecentResult =
  | { kind: 'login' | 'error' }
  | { kind: 'ready'; items: RecentFlow[]; hasMore: boolean };
