import { defineStore } from 'pinia';

export const useAccountStore = defineStore('account', () => {
  const email = ref<string | null>(null);
  const loggedIn = computed(() => Boolean(email.value));
  const request = useRequestFetch();

  async function load() {
    email.value = await request('/api/account', { retry: 0 }).catch(() => null);
  }

  return { email, loggedIn, load };
});
