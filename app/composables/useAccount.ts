export function useAccount() {
  // Keep anonymous responses in the Nuxt payload as well.
  return useFetch('/api/account', {
    transform: (email) => ({ email: email ?? null }),
    retry: 0
  });
}
