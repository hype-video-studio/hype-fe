// Let the same page render its form error if submission precedes hydration.
export default defineEventHandler(async (event) => {
  if (
    event.method !== 'POST' ||
    !/^\/(?:flow\/[^/?]+)?$/.test(getRequestURL(event).pathname)
  )
    return;
  if (
    getHeader(event, 'content-type')?.split(';')[0] !==
    'application/x-www-form-urlencoded'
  )
    return;
  const origin = getHeader(event, 'origin');
  if (
    !origin ||
    new URL(origin).host !== getRequestHost(event, { xForwardedHost: true })
  )
    throw createError({ statusCode: 403 });
  const data = await readBody(event);
  const result = await createFlow(event, data.example ?? data.prompt);
  if ('id' in result)
    return sendRedirect(event, '/flow/' + encodeURIComponent(result.id), 303);
  event.context.flowForm = {
    source: 'example' in data ? 'example' : 'composer',
    error: result.error,
    suggestion: 'suggestion' in result ? result.suggestion : undefined
  };
});
