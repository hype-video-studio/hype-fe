import { inject, ref } from 'vue';
import { useRouter } from 'vue-router';

export function useStartFlow(source: 'composer' | 'example') {
  const router = useRouter();
  const result = inject<{ source: string; error: string }>('flow-form-result');
  const error = ref(result?.source === source ? result.error : '');
  const pending = ref(false);
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (pending.value) return;
    const form = event.currentTarget as HTMLFormElement;
    const prompt = new FormData(form, event.submitter).get(
      source === 'example' ? 'example' : 'prompt'
    );
    pending.value = true;
    try {
      const result = await $fetch('/api/start', {
        method: 'POST',
        body: { prompt }
      });
      if ('error' in result) error.value = result.error ?? '';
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
  return { error, pending, submit };
}
