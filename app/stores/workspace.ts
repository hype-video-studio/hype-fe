import { shallowRef, ref } from 'vue';
import { defineStore } from 'pinia';
import type { StudioView } from '#shared/studio';

export const useWorkspaceStore = defineStore('workspace', () => {
  const title = ref('');
  async function load(id: string, editing: boolean, version: unknown) {
    return useRequestFetch()('/api/workspace', {
      retry: 0,
      query: {
        id,
        editing,
        version: editing && typeof version === 'string' ? version : undefined
      }
    }).catch((error) => {
      throw createError({
        statusCode: error.statusCode ?? 500,
        message: '저장된 주제를 불러오지 못했습니다.'
      });
    });
  }
  const snapshot = shallowRef<Awaited<ReturnType<typeof load>>>();
  function setTitle(view: StudioView) {
    title.value =
      view.production && view.status === 'COMPLETE'
        ? view.script?.title || view.selection?.title || ''
        : '';
  }

  function open(id: string, editing: boolean, version: unknown) {
    // The header and page share the same editor request during SSR and hydration.
    return callOnce(
      `workspace:${id}:${editing ? (version ?? 'edit') : 'flow'}`,
      async () => {
        const result = await load(id, editing, version);
        snapshot.value = result;
        if (editing && 'view' in result) setTitle(result.view);
      },
      { mode: 'navigation' }
    );
  }

  return { snapshot, title, open, setTitle };
});
