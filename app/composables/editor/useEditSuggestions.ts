import { onBeforeUnmount, shallowRef } from 'vue';
import type { EditOptions } from '#shared/edit-assistant';
import {
  suggestionInput,
  type EditContext
} from '~/utils/editor/assistant/context';
import { readSuggestion } from '~/utils/editor/assistant/plan';

export function useEditSuggestions(studioUrl: string) {
  const url = studioUrl + '/edit-assistant';
  const options = shallowRef<EditOptions | null>(null);
  const asking = shallowRef(false);
  const checking = shallowRef(false);
  const lifetime = new AbortController();
  let active: AbortController | null = null;
  // Ordinary instructions, including failed parses, make no assistant requests.
  async function load() {
    if (checking.value || asking.value) return;
    checking.value = true;
    options.value = null;
    try {
      const result = await fetch(url, {
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(6000)])
      });
      if (!result.ok) return;
      const menu: EditOptions = await result.json();
      if (
        !lifetime.signal.aborted &&
        menu.csrf &&
        menu.available === true &&
        Number.isInteger(menu.remaining)
      )
        options.value = menu;
    } catch {
      /* Older servers and offline sessions still have local editing. */
    } finally {
      checking.value = false;
    }
  }
  onBeforeUnmount(() => {
    lifetime.abort();
    active?.abort();
  });

  async function request(message: string, context: EditContext) {
    const menu = options.value;
    if (!menu || !menu.remaining || active) return;
    const controller = new AbortController();
    active = controller;
    asking.value = true;
    const timer = window.setTimeout(() => controller.abort(), 65000);
    try {
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': menu.csrf
        },
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          confirmed: true,
          input: suggestionInput(message, context)
        })
      });
      if (!response.ok) {
        if (response.status === 429)
          throw Error(
            '오늘의 AI 제안 횟수를 모두 썼어요. 이 탭에서 편집은 계속할 수 있어요.'
          );
        if (response.status === 401 || response.status === 403)
          throw Error('로그인 상태를 다시 확인해 주세요.');
        throw Error('AI 제안을 받지 못했어요. 기본 편집은 계속할 수 있어요.');
      }
      const result = readSuggestion(
        await response.json(),
        context.picture.durationFrames
      );
      if (!controller.signal.aborted) return result;
    } catch (error) {
      if (lifetime.signal.aborted) return;
      if (error instanceof TypeError || controller.signal.aborted)
        throw Error(
          '요청 결과를 확인하지 못했어요. 자동 재요청은 하지 않아요.'
        );
      throw error;
    } finally {
      clearTimeout(timer);
      active = null;
      asking.value = false;
      options.value = null;
    }
  }
  return { options, asking, checking, load, request };
}
