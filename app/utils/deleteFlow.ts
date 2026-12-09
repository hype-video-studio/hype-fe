import { refreshNuxtData } from '#app';
export async function deleteFlow(id: string) {
  const error = await $fetch('/api/delete', { method: 'POST', body: { id } });
  if (!error) await refreshNuxtData();
  return error;
}
