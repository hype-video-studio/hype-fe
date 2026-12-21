import { onMounted, proxyRefs, shallowRef, watch } from 'vue';
import type { VisualAsset } from '#shared/studio-visual';
import { uploadFiles } from '~/utils/mediaUpload';
import { editorRead } from '~/utils/editorRead';

export function useVisualMedia(endpoint: () => string | null) {
  const assets = shallowRef<VisualAsset[]>([]);
  const loading = shallowRef(false);
  const uploading = shallowRef(false);
  const error = shallowRef('');
  let signal: AbortSignal;

  onMounted(() => {
    watch(
      endpoint,
      (url, _, onCleanup) => {
        const request = new AbortController();
        signal = request.signal;
        onCleanup(() => request.abort());
        assets.value = [];
        error.value = '';
        loading.value = Boolean(url);
        uploading.value = false;
        if (!url) return;
        void editorRead(url, signal)
          .then(async (response) => {
            if (!response.ok) throw Error();
            const list: VisualAsset[] = await response.json();
            if (!request.signal.aborted) assets.value = list;
          })
          .catch(() => {
            if (!request.signal.aborted)
              error.value = '내 미디어를 불러오지 못했어요.';
          })
          .finally(() => {
            if (!request.signal.aborted) loading.value = false;
          });
      },
      { immediate: true }
    );
  });

  async function upload(files: File[]) {
    const url = endpoint();
    if (!url || !signal || signal.aborted || uploading.value || loading.value)
      return;
    const request = signal;
    uploading.value = true;
    error.value = '';
    try {
      const failure = await uploadFiles(
        'visual',
        url,
        files,
        assets.value.length,
        request,
        (asset) => {
          assets.value = [...assets.value, asset];
        }
      );
      if (!request.aborted) error.value = failure;
    } finally {
      if (!request.aborted) uploading.value = false;
    }
  }

  return proxyRefs({ assets, loading, uploading, error, upload });
}
