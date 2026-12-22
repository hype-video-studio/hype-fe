import type { PlanningThread } from '#shared/planningThread';
import { studioEditorHref, studioUrl, type StudioView } from '#shared/studio';
import {
  linkedVideo,
  versionSuffix,
  type EditorSnapshot
} from '#shared/editorSnapshot';
import type { Production } from '#shared/production';
import type { Idea } from '#shared/types/idea';
import { topicNotice } from '#shared/prompt';

export default defineEventHandler(async (event) => {
  const {
    public: { apiBaseUrl: apiUrl }
  } = useRuntimeConfig(event);
  const { id, editing, version, handoff } = getQuery(event);
  const cookie = sessionHeader(event);
  if (!cookie || typeof id !== 'string' || !id) return { redirect: '/' };
  const url = apiUrl + '/api/flows/' + encodeURIComponent(id);
  const studio = studioUrl(id, apiUrl);
  async function load<T>(url: string, signal = AbortSignal.timeout(5000)) {
    const response = await fetch(url, {
      headers: { cookie: cookie! },
      cache: 'no-store',
      signal,
      redirect: 'error'
    });
    if (!response.ok)
      throw createError({
        statusCode: response.status === 400 ? 404 : response.status
      });
    return response.json() as Promise<T>;
  }
  async function editorData(view: StudioView): Promise<EditorSnapshot> {
    const signal = AbortSignal.timeout(3000);
    async function optional<T>(path: string): Promise<T | null | undefined> {
      try {
        return await load<T>(studio + path, signal);
      } catch (error) {
        if ((error as { statusCode?: number }).statusCode === 404) return null;
        return undefined;
      }
    }
    const selected = linkedVideo(view, version) ?? view.renders?.published;
    const [audio, timeline, media] = await Promise.all([
      optional<NonNullable<EditorSnapshot['audio']>>('/audio-edit'),
      optional<NonNullable<EditorSnapshot['timeline']>>(
        '/timeline' + versionSuffix(selected)
      ),
      optional<EditorSnapshot['media']>('/timeline/media')
    ]);
    return {
      audio,
      timeline,
      media: media === null ? [] : media
    };
  }
  try {
    const editingProject = editing === 'true';
    const readConversation = () =>
      load<{
        ideas: Idea[] | null;
        thread?: PlanningThread;
        topicIssue?: { code: string; suggestion?: string };
      }>(url).then(
        (flow) => ({ flow }),
        (error: unknown) => ({ error })
      );
    const studioRead = load<StudioView>(studio);
    const saved = editingProject ? null : readConversation();
    const view = await studioRead;
    if (
      editingProject &&
      (!view.selection || (view.production && view.status !== 'COMPLETE'))
    )
      return { redirect: '/flow/' + encodeURIComponent(id) };
    if (!editingProject && view.selection && !view.production)
      return { redirect: studioEditorHref(id) };
    // The in-place transition already owns the conversation and production state.
    const directEditor = editingProject && handoff !== 'true';
    const editor =
      directEditor && view.status === 'COMPLETE' ? editorData(view) : undefined;
    // A resumed conversation needs the saved state, never the browser's CSRF token.
    const production =
      view.production && view.selection && (!editingProject || directEditor)
        ? load<{ state: Production | null }>(
            studio + '/production',
            AbortSignal.timeout(3000)
          )
            .then(({ state }) =>
              state && state.ideaId === view.selection?.ideaId
                ? state
                : undefined
            )
            .catch(() => undefined)
        : undefined;
    // Direct editor links and refreshes need the same history as an in-place handoff.
    // A failed history read must never start generation or prevent editing the finished media.
    const result = await (saved ??
      (directEditor && view.production ? readConversation() : null));
    if (!editingProject && result && 'error' in result) throw result.error;
    const flow = result && 'flow' in result ? result.flow : undefined;
    return {
      view,
      editor: await editor,
      production: await production,
      ideas: flow?.ideas ?? null,
      thread: flow?.thread ?? null,
      savedNotice: topicNotice(flow?.topicIssue)
    };
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'statusCode' in error &&
      error.statusCode === 401
    )
      return { redirect: '/' };
    throw error;
  }
});
