import { computed, shallowRef, watch } from 'vue';
import type { PictureTimeline } from './usePictureTimeline';

export function usePicturePreview(
  url: () => string,
  query: () => string,
  timeline: Pick<PictureTimeline, 'draft' | 'needsRender'>
) {
  const render = shallowRef<{ signature: string; id: string } | null>(null);
  const preparing = shallowRef(false);
  const error = shallowRef('');
  const signature = computed(() => {
    if (!timeline.needsRender || !timeline.draft) return null;
    return JSON.stringify([
      url(),
      query(),
      timeline.draft.clips.map(
        ({
          sourceInFrame,
          sourceOutFrame,
          fadeInFrames,
          fadeOutFrames,
          playFrames,
          look
        }) => [
          sourceInFrame,
          sourceOutFrame,
          fadeInFrames ?? 0,
          fadeOutFrames ?? 0,
          playFrames,
          look
        ]
      ),
      timeline.draft.visuals ?? [],
      timeline.draft.canvas,
      timeline.draft.durationFrames
    ]);
  });
  const rendered = computed(() =>
    signature.value && render.value?.signature === signature.value
      ? url() + '/timeline/previews/' + render.value.id
      : null
  );
  let request: AbortController | null = null;

  watch(
    signature,
    (_, __, onCleanup) => {
      request?.abort();
      request = null;
      preparing.value = false;
      error.value = '';
      onCleanup(() => request?.abort());
    },
    { immediate: true, flush: 'sync' }
  );

  const elapsed = shallowRef(0);
  watch(preparing, (active, _, cleanup) => {
    if (!active) return;
    elapsed.value = 0;
    const start = performance.now();
    const timer = window.setInterval(() => {
      elapsed.value = Math.floor((performance.now() - start) / 1000);
    }, 250);
    cleanup(() => window.clearInterval(timer));
  });
  function cancel() {
    request?.abort();
    request = null;
    preparing.value = false;
  }

  async function prepare() {
    const expected = signature.value;
    if (rendered.value) return rendered.value;
    if (!expected || !timeline.draft || preparing.value) return null;
    const controller = new AbortController();
    request = controller;
    preparing.value = true;
    error.value = '';
    try {
      const response = await fetch(url() + '/timeline/previews' + query(), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(timeline.draft),
        signal: controller.signal
      });
      if (response.status === 429)
        throw Error('다른 영상 처리가 끝나면 다시 재생해 주세요.');
      if (
        response.status === 422 &&
        (await response.json().catch(() => null))?.reason === 'NO_FACES'
      )
        throw Error(
          '지정한 구간에서 얼굴을 찾지 못했어요. 화면 영역을 직접 골라 모자이크해 주세요.'
        );
      if (!response.ok) throw Error('편집한 영상을 미리 보지 못했어요.');
      const { id }: { id: string | null } = await response.json();
      if (!id || controller.signal.aborted || expected !== signature.value)
        return null;
      render.value = { signature: expected, id };
      return rendered.value;
    } catch (cause) {
      if (!controller.signal.aborted)
        error.value =
          cause instanceof Error
            ? cause.message
            : '편집한 영상을 미리 보지 못했어요.';
      return null;
    } finally {
      if (request === controller) {
        request = null;
        preparing.value = false;
      }
    }
  }

  return { signature, rendered, preparing, error, prepare, elapsed, cancel };
}
