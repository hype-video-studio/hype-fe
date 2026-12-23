import { onMounted, shallowRef, watch } from 'vue';
import { editorRead } from '~/utils/editor/editorRead';

type ResourceHandlers<T> = {
  reset: () => void;
  receive: (data: T, url: string) => void;
  missing?: () => void;
  failed: () => void;
};

// Reads and subsequent writes share one signal for the active project or version.
export function useEditorResource<T>(
  endpoint: () => string | null,
  handlers: ResourceHandlers<T>,
  initial?: T | null
) {
  const loading = shallowRef(false);
  const reloadCount = shallowRef(0);
  let signal = AbortSignal.abort();

  const initialUrl = endpoint();
  if (initialUrl && initial !== undefined) {
    if (initial === null) handlers.missing?.();
    else handlers.receive(initial, initialUrl);
  }

  onMounted(() => {
    watch(
      [endpoint, reloadCount],
      async ([url], previous, onCleanup) => {
        const request = new AbortController();
        signal = request.signal;
        onCleanup(() => request.abort());
        // Even a hydrated resource needs a live signal for writes and unmount.
        if (!previous.length && initial !== undefined && initialUrl === url)
          return;
        loading.value = Boolean(url);
        if (url !== previous?.[0]) handlers.reset();
        if (!url) return;
        try {
          const response = await editorRead(url, request.signal);
          if (request.signal.aborted) return;
          if (response.status === 404 && handlers.missing) {
            handlers.missing();
            return;
          }
          if (!response.ok) throw Error();
          const data: T = await response.json();
          if (!request.signal.aborted) handlers.receive(data, url);
        } catch {
          if (!request.signal.aborted) handlers.failed();
        } finally {
          if (!request.signal.aborted) loading.value = false;
        }
      },
      { immediate: true }
    );
  });

  return {
    loading,
    get signal() {
      return signal;
    },
    reload: () => reloadCount.value++
  };
}
