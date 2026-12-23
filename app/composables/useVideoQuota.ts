import { computed, shallowRef } from 'vue';
import { useVisiblePolling } from '~/composables/useVisiblePolling';

type Status = { used: boolean; pending: string | null };

export function useVideoQuota(enabled: () => boolean, continuing?: string) {
  const endpoint =
    useRuntimeConfig().public.apiBaseUrl + '/api/flows/video-quota';
  const state = shallowRef<Status>();
  const message = computed(() => {
    if (!enabled()) return '';
    if (state.value?.used)
      return '오늘은 영상을 이미 만들었어요. 하루 1회 생성할 수 있으며 한국 시간 자정부터 다시 만들 수 있어요.';
    if (state.value?.pending && state.value.pending !== continuing)
      return '다른 영상 제작이 진행 중이에요. 진행 중인 작업을 먼저 마쳐 주세요.';
    return '';
  });
  let sequence = 0;
  async function refresh(signal?: AbortSignal) {
    const current = ++sequence;
    const next = await $fetch<Status>(endpoint, {
      credentials: 'include',
      retry: 0,
      cache: 'no-store',
      signal
    });
    if (!signal?.aborted && sequence === current) state.value = next;
  }
  useVisiblePolling(() => (enabled() ? endpoint : null), {
    initialDelay: 0,
    interval: 15000,
    async poll(_, signal) {
      await refresh(signal);
      return true;
    }
  });
  return { message, refresh, used: computed(() => !!state.value?.used) };
}
