export default defineEventHandler(async (event) => {
  if (getHeader(event, 'content-type')?.split(';')[0] !== 'application/json')
    throw createError({ statusCode: 415 });
  const { prompt, requestId } = await readBody(event);
  return createFlow(event, prompt, requestId);
});
