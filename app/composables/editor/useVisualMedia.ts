import { proxyRefs, shallowRef } from 'vue';
import type { VisualAsset } from '#shared/studio-visual';
import { uploadFiles } from '~/utils/editor/mediaUpload';
import { useEditorResource } from './useEditorResource';

export function useVisualMedia(
  endpoint: () => string | null,
  initial?: VisualAsset[]
) {
  const assets = shallowRef<VisualAsset[]>([]);
  const uploading = shallowRef(false);
  const error = shallowRef('');
  const resource = useEditorResource<VisualAsset[]>(
    endpoint,
    {
      reset() {
        assets.value = [];
        error.value = '';
        uploading.value = false;
      },
      receive(list) {
        assets.value = list;
      },
      failed() {
        error.value = '내 미디어를 불러오지 못했어요.';
      }
    },
    initial
  );
  const { loading } = resource;

  async function upload(files: File[]) {
    const url = endpoint();
    const request = resource.signal;
    if (!url || request.aborted || uploading.value || loading.value) return;
    let added: VisualAsset | undefined;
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
          added = asset;
          assets.value = [...assets.value, asset];
        }
      );
      if (!request.aborted) {
        error.value = failure;
        return added;
      }
    } finally {
      if (!request.aborted) uploading.value = false;
    }
  }

  return proxyRefs({ assets, loading, uploading, error, upload });
}
