import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import {
  InferenceClient,
  profileDevice,
  stopped,
  type Completed,
  type Progress
} from '~/utils/device/client';
import type { Payload } from '~/utils/device/contract';
import type { Hardware } from '~/utils/device/hardware';
import {
  candidates,
  defaults,
  parseCatalog,
  readSettings,
  writingModels,
  type Installed,
  type ModelId,
  type Settings,
  type Task
} from '~/utils/device/models';

const storageKey = 'hype:device:v1';
export type ModelRun = Pick<Completed, 'id' | 'elapsed' | 'attempts'>;

function createDeviceAI() {
  const settings = shallowRef<Settings>({ ...defaults });
  const installed = shallowRef<Installed>({});
  const available = computed(() => Object.keys(installed.value).length > 0);
  const enabled = computed(
    () => available.value && settings.value.mode !== 'off'
  );
  const profile = shallowRef<Hardware>();
  const loading = ref(false);
  const checking = ref(false);
  const error = ref('');
  const ephemeral = ref(false);
  const skipped = shallowRef<ModelId[]>([]);
  // Only timing and model metadata survive a dialog closing, never user data.
  const last = shallowRef<ModelRun & { task: Task }>();
  const client = new InferenceClient();
  let inventory: Promise<void> | undefined;
  let probe: Promise<void> | undefined;
  let initialized = false;
  let channel: BroadcastChannel | undefined;
  let current: AbortController | undefined;
  const busy = ref(false);

  function init() {
    if (!initialized) {
      initialized = true;
      try {
        settings.value = readSettings(
          JSON.parse(localStorage.getItem(storageKey) ?? 'null')
        );
      } catch {
        ephemeral.value = true;
      }
      try {
        channel = new BroadcastChannel(storageKey);
        channel.onmessage = () => client.release();
      } catch {
        /* Coordination across tabs is optional. */
      }
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) client.release();
      });
      window.addEventListener('pagehide', () => {
        current?.abort();
        client.release();
      });
    }
    if (inventory) return inventory;
    loading.value = true;
    inventory = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch('/device-models/available', {
          cache: 'no-store',
          mode: 'same-origin',
          credentials: 'omit',
          signal: controller.signal
        });
        installed.value = response.ok
          ? parseCatalog(await response.json())
          : {};
      } catch {
        installed.value = {};
      } finally {
        clearTimeout(timeout);
        loading.value = false;
      }
    })();
    return inventory;
  }

  async function refreshModels() {
    await inventory;
    inventory = undefined;
    await init();
    if (!profile.value) await check();
  }

  function check(force = false) {
    if (probe) return probe;
    if (busy.value || (!force && profile.value)) return Promise.resolve();
    checking.value = true;
    error.value = '';
    if (force) {
      client.release();
      skipped.value = [];
      inventory = undefined;
      profile.value = undefined;
    }
    probe = (async () => {
      await init();
      if (!available.value || settings.value.mode === 'off') return;
      try {
        profile.value = await profileDevice(settings.value.cpuOnly);
      } catch {
        error.value =
          '이 브라우저에서 성능을 확인하지 못했어요. 브라우저 설정을 확인하고 다시 검사해 주세요.';
      }
    })().finally(() => {
      checking.value = false;
      probe = undefined;
    });
    return probe;
  }

  function configure(newSettings: Settings) {
    if (busy.value || checking.value) return;
    const previous = settings.value;
    settings.value = readSettings(newSettings);
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings.value));
      ephemeral.value = false;
    } catch {
      ephemeral.value = true;
    }
    client.release();
    if (settings.value.mode === 'off') {
      profile.value = undefined;
      last.value = undefined;
      skipped.value = [];
      error.value = '';
    } else void check(previous.cpuOnly !== newSettings.cpuOnly);
  }

  function choices(task: Task, quick = false) {
    return profile.value && enabled.value
      ? candidates(
          task,
          profile.value,
          quick ? { ...settings.value, mode: 'fast' } : settings.value,
          installed.value,
          skipped.value
        )
      : [];
  }

  const writing = computed(() =>
    writingModels(choices('write'), settings.value.mode)
  );

  async function run(
    task: Task,
    input: Payload,
    controller: AbortController,
    quick: boolean,
    progress: (event: Progress) => void
  ) {
    if (!profile.value || !enabled.value || checking.value)
      throw Error('기기 검사를 먼저 완료해 주세요.');
    if (busy.value)
      throw Error(
        '이 창에서 AI를 사용하고 있어요. 실행이 끝난 후 다시 시도해 주세요.'
      );
    const order = choices(task, quick);
    if (!order.length)
      throw Error('현재 설정에서 사용할 수 있는 모델이 없어요.');
    const detected = profile.value;
    busy.value = true;
    current = controller;
    const execute = async () => {
      if (controller.signal.aborted) throw stopped();
      channel?.postMessage('release');
      return client.run({
        input,
        profile: detected,
        choices: order,
        signal: controller.signal,
        progress,
        failed: (id) => {
          skipped.value = [...skipped.value, id];
        }
      });
    };
    try {
      const result = navigator.locks
        ? await navigator.locks.request(
            'hype-device-inference',
            { ifAvailable: true },
            (lock) => {
              if (!lock)
                throw Error(
                  '다른 Hype 탭에서 모델을 실행하고 있어요. 작업이 끝나면 다시 시도해 주세요.'
                );
              return execute();
            }
          )
        : await execute();
      const { id, elapsed, attempts } = result;
      last.value = { task, id, elapsed, attempts };
      return result;
    } finally {
      busy.value = false;
      current = undefined;
      if (document.hidden) client.release();
    }
  }

  return {
    init,
    refreshModels,
    check,
    configure,
    run,
    choices,
    writing,
    loading,
    checking,
    profile,
    settings,
    installed,
    available,
    enabled,
    busy,
    error,
    skipped,
    last,
    ephemeral
  };
}

