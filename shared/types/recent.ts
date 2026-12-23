import type { StudioView } from '../studio';
export type RecentFlow = {
  id: string;
  title: string;
  status: StudioView['status'];
  modifiedAt?: string | null;
  coverCutIndex: number | null;
};

export type RecentResult =
  | { kind: 'login' | 'error' }
  | {
      kind: 'ready';
      items: RecentFlow[];
      hasMore: boolean;
      hasPendingVideo?: boolean;
    };
