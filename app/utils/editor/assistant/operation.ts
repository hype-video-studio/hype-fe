import type { EditAction } from '#shared/edit-assistant';
import type { MediaEdit } from './media';
import type { TimingEdit } from './timing';

// Only EditAction may cross the optional assistant boundary.
export type Operation = EditAction | MediaEdit | TimingEdit;
