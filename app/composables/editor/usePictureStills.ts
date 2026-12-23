import {
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
  shallowRef,
  watch,
  type InjectionKey
} from 'vue';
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

const preparedStrip: InjectionKey<
  (url: string) => Promise<Blob | null> | undefined
> = Symbol('productionStrip');

// Start the single sheet as soon as the final film appears, while the user watches it.
// Share the in-flight read within this project only, including a quick back/forward.
export function useProductionStrip() {
  let current:
    | { url: string; result: Promise<Blob | null>; request: AbortController }
    | undefined;
  provide(preparedStrip, (url) =>
    current?.url === url ? current.result : undefined
  );
  onBeforeUnmount(() => current?.request.abort());
  return (url: string) => {
    if (
      current?.url === url ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    current?.request.abort();
    const request = new AbortController();
    const next = new URL(url, window.location.origin);
    next.pathname += '/filmstrip';
    current = { url, request, result: readStill(next, request.signal) };
  };
}

export function usePictureStills(
  endpoint: () => string | null,
  sourceCuts: () => PictureSourceCut[] | undefined,
  includeStrip: () => boolean
) {
  const strip = shallowRef<string>();
  const prepared = inject(preparedStrip, undefined);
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
        function localImage(blob: Blob | null) {
          if (!blob || request.signal.aborted) return;
          const image = URL.createObjectURL(blob);
          created.push(image);
          return image;
        }
        async function load(path: string) {
          const next = new URL(base);
          next.pathname += path;
          return localImage(await readStill(next, request.signal));
        }
        const warm = detailed && prepared?.(url);
        if (warm)
          void warm.then((blob) => {
            if (!request.signal.aborted && blob) strip.value = localImage(blob);
          });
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
        if (detailed && !(warm && (await warm))) {
          const image = await load('/filmstrip');
          if (!request.signal.aborted) strip.value = image;
        }
      },
      { immediate: true }
    );
  });
  return { sourceStill: (index: number) => stills.value[index], strip };
}
