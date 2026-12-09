import { MapPin, type LucideIcon } from '@lucide/vue';
import type { IdeaKind } from '#shared/types/idea';

type IdeaKindMeta = {
  Icon: LucideIcon;
  stroke: string;
  chipClass: string;
  selectedClass: string;
  /** Gradient used for the mock video thumbnails produced from this idea. */
  thumbnailClass: string;
};

// Class names stay as complete literals so Tailwind can detect them.
export const IDEA_KIND_META: Record<IdeaKind, IdeaKindMeta> = {
  kind1: {
    Icon: MapPin,
    stroke: '#a78bfa',
    chipClass: 'bg-violet-400/10 text-violet-300',
    selectedClass: 'ring-violet-400/70',
    thumbnailClass: 'from-violet-500/70 via-fuchsia-500/30 to-[#1c1c1e]'
  },
  kind2: {
    Icon: MapPin,
    stroke: '#38bdf8',
    chipClass: 'bg-sky-400/10 text-sky-300',
    selectedClass: 'ring-sky-400/70',
    thumbnailClass: 'from-sky-500/70 via-cyan-400/30 to-[#1c1c1e]'
  },
  kind3: {
    Icon: MapPin,
    stroke: '#fb7185',
    chipClass: 'bg-rose-400/10 text-rose-300',
    selectedClass: 'ring-rose-400/70',
    thumbnailClass: 'from-rose-500/70 via-orange-400/30 to-[#1c1c1e]'
  }
};
