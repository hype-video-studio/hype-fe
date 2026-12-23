import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';

type Options<K> = {
  initialDelay: number;
  interval: number;
  eventsUrl?: string;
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
        let reading = false;
        let pending = false;
        let connected = false;
        function schedule(delay: number) {
          if (controller.signal.aborted) return;
          window.clearTimeout(timer);
          timer = window.setTimeout(refresh, delay);
        }
        const refresh = async () => {
          if (reading) {
            pending = true;
            return;
          }
          reading = true;
          pending = false;
          const signal = AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000)
          ]);
          try {
            if (!(await options.poll(key, signal))) {
              events?.close();
              controller.abort();
              return;
            }
            failures = 0;
          } catch {
            if (controller.signal.aborted) return;
            options.onError?.();
            failures = Math.min(3, failures + 1);
          } finally {
            reading = false;
          }
          // Reconcile occasionally in case a different server handled a task.
          schedule(
            pending
              ? 0
              : connected && !failures
                ? 10000
                : Math.min(15000, options.interval * 2 ** failures)
          );
        };
        schedule(previous?.[1] === false ? 0 : options.initialDelay);
        const events =
          options.eventsUrl && typeof EventSource !== 'undefined'
            ? new EventSource(options.eventsUrl, { withCredentials: true })
            : null;
        if (events) {
          events.onmessage = () => {
            connected = true;
            schedule(60);
          };
          events.onerror = () => {
            connected = false;
            events.close();
            schedule(options.initialDelay);
          };
        }
        cleanup(() => {
          events?.close();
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
