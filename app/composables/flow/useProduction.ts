import { useVideoQuota } from '~/composables/useVideoQuota';
import { computed, onMounted, ref, shallowRef } from 'vue';
import { studioUrl } from '#shared/studio';
import type { Production } from '#shared/production';
import { useVisiblePolling } from '~/composables/useVisiblePolling';

export function useProduction(
  id: string,
  ideaId: string,
  resume: boolean,
  initial?: Production
) {
  const url =
    studioUrl(id, useRuntimeConfig().public.apiBaseUrl) + '/production';
  const state = shallowRef<Production>();
  const { message: quotaMessage, refresh } = useVideoQuota(() => {
    const p = state.value;
    if (!p || ['PLAN', 'REFERENCES', 'COMPLETE'].includes(p.phase))
      return false;
    return !!p.error || p.phase === 'REVIEW' || p.phase === 'MUSIC';
  }, id);
  const prompts = ref<string[]>([]);
  const notice = ref('');
  const saving = ref(false);
  const running = computed(
    () =>
      !!state.value &&
      !state.value.error &&
      !['REVIEW', 'MUSIC', 'COMPLETE'].includes(state.value.phase)
  );
  const watching = computed(
    () =>
      running.value ||
      state.value?.cuts.some((cut) => cut.stage && !cut.ready && !cut.stopped)
  );
  let generation = 0;
  let csrf = '';
  function update(next: Production) {
    if (next.ideaId !== ideaId) {
      notice.value =
        '다른 창에서 기획안을 선택했어요. 새로고침해서 이어가세요.';
      return;
    }
    if (next.revision !== state.value?.revision) {
      if (
        !state.value ||
        state.value.cuts.some(
          (cut, i) => cut.prompt !== next.cuts[i]?.prompt
        ) ||
        state.value.cuts.length !== next.cuts.length
      )
        prompts.value = next.cuts.map((c) => c.prompt);
    }
    state.value = next;
  }
  async function read(signal?: AbortSignal) {
    const started = generation;
    const result = await $fetch<{ csrf: string; state: Production | null }>(
      url,
      {
        credentials: 'include',
        cache: 'no-store',
        retry: 0,
        signal
      }
    );
    if (signal?.aborted || started !== generation) return false;
    csrf = result.state && result.state.ideaId !== ideaId ? '' : result.csrf;
    notice.value = '';
    if (result.state) update(result.state);
    return result.state?.ideaId === ideaId;
  }
  async function send(
    action: 'start' | 'approve' | 'save' | 'revise' | 'finish' | 'retry',
    extra: object = {}
  ) {
    if (saving.value) return false;
    generation++;
    saving.value = true;
    notice.value = '';
    try {
      // Refresh credentials only on the first action after SSR. Do not apply
      // a stale approval if another tab has advanced the production.
      const revision = state.value?.revision;
      if (!csrf && state.value) {
        if (!(await read()) || revision !== state.value?.revision || !csrf) {
          notice.value ||= '제작 상태가 변경됐어요. 내용을 다시 확인해 주세요.';
          return false;
        }
      }
      const next = await $fetch<Production>(url, {
        method: 'POST',
        credentials: 'include',
        retry: 0,
        headers: { 'X-CSRF-TOKEN': csrf },
        body: { action, ideaId, revision, ...extra }
      });
      update(next);
      if (action === 'save') notice.value = '프롬프트를 저장했어요.';
      return true;
    } catch (error) {
      const code = (error as { statusCode?: number }).statusCode;
      await read().catch(() => false);
      if (code === 429) {
        await refresh().catch(() => {});
        if (!quotaMessage.value)
          notice.value = '영상 생성 가능 여부를 다시 확인해 주세요.';
        return false;
      }
      notice.value =
        code === 400
          ? '서버가 요청 내용을 읽지 못했어요. 입력 내용을 확인해 주세요.'
          : code === 409
            ? '다른 창에서 작업이 변경됐어요. 최신 내용을 확인해 주세요.'
            : '요청 결과를 확인하지 못했어요. 작업 상태를 확인해 주세요.';
      return false;
    } finally {
      saving.value = false;
    }
  }
  async function load() {
    try {
      if (!(await read())) {
        if (notice.value) return;
        if (!resume) await send('start');
        else notice.value = '저장된 작업을 찾을 수 없어요.';
      }
    } catch {
      notice.value = '제작 상태를 불러오지 못했어요.';
    }
  }
  if (initial?.ideaId === ideaId) update(initial);
  else onMounted(load);
  useVisiblePolling(() => (watching.value && !saving.value ? url : null), {
    eventsUrl: url + '/events',
    initialDelay: 600,
    interval: 1800,
    poll: (_, signal) => read(signal),
    onError: () => {
      notice.value = '작업 상태에 다시 연결하고 있어요.';
    }
  });
  return {
    url,
    state,
    quotaMessage,
    prompts,
    saving,
    notice,
    running,
    send,
    load
  };
}
