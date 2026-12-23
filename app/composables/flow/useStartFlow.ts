import { inject, ref } from 'vue';
import { useRouter } from 'vue-router';

export function useStartFlow() {
  const router = useRouter();
  const result = inject<{ error: string; suggestion?: string }>(
    'flow-form-result'
  );
  const error = ref(result?.error ?? '');
  const suggestion = ref(result?.suggestion);
  const pending = ref(false);
  const savedHref = ref('');
  let attempt: { prompt: string; requestId: string } | undefined;
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (pending.value) return;
    const form = event.currentTarget as HTMLFormElement;
    const value = new FormData(form).get('prompt');
    const prompt = typeof value === 'string' ? value.trim() : '';
    pending.value = true;
    error.value = '';
    suggestion.value = undefined;
    savedHref.value = '';
    let href: string;
    try {
      try {
        if (attempt?.prompt !== prompt)
          attempt = { prompt, requestId: crypto.randomUUID() };
        const result = await $fetch('/api/start', {
          method: 'POST',
          body: attempt
        });
        if ('error' in result) {
          error.value = result.error ?? '';
          if ('suggestion' in result) suggestion.value = result.suggestion;
          return;
        }
        if (typeof result.id !== 'string' || !result.id.trim())
          throw new Error();
        href = '/flow/' + encodeURIComponent(result.id);
        attempt = undefined;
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
    savedHref
  };
}
