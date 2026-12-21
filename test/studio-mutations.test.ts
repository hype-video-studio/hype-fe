import { shallowRef } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { useStudioMutations } from '~/composables/flow/useStudioMutations';
import type { StudioView } from '#shared/studio';

afterEach(() => vi.unstubAllGlobals());

function workspace() {
  const view = shallowRef<StudioView>({
    prompt: '경주 여행',
    status: 'REVIEW',
    selection: null,
    script: { title: '경주', musicStyle: null, cuts: [] },
    scriptRevision: 'r1',
    scriptEditable: true,
    videoPlan: null,
    readyAssets: 0,
    totalAssets: 0,
    uploadedAudio: false,
    errorCode: null
  });
  const actions = useStudioMutations({
    view,
    url: shallowRef('/studio'),
    pending: shallowRef(false),
    error: shallowRef('')
  });
  return { view, actions };
}

it('blocks overlapping photo and audio requests until the current edit settles', async () => {
  const { view, actions } = workspace();
  const request = Promise.withResolvers<Response>();
  const fetcher = vi.fn<typeof fetch>(() => request.promise);
  vi.stubGlobal('fetch', fetcher);
  const save = actions.choosePhoto(0, 'place', 'r1');
  expect(actions.mutationBusy.value).toBe(true);
  await actions.updateAudio(null);
  expect(await actions.saveScript(view.value.script!, 'r1')).toContain(
    '다른 작업'
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
  request.reject(new Error('offline'));
  expect(await save).toBe(false);
  expect(actions.mutationBusy.value).toBe(false);
});

it('refreshes a conflicting script without overwriting the submitted draft', async () => {
  const { view, actions } = workspace();
  const draft = { ...view.value.script!, title: '내 수정' };
  const latest = { ...view.value, scriptRevision: 'r2' };
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
    .mockResolvedValueOnce(Response.json(latest));
  vi.stubGlobal('fetch', fetcher);
  expect(await actions.saveScript(draft, 'r1')).toContain('최신 대본');
  expect(view.value).toEqual(latest);
  expect(draft.title).toBe('내 수정');
  expect(actions.saving.value).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
