import { checkLocalSession } from '~/utils/localSession';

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
  const gallery =
    offline &&
    useState('local-screening', () => {
      const local = useRequestEvent()?.context.localScreening;
      return local ? { fullWidth: local.fullWidth === true } : null;
    }).value;
  return {
    offline,
    async prepareSave() {
      if (!offline) return 'ready' as const;
      return window.location.origin === new URL(appUrl).origin
        ? checkLocalSession()
        : ('unavailable' as const);
    },
    screening: gallery
      ? {
          poster: '/screening/review/reel-03.jpg',
          reel: '/screening/index.html#reel',
          studio: '/screening/studio.html',
          fullWidth: gallery.fullWidth
        }
      : undefined,
    entry:
      apiBaseUrl + (offline ? '/_local/start' : '/oauth2/authorization/google')
  };
}
