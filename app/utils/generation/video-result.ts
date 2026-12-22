import { studioEditorHref } from '#shared/studio';

export type VideoResult = { id: string; projectId?: string | null };

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function videoResultLinks(endpoint: string, result: VideoResult) {
  const { id, projectId } = result;
  if (typeof id !== 'string' || !uuid.test(id)) return null;
  if (projectId == null)
    return {
      video: '/api/flows/' + id + '/studio/video',
      editor: studioEditorHref(id),
      version: false
    };
  const currentProject = endpoint.match(/\/api\/flows\/([^/]+)\/studio$/)?.[1];
  if (
    typeof projectId !== 'string' ||
    !uuid.test(projectId) ||
    projectId.toLowerCase() !== currentProject?.toLowerCase()
  )
    return null;
  return {
    video: '/api/flows/' + projectId + '/studio/video?version=' + id,
    editor: studioEditorHref(projectId) + '&version=' + id,
    version: true
  };
}
