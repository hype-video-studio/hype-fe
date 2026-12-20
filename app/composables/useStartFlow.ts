import { inject, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useWorkspaceAccess } from '~/composables/useWorkspaceAccess';
import { connectionError } from '~/utils/localSession';

export function useStartFlow(source: 'composer' | 'example') {
  const router = useRouter();
  const { offline, entry, prepareSave } = useWorkspaceAccess();
  const result = inject<{ source: string; error: string; suggestion?: string }>(
    'flow-form-result'
  );
  const error = ref(result?.source === source ? result.error : '');
  const suggestion = ref(
    result?.source === source ? result.suggestion : undefined
  );
  const pending = ref(false);
  const needsEntry = ref(false);
  const savedHref = ref('');
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (pending.value) return;
    const form = event.currentTarget as HTMLFormElement;
    const prompt = new FormData(form, event.submitter).get(
      source === 'example' ? 'example' : 'prompt'
    );
    pending.value = true;
    error.value = '';
    suggestion.value = undefined;
    needsEntry.value = false;
    savedHref.value = '';
    let href: string;
    try {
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
        if ('error' in result) {
          if ('sessionRequired' in result && result.sessionRequired && offline)
            needsEntry.value = true;
          else {
            error.value = result.error ?? '';
            if ('suggestion' in result) suggestion.value = result.suggestion;
          }
          return;
        }
        if (typeof result.id !== 'string' || !result.id.trim())
          throw new Error();
        href = '/flow/' + encodeURIComponent(result.id);
      } catch {
        error.value = '주제를 저장하지 못했습니다. 다시 시도해 주세요.';
        return;
      }
      // A stale route bundle can reject while Nuxt reloads the saved URL.
      // A failed navigation must never trigger another create request.
      try {
        if (await router.push(href)) savedHref.value = href;
      } catch {
        savedHref.value = href;
      }
      return true;
    } finally {
      pending.value = false;
    }
  }
  return {
    error,
    suggestion,
    pending,
    submit,
    needsEntry,
    offline,
    entry,
    savedHref
  };
}
