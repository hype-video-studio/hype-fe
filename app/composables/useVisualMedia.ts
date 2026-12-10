import { onMounted, proxyRefs, shallowRef, watch } from 'vue';
import type { VisualAsset } from '#shared/studio-visual';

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
        void fetch(url, { credentials: 'include', signal })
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

  async function upload(file: File) {
    const url = endpoint();
    if (!url || !signal || uploading.value || loading.value) return;
    const movie = /\.mp4$/i.test(file.name);
    if (
      (!movie && !/\.(jpe?g|png)$/i.test(file.name)) ||
      !file.size ||
      file.size > (movie ? 60_000_000 : 12_000_000)
    ) {
      error.value = '12MB 이하 JPG·PNG 또는 60MB 이하 MP4를 선택해 주세요.';
      return;
    }
    const request = signal;
    uploading.value = true;
    error.value = '';
    try {
      const response = await fetch(
        url + '?name=' + encodeURIComponent(file.name),
        {
          method: 'POST',
          credentials: 'include',
          signal: request,
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file
        }
      );
      if (!response.ok) {
        throw Error(
          response.status === 409
            ? '이 작업에 사진과 영상을 12개까지 올릴 수 있어요.'
            : response.status === 429
              ? '다른 영상 처리 중이에요. 잠시 후 다시 올려 주세요.'
              : '사진이나 영상을 읽을 수 없어요. 파일을 확인해 주세요.'
        );
      }
      const asset: VisualAsset = await response.json();
      if (!request.aborted) assets.value = [...assets.value, asset];
    } catch (cause) {
      if (!request.aborted) error.value = (cause as Error).message;
    } finally {
      if (!request.aborted) uploading.value = false;
    }
  }

  return proxyRefs({ assets, loading, uploading, error, upload });
}
