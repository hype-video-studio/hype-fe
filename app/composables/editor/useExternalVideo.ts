import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import {
  estimate,
  isOmniTier,
  locked,
  nextVideoOperation,
  ongoing,
  RequestError,
  sameCuts,
  usableKey,
  validPrompt,
  videoRequest,
  type Tier,
  type VideoJob,
  type VideoMenu
} from '~/utils/generation/external-video';

function interruption(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403)
      return '연결이 만료됐어요. 진행 상태를 새로 확인해 주세요.';
    if (error.status === 409)
      return '다른 창에서 대본이나 진행 상태가 바뀌었어요. 최신 내용을 확인해 주세요.';
    if (error.status === 429)
      return '이 PC가 다른 영상을 합치고 있어요. 잠시 후 진행 상태를 확인해 주세요.';
    if (error.status === 422) return '저장된 사진과 음악 파일을 확인해 주세요.';
    if (error.status === 400)
      return '요청 주소와 Google Gemini API 키 형식을 확인해 주세요.';
  }
  return '연결이 끊겼어요. 중복 결제를 막기 위해 멈췄어요. 진행 상태를 먼저 확인해 주세요.';
}

export function useExternalVideo(endpoint: string, revision: string) {
  const quote = shallowRef<VideoMenu['quote']>();
  const latest = shallowRef<VideoJob | null>(null);
  const pending = computed(() => (ongoing(latest.value) ? latest.value : null));
  const selected = ref<number[]>([]);
  const tier = ref<Tier>('OMNI_1080P');
  const rate = computed(() =>
    quote.value?.models.find((item) => item.id === tier.value)
  );
  const prompts = ref<string[]>([]);
  const selectedCuts = computed(() =>
    (quote.value?.cuts ?? [])
      .filter((item) => selected.value.includes(item.index))
      .map((cut) => ({
        ...cut,
        prompt: prompts.value[cut.index] ?? cut.prompt
      }))
  );
  const invalidCut = computed(() =>
    selectedCuts.value.find((cut) => !validPrompt(cut.prompt))
  );
  const price = computed(() => estimate(selectedCuts.value, rate.value));
  const key = ref('');
  const agreed = ref(false);
  const abandon = ref(false);
  const running = ref(false);
  const loading = ref(true);
  const message = ref('');
  const activity = ref('');
  const canStart = computed(
    () =>
      !pending.value &&
      !running.value &&
      !loading.value &&
      !message.value &&
      !!quote.value?.revision &&
      !quote.value.unavailable &&
      quote.value.scriptRevision === revision &&
      !!rate.value &&
      !invalidCut.value &&
      price.value > 0 &&
      usableKey(key.value) &&
      agreed.value
  );
  let csrf = '';
  let controller = new AbortController();
  let wake: (() => void) | null = null;
  function wipe() {
    key.value = '';
    agreed.value = false;
    abandon.value = false;
    activity.value = '';
  }
  function stop() {
    controller.abort();
    wake?.();
    wipe();
    running.value = false;
    loading.value = false;
  }
  onBeforeUnmount(stop);
  async function load() {
    stop();
    controller = new AbortController();
    const { signal } = controller;
    message.value = '';
    loading.value = true;
    quote.value = undefined;
    latest.value = null;
    try {
      const menu = await videoRequest<VideoMenu>(endpoint, signal);
      if (signal.aborted) return;
      csrf = menu.csrf;
      quote.value = {
        ...menu.quote,
        models: menu.quote.models.filter((model) => isOmniTier(model.id))
      };
      latest.value = menu.latest;
      selected.value = [];
      prompts.value = menu.quote.cuts.map((cut) => cut.prompt);
      tier.value = 'OMNI_1080P';
    } catch (err) {
      if (!signal.aborted) message.value = interruption(err);
    } finally {
      if (!signal.aborted) loading.value = false;
    }
  }
  async function pause() {
    stop();
    // A submitted request can continue server-side. Only inspect the saved state.
    await load();
  }

  function waitForPoll() {
    return new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        wake = null;
        resolve();
      };
      const timer = setTimeout(finish, 5000);
      wake = finish;
    });
  }
  type Action = 'step' | 'partial' | 'close';
  async function run(mode: Action = 'step') {
    if (
      loading.value ||
      running.value ||
      message.value ||
      controller.signal.aborted
    )
      return;
    let job = pending.value;
    if (job) {
      const op = nextVideoOperation(job);
      if (isOmniTier(job.model) ? locked(job) : mode !== 'close') return;
      if (mode === 'step') {
        if (op === 'stop' || abandon.value) return;
        if (op !== 'compose') {
          if (!agreed.value || !usableKey(key.value)) return;
          const hasNewCuts =
            job.finished + (op === 'poll' ? 1 : 0) < job.cuts.length;
          if (
            hasNewCuts &&
            !quote.value?.models.some((model) => model.id === job?.model)
          )
            return;
        }
      } else if (!abandon.value || (mode === 'partial' && !job.finished))
        return;
    } else if (mode !== 'step' || !canStart.value) return;
    const { signal } = controller;
    const start = Date.now();
    running.value = true;
    const post = (current: VideoJob, action: Action, needKey: boolean) =>
      videoRequest<VideoJob>(endpoint, signal, {
        path: '/jobs/' + current.id + '/' + action,
        csrf,
        body: {
          version: current.version,
          approval: current.approval,
          usdMillis: current.usdMillis,
          confirmed: true
        },
        key: needKey ? key.value : undefined
      });
    try {
      if (!job) {
        activity.value = '선택한 컷과 비용 확인 중';
        job = await videoRequest<VideoJob>(endpoint, signal, {
          path: '/jobs',
          csrf,
          body: {
            requestId: crypto.randomUUID(),
            revision: quote.value?.revision,
            model: tier.value,
            cuts: selectedCuts.value.map((cut) => cut.index),
            prompts: selectedCuts.value.map((cut) => cut.prompt),
            usdMillis: price.value,
            confirmed: true
          }
        });
        if (signal.aborted) return;
        latest.value = job;
        if (
          job.phase !== 'READY' ||
          job.version !== 0 ||
          job.approval !== quote.value?.revision ||
          job.usdMillis !== price.value ||
          job.model !== tier.value ||
          !sameCuts(selectedCuts.value, job.cuts)
        )
          throw new RequestError(409);
      } else if (mode !== 'step') {
        activity.value = '저장된 작업 정리 중';
        job = await post(job, mode, false);
        if (signal.aborted) return;
        latest.value = job;
        if (mode === 'close' || job.phase !== 'ASSEMBLE') return;
      }
      while (!signal.aborted) {
        const op = nextVideoOperation(job);
        if (op === 'stop') break;
        if (Date.now() - start > 30 * 60 * 1000) {
          message.value =
            '30분 동안 진행 상태를 확인한 뒤 멈췄어요. 저장된 접수 내역에서 이어갈 수 있어요.';
          break;
        }
        const cut = job.cuts[job.finished];
        activity.value =
          op === 'compose'
            ? '이 PC에서 30초 영상 합치는 중'
            : cut.index +
              1 +
              '번 컷 ' +
              (op === 'send' ? '요청 중' : '생성 대기 중');
        const updated = await post(job, 'step', op !== 'compose');
        if (signal.aborted) return;
        if (
          updated.id !== job.id ||
          updated.version <= job.version ||
          updated.approval !== job.approval ||
          updated.model !== job.model ||
          !sameCuts(job.cuts, updated.cuts) ||
          updated.usdMillis !== job.usdMillis
        )
          throw new RequestError(409);
        latest.value = job = updated;
        if (job.error) break;
        if (job.phase === 'WAITING') await waitForPoll();
      }
    } catch (error) {
      if (!signal.aborted) message.value = interruption(error);
    } finally {
      if (!signal.aborted) {
        wipe();
        running.value = false;
      }
    }
  }
  return {
    load,
    pause,
    run,
    selected,
    selectedCuts,
    prompts,
    invalidCut,
    tier,
    rate,
    price,
    key,
    agreed,
    abandon,
    activity,
    canStart,
    pending,
    quote,
    latest,
    loading,
    running,
    message
  };
}
