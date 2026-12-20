// Only the loopback launcher supplies this hint. Access always goes through the server.
export function useWorkspaceAccess() {
  const {
    public: { appUrl, apiBaseUrl }
  } = useRuntimeConfig();
  const offline =
    appUrl === apiBaseUrl &&
    new URL(appUrl).hostname === '127.0.0.1' &&
    useState(
      'offline-workspace',
      () => useRequestHeader('x-hype-offline') === '1'
    ).value;
  const hasScreening =
    offline &&
    useState(
      'local-screening',
      () => useRequestEvent()?.context.localScreening === true
    ).value;
  return {
    offline,
    screening: hasScreening
      ? {
          poster: '/screening/review/reel-03.jpg',
          reel: '/screening/index.html#reel',
          studio: '/screening/studio.html'
        }
      : undefined,
    entry:
      apiBaseUrl + (offline ? '/_local/start' : '/oauth2/authorization/google')
  };
}
