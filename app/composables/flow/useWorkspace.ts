import type { InjectionKey, ShallowRef } from 'vue';
import type { StudioView } from '#shared/studio';

export function useWorkspace(id: string, editing: boolean, version: unknown) {
  return useFetch('/api/workspace', {
    retry: 0,
    query: {
      id,
      editing,
      version: editing && typeof version === 'string' ? version : undefined
    }
  });
}

export const initialWorkspace: InjectionKey<{
  id: string;
  result: Awaited<ReturnType<typeof useWorkspace>>;
}> = Symbol('initialWorkspace');

export const editorTitle: InjectionKey<ShallowRef<string>> =
  Symbol('editorTitle');

export function workspaceTitle(view: StudioView) {
  return view.production && view.status === 'COMPLETE'
    ? view.script?.title || view.selection?.title || ''
    : '';
}
