export default defineEventHandler(async (event) => {
  const user = await sessionProfile(event);
  if (!user) return null;
  return typeof user.email === 'string'
    ? user.email
    : user.email === null && typeof user.id === 'number'
      ? '게스트'
      : null;
});
