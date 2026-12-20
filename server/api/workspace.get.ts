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
    const view = await load<StudioView>(url + '/studio');
    if (editing === 'true' && !view.selection)
      return { redirect: '/flow/' + encodeURIComponent(id) };
    if (editing !== 'true' && view.selection)
      return { redirect: '/edit?flow=' + encodeURIComponent(id) };
    const flow =
      editing === 'true'
        ? null
        : await load<{
            ideas: Idea[] | null;
            topicIssue?: { code: string; suggestion?: string };
          }>(url);
    return {
      view,
      ideas: flow?.ideas ?? null,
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
