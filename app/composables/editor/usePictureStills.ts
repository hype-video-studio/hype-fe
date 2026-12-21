import { onMounted, shallowRef, watch } from 'vue';
import type { PictureSourceCut } from '#shared/studio-timeline';

async function readStill(url: URL, signal: AbortSignal) {
  for (const delay of [0, 350, 750, 1400]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (signal.aborted) return null;
    try {
      const response = await fetch(url, { credentials: 'include', signal });
      if (response.ok) return await response.blob();
      if (response.status !== 429) return null;
    } catch {
      return null;
    }
  }
  return null;
}

export function usePictureStills(
  endpoint: () => string | null,
  sourceCuts: () => PictureSourceCut[] | undefined,
  includeStrip: () => boolean
) {
  const strip = shallowRef<string>();
  const stills = shallowRef<(string | undefined)[]>([]);
  onMounted(() => {
    watch(
      [endpoint, sourceCuts, includeStrip],
      async ([url, cuts, detailed], _, onCleanup) => {
        strip.value = undefined;
        stills.value = [];
        if (!url || !cuts?.length) return;
        const request = new AbortController();
        const created: string[] = [];
        onCleanup(() => {
          request.abort();
          for (const image of created) URL.revokeObjectURL(image);
        });
        const base = new URL(url, window.location.origin);
        // A single extraction slot is shared with the editor preview.
        async function load(path: string) {
          const next = new URL(base);
          next.pathname += path;
          const blob = await readStill(next, request.signal);
          if (!blob || request.signal.aborted) return;
          const image = URL.createObjectURL(blob);
          created.push(image);
          return image;
        }
        for (const [index, cut] of cuts.entries()) {
          const frame = Math.floor((cut.startFrame + cut.endFrame) / 2);
          const image = await load('/frames/' + frame);
          if (request.signal.aborted) return;
          if (image) {
            const current = [...stills.value];
            current[index] = image;
            stills.value = current;
          }
        }
        // The sheet uses the same server extraction slot. Prioritize the scene list.
        if (detailed) {
          const image = await load('/filmstrip');
          if (!request.signal.aborted) strip.value = image;
        }
      },
      { immediate: true }
    );
  });
  return { sourceStill: (index: number) => stills.value[index], strip };
}
