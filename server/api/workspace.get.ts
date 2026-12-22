import type { PlanningThread } from '#shared/planningThread';
import type { StudioView } from '#shared/studio';
import type { Idea } from '#shared/types/idea';
import { topicNotice } from '#shared/prompt';

export default defineEventHandler(async (event) => {
  const {
    public: { apiBaseUrl: apiUrl }
  } = useRuntimeConfig(event);
  const { id, editing } = getQuery(event);
  const cookie = sessionHeader(event);
  if (!cookie || typeof id !== 'string' || !id) return { redirect: '/' };
  const url = apiUrl + '/api/flows/' + encodeURIComponent(id);
  async function load<T>(url: string) {
    const response = await fetch(url, {
      headers: { cookie: cookie! },
      cache: 'no-store'
    });
    if (!response.ok)
      throw createError({
        statusCode: response.status === 400 ? 404 : response.status
      });
    return response.json() as Promise<T>;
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
    const studio = load<StudioView>(url + '/studio');
    const saved = editingProject ? null : readConversation();
    const view = await studio;
    if (
      editingProject &&
      (!view.selection || (view.production && view.status !== 'COMPLETE'))
    )
      return { redirect: '/flow/' + encodeURIComponent(id) };
    if (!editingProject && view.selection && !view.production)
      return { redirect: '/edit?flow=' + encodeURIComponent(id) };
    // Direct editor links and refreshes need the same history as an in-place handoff.
    // A failed history read must never start generation or prevent editing the finished media.
    const result = await (saved ??
      (view.production ? readConversation() : null));
    if (!editingProject && result && 'error' in result) throw result.error;
    const flow = result && 'flow' in result ? result.flow : undefined;
    return {
      view,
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