// A single instance per browser tab. Never put device data into SSR state.
let browser: ReturnType<typeof createDeviceAI> | undefined;
export function useDeviceAI() {
  if (import.meta.server) return createDeviceAI();
  return (browser ??= createDeviceAI());
}

export function useDeviceTask(task: Task) {
  const ai = useDeviceAI();
  const active = ref(false);
  const message = ref('');
  const result = shallowRef<ModelRun>();
  const progress = shallowRef<Progress>();
  const quick = ref<boolean>();
  const useQuick = computed(
    () =>
      task === 'write' &&
      !!ai.writing.value.quick &&
      (quick.value ?? ai.writing.value.initial === 'ideas')
  );
  const model = computed(() => ai.choices(task, useQuick.value)[0]);
  let owner: AbortController | undefined;
  function stop() {
    owner?.abort();
    owner = undefined;
    active.value = false;
    progress.value = undefined;
  }
  function clear() {
    stop();
    message.value = '';
    result.value = undefined;
    quick.value = undefined;
  }
  onBeforeUnmount(stop);
  async function run(
    prepare: (signal: AbortSignal) => Payload | Promise<Payload>
  ) {
    if (active.value) return;
    active.value = true;
    message.value = '';
    result.value = undefined;
    const request = new AbortController();
    owner = request;
    try {
      const input = await prepare(request.signal);
      if (request.signal.aborted) return;
      const output = await ai.run(
        task,
        input,
        request,
        useQuick.value,
        (event) => {
          if (owner === request) progress.value = event;
        }
      );
      if (request.signal.aborted) return;
      const { id, elapsed, attempts } = output;
      result.value = { id, elapsed, attempts };
      return output.value;
    } catch (e) {
      if (!request.signal.aborted)
        message.value =
          e instanceof Error ? e.message : '모델을 실행하지 못했어요.';
    } finally {
      if (owner === request) {
        owner = undefined;
        active.value = false;
        progress.value = undefined;
      }
    }
  }
  return {
    ai,
    active,
    message,
    progress,
    result,
    quick,
    model,
    stop,
    clear,
    run
  };
}
