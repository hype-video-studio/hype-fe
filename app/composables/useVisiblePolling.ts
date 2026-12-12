import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';

type Options<K> = {
  initialDelay: number;
  interval: number;
  poll: (key: K, signal: AbortSignal) => Promise<boolean>;
  onError?: () => void;
};

// For status reads only. Never replay a submission when the tab reconnects.
export function useVisiblePolling<K extends string | number>(
  source: () => K | null,
  options: Options<K>
) {
  const active = shallowRef(false);
  function update() {
    active.value = !document.hidden && navigator.onLine;
  }

  onMounted(() => {
    update();
    document.addEventListener('visibilitychange', update);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    watch(
      [source, active],
      ([key, isActive], previous, cleanup) => {
        if (key === null || !isActive) return;
        const controller = new AbortController();
        let failures = 0;
        let timer: number;
        const refresh = async () => {
          const signal = AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000)
          ]);
          try {
            if (!(await options.poll(key, signal))) return;
            failures = 0;
          } catch {
            if (controller.signal.aborted) return;
            options.onError?.();
            failures = Math.min(3, failures + 1);
          }
          if (!controller.signal.aborted)
            timer = window.setTimeout(
              refresh,
              Math.min(15000, options.interval * 2 ** failures)
            );
        };
        timer = window.setTimeout(
          refresh,
          previous?.[1] === false ? 0 : options.initialDelay
        );
        cleanup(() => {
          controller.abort();
          window.clearTimeout(timer);
        });
      },
      { immediate: true }
    );
  });
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', update);
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  });
}
