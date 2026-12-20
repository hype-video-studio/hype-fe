import { shallowRef, watch } from 'vue';

// Presentation only. Do not start a second poll or repeat the generation call.
// Measuring time from a fixed origin also handles background tab throttling.
export function useGenerationTimer(active: () => boolean) {
  const elapsed = shallowRef<number>();
  // A page opened during an existing job does not know when the job began.
  watch(
    active,
    (running, _, cleanup) => {
      elapsed.value = running ? 0 : undefined;
      if (!running || !import.meta.client) return;
      const start = performance.now();
      const handle = window.setInterval(() => {
        elapsed.value = Math.floor((performance.now() - start) / 1000);
      }, 1000);
      cleanup(() => window.clearInterval(handle));
    },
    { flush: 'sync' }
  );
  return elapsed;
}
