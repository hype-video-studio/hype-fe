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
  sourceCuts: () => PictureSourceCut[] | undefined
) {
  const stills = shallowRef<(string | undefined)[]>([]);
  onMounted(() => {
    watch(
      [endpoint, sourceCuts],
      ([url, cuts], _, onCleanup) => {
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
        void (async () => {
          for (const [index, cut] of cuts.entries()) {
            if (request.signal.aborted) break;
            const frame = Math.floor((cut.startFrame + cut.endFrame) / 2);
            const still = new URL(base);
            still.pathname += '/frames/' + frame;
            const blob = await readStill(still, request.signal);
            if (!blob || request.signal.aborted) continue;
            const image = URL.createObjectURL(blob);
            created.push(image);
            const current = [...stills.value];
            current[index] = image;
            stills.value = current;
          }
        })();
      },
      { immediate: true }
    );
  });
  return (index: number) => stills.value[index];
}

export function useFilmstrip(endpoint: () => string | null) {
  const strip = shallowRef<string>();
  onMounted(() => {
    watch(
      endpoint,
      async (url, _, onCleanup) => {
        strip.value = undefined;
        if (!url) return;
        const request = new AbortController();
        const path = new URL(url, window.location.origin);
        path.pathname += '/filmstrip';
        onCleanup(() => {
          request.abort();
          if (strip.value) URL.revokeObjectURL(strip.value);
        });
        const blob = await readStill(path, request.signal);
        if (!blob || request.signal.aborted) return;
        strip.value = URL.createObjectURL(blob);
      },
      { immediate: true }
    );
  });
  return strip;
}
