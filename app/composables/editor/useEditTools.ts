import { onBeforeUnmount, shallowRef, watch, type ShallowRef } from 'vue';
import type { EditContext } from '~/utils/editor/assistant/context';
import type { Operation } from '~/utils/editor/assistant/operation';
import {
  toolRequest,
  translatedCaptions,
  voicePlacement,
  type ToolLine,
  type ToolRequest,
  type VoicePreview
} from '~/utils/editor/assistant/tools';
import type { AudioEditor } from './useAudioEditor';
import type { EditPlan } from '~/utils/editor/assistant/plan';

type Review = { base: EditContext; all: EditPlan; selected: number[] };
const messageFor = (response: Response) => {
  if (response.status === 429)
    return '다른 영상 작업이 진행 중이에요. 잠시 후 다시 요청해 주세요.';
  if ([401, 403].includes(response.status))
    return '로그인 상태를 확인한 다음 다시 시도해 주세요.';
  if (response.status === 400)
    return '문구 길이와 편집 시간을 확인하고 짧은 구간으로 다시 시도해 주세요.';
  if (response.status === 409) return '영상이 완성된 다음 요청해 주세요.';
  return '서버에서 편집 도구를 준비하지 못했어요. 잠시 후 다시 시도해 주세요.';
};
export function useEditTools(
  studio: string,
  audio: AudioEditor,
  review: ShallowRef<Review | null>,
  suggest: (base: EditContext, actions: Operation[]) => void,
  applyPlan: (filter?: (action: Operation) => boolean) => void,
  feedback: (text: string) => void
) {
  const status = shallowRef('');
  const elapsed = shallowRef(0);
  const uploading = shallowRef(false);
  let request: AbortController | null = null;
  let preview: VoicePreview | null = null;
  const endpoint = studio + '/edit-tools';
  function release() {
    if (preview) URL.revokeObjectURL(preview.url);
    if (audio.voicePreview?.id === preview?.asset.id) audio.voicePreview = null;
    preview = null;
  }
  const referenced = (operation: Operation) =>
    operation.kind === 'SONG' && operation.clip.mediaId === preview?.asset.id;
  watch(review, (active) => {
    if (preview && !active?.all.steps.some((s) => referenced(s.action)))
      release();
  });
  watch(status, (value, _, cleanup) => {
    if (!value) return;
    elapsed.value = 0;
    const start = performance.now();
    const timer = window.setInterval(
      () => (elapsed.value = Math.floor((performance.now() - start) / 1000)),
      500
    );
    cleanup(() => window.clearInterval(timer));
  });
  function abort() {
    request?.abort();
    status.value = '';
  }
  onBeforeUnmount(() => {
    abort();
    release();
  });

  async function render(spec: ToolRequest, signal: AbortSignal) {
    const menu = await fetch(endpoint, {
      credentials: 'include',
      cache: 'no-store',
      signal
    });
    if (!menu.ok) throw Error(messageFor(menu));
    const { csrf } = await menu.json();
    if (typeof csrf !== 'string' || !csrf)
      throw Error('편집 세션을 확인해 주세요.');
    async function post(task: 'translate' | 'narrate', lines: ToolLine[]) {
      const result = await fetch(endpoint + '/' + task, {
        method: 'POST',
        credentials: 'include',
        signal,
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf },
        body: JSON.stringify({
          lines: lines.map(({ start, end, text }) => ({ start, end, text })),
          ...(task === 'translate'
            ? { target: spec.target, source: spec.source }
            : { voice: spec.voice })
        })
      });
      if (result.status === 422) {
        const reason = (await result.json().catch(() => null))?.reason;
        throw Error(
          reason === 'VOICE_TOO_LONG'
            ? '문장이 장면보다 길어요. 문구를 줄이거나 시간을 늘려 주세요.'
            : reason === 'VOICE_LANGUAGE'
              ? '내레이션은 한국어, 일본어, 영어로 만들 수 있어요.'
              : '서버가 문구를 처리하지 못했어요. 더 짧은 문장으로 시도해 주세요.'
        );
      }
      if (!result.ok) throw Error(messageFor(result));
      return result;
    }
    let lines = spec.lines;
    if (spec.target) {
      const result = await post('translate', lines);
      const translations = (await result.json())?.lines;
      const actions = translatedCaptions(lines, translations);
      if (spec.task === 'translate') return { actions };
      lines = lines.map((line, i) => ({ ...line, text: translations[i] }));
      status.value = '번역한 문장으로 내레이션 생성 중';
    }
    const result = await post('narrate', lines);
    const blob = await result.blob();
    if (!blob.type.startsWith('audio/') || blob.size < 44)
      throw Error('음성을 만들지 못했어요. 다시 시도해 주세요.');
    return { blob };
  }
  async function generate(message: string, base: EditContext) {
    const spec = toolRequest(message, base);
    if (!spec) return false;
    const voice = spec.task === 'narrate';
    if (voice && !audio.ready)
      throw Error('음악을 불러온 뒤 내레이션을 만들 수 있어요.');
    const placement = voice
      ? voicePlacement(base, spec.lines, 'voice-preview-' + crypto.randomUUID())
      : null;
    const controller = new AbortController();
    request = controller;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(voice ? 155000 : 100000)
    ]);
    status.value =
      (spec.fromTitles ? '장면 제목 ' : '문구 ') +
      spec.lines.length +
      '개 ' +
      (spec.target ? '번역 중' : '내레이션 생성 중');
    try {
      const result = await render(spec, signal);
      if (signal.aborted) return true;
      if (result.actions) {
        suggest(base, result.actions);
      } else if (result.blob && placement) {
        const name =
          '내레이션 · ' +
          (spec.voice?.startsWith('M') ? '남성' : '여성') +
          ' ' +
          (spec.voice?.slice(1) ?? 1) +
          '.wav';
        const file = new File([result.blob], name, { type: 'audio/wav' });
        const asset = {
          id: placement.clip.mediaId,
          durationFrames: placement.end - placement.start,
          name
        };
        suggest({ ...base, media: [...base.media, asset] }, [placement]);
        release();
        preview = { url: URL.createObjectURL(file), file, asset };
        audio.voicePreview = { url: preview.url, id: asset.id };
      }
      return true;
    } catch (e) {
      if (controller.signal.aborted) return true;
      if (signal.aborted)
        throw Error(
          '처리 시간이 길어졌어요. 구간을 나눠서 다시 요청해 주세요.'
        );
      if (e instanceof TypeError)
        throw Error('편집 서버와 연결이 끊겼어요. 네트워크를 확인해 주세요.');
      throw e;
    } finally {
      if (request === controller) {
        request = null;
        status.value = '';
      }
    }
  }

  // The media library is untouched until explicit approval. Replace the in-memory
  // ID with the authenticated upload result and revalidate against current tracks.
  async function apply(filter?: (action: Operation) => boolean) {
    const editing = review.value;
    const actions = editing?.selected
      .map((i) => editing.all.steps[i]!.action)
      .filter((a) => !filter || filter(a));
    if (!preview || !editing || !actions?.some(referenced))
      return applyPlan(filter);
    if (uploading.value || request) return;
    uploading.value = true;
    status.value = '내레이션을 프로젝트에 추가 중';
    try {
      const added = await audio.upload([preview.file]);
      const asset = added?.[0];
      if (!asset)
        throw Error(
          audio.error ||
            '음성을 추가하지 못했어요. 타임라인의 음악 트랙을 확인해 주세요.'
        );
      if (review.value !== editing || !preview) return;
      const next = actions.map((a) =>
        a.kind === 'SONG' && referenced(a)
          ? { ...a, clip: { ...a.clip, mediaId: asset.id } }
          : a
      );
      suggest({ ...editing.base, media: audio.media }, next);
      applyPlan();
    } catch (e) {
      feedback(
        e instanceof Error
          ? e.message
          : '내레이션을 프로젝트에 추가하지 못했어요.'
      );
    } finally {
      status.value = '';
      uploading.value = false;
    }
  }
  return { generate, apply, status, elapsed, abort, uploading };
}
