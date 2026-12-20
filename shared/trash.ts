import type { RecentFlow } from './types/recent';

export type TrashEntry = Pick<RecentFlow, 'id' | 'title'> & {
  deletedAt: string;
  busy: boolean;
};

type Preview = { items: TrashEntry[]; revision: string };

// Never offer approval if any entry in the snapshot cannot be displayed.
export function isTrashPreview(value: unknown): value is Preview {
  if (!value || typeof value !== 'object') return false;
  const { items, revision } = value as Partial<Preview>;
  if (
    !Array.isArray(items) ||
    typeof revision !== 'string' ||
    !/^[a-f0-9]{64}$/.test(revision)
  )
    return false;
  const ids = new Set<string>();
  for (const entry of items) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(entry.id) ||
      ids.has(entry.id) ||
      typeof entry.title !== 'string' ||
      typeof entry.busy !== 'boolean' ||
      typeof entry.deletedAt !== 'string' ||
      !Number.isFinite(Date.parse(entry.deletedAt))
    )
      return false;
    ids.add(entry.id);
  }
  return true;
}
