import type { EditAction, FrameRange } from '#shared/edit-assistant';
import type { AdvancedEdit } from './advanced';
import type { MediaEdit } from './media';
import type { TimingEdit } from './timing';

// Only EditAction may cross the optional assistant boundary.
export type Operation =
  | (EditAction & { voiceOnly?: boolean })
  | AdvancedEdit
  | MediaEdit
  | TimingEdit
  | (FrameRange & { kind: 'SWAP'; first: number; last: number });
