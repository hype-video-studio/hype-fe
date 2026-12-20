import { inject, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useWorkspaceAccess } from '~/composables/useWorkspaceAccess';
import { connectionError } from '~/utils/localSession';

export function useStartFlow(source: 'composer' | 'example') {
  const router = useRouter();
  const { offline, entry, prepareSave } = useWorkspaceAccess();
  const result = inject<{ source: string; error: string }>('flow-form-result');
  const error = ref(result?.source === source ? result.error : '');
  const pending = ref(false);
  const needsEntry = ref(false);
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (pending.value) return;
    const form = event.currentTarget as HTMLFormElement;
    const prompt = new FormData(form, event.submitter).get(
      source === 'example' ? 'example' : 'prompt'
    );
    pending.value = true;
    error.value = '';
    needsEntry.value = false;
    try {
      const access = await prepareSave();
      if (access !== 'ready') {
        if (access === 'signed-out') needsEntry.value = true;
        else error.value = connectionError;
        return;
      }
      const result = await $fetch('/api/start', {
        method: 'POST',
        body: { prompt }
      });
      if ('sessionRequired' in result && result.sessionRequired && offline)
        needsEntry.value = true;
      else if ('error' in result) error.value = result.error ?? '';
      else {
        const failure = await router.push(
          '/flow/' + encodeURIComponent(result.id)
        );
        return !failure;
      }
    } catch {
      error.value = '주제를 저장하지 못했습니다. 다시 시도해 주세요.';
    } finally {
      pending.value = false;
    }
  }
  return { error, pending, submit, needsEntry, offline, entry };
}
