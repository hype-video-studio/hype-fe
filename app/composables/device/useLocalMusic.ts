import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { scores } from '~/utils/device/presets';
import { useVisiblePolling } from '~/composables/useVisiblePolling';

type Status = {
  id: string;
  state: 'RUNNING' | 'READY' | 'FAILED' | 'CANCELLED';
  style: string;
  percussion: boolean;
  seconds: number;
};
type Menu = {
  installed: boolean;
  availableMiB: number;
  requiredMiB: number;
  latest: Status | null;
  csrf: string;
};

const options = {
  mode: 'same-origin',
  credentials: 'same-origin',
  redirect: 'error',
  cache: 'no-store'
} as const;

function message(status: number) {
  switch (status) {
    case 401:
    case 403:
      return '연결이 만료됐어요. 음악 창을 다시 열어 주세요.';
    case 409:
      return '지금은 음악을 만들 수 없어요. 영상 처리 후 다시 시도해 주세요.';
    case 422:
      return '여행지 주제의 영상에서 음악을 만들 수 있어요.';
    case 429:
      return '이 PC에서 다른 음악을 만들고 있어요. 잠시 후 다시 시도해 주세요.';
    case 503:
      return '이 PC에서 음악 생성기를 실행할 수 없어요. 다시 확인하거나 내 음악을 올려 주세요.';
    case 507:
      return '음악을 만들 메모리가 부족해요. 다른 앱을 닫고 다시 확인해 주세요.';
    default:
      return '음악 작업을 확인하지 못했어요. 다시 확인해 주세요.';
  }
}

// Poll status only. Closing the panel or losing a response must never resubmit inference.
export function useLocalMusic(
  studio: () => string | undefined,
  ready: (file: File, index: number, drums: boolean) => void
) {
  const menu = shallowRef<Menu>();
  const busy = ref(false);
  const submitting = ref(false);
  const recent = shallowRef<{ studio: string; seconds: number }>();
  const lastSeconds = computed(() =>
    recent.value?.studio === studio() ? recent.value?.seconds : undefined
  );
  const error = ref('');
  const running = computed(() =>
    menu.value?.latest?.state === 'RUNNING' ? menu.value.latest : null
  );
  const blocked = computed(() => {
    const info = menu.value;
    if (!info || running.value) return '';
    if (!info.installed)
      return '이 PC에 ACE-Step 실행 파일과 모델이 필요해요. 내 음악을 올릴 수 있어요.';
    if (info.availableMiB >= 0 && info.availableMiB < info.requiredMiB)
      return (
        '생성에 필요한 여유 RAM은 ' +
        (info.requiredMiB / 1024).toFixed(2) +
        'GB예요. 현재 ' +
        (info.availableMiB / 1024).toFixed(2) +
        'GB 남았어요.'
      );
    return '';
  });
  let lifetime: AbortController | undefined;
  const endpoint = () => studio() + '/audio-edit/generate';

  function close() {
    lifetime?.abort();
    lifetime = undefined;
    menu.value = undefined;
    busy.value = false;
    submitting.value = false;
    error.value = '';
  }
  onBeforeUnmount(close);

  async function inspect(signal: AbortSignal) {
    const currentStudio = studio();
    const response = await fetch(endpoint(), { ...options, signal });
    signal.throwIfAborted();
    if (!response.ok) {
      if (response.status >= 500) throw Error(message(response.status));
      menu.value = undefined;
      error.value = message(response.status);
      return false;
    }
    const info: Menu = await response.json();
    signal.throwIfAborted();
    const task = info.latest;
    if (task?.state === 'READY') {
      if (
        currentStudio &&
        Number.isSafeInteger(task.seconds) &&
        task.seconds > 0
      ) {
        recent.value = { studio: currentStudio, seconds: task.seconds };
      }
      const index = scores.findIndex((item) => item.name === task.style);
      const result = await fetch(
        endpoint() + '/' + encodeURIComponent(task.id),
        {
          ...options,
          signal
        }
      );
      const blob = await result.blob();
      signal.throwIfAborted();
      if (
        !result.ok ||
        index < 0 ||
        !blob.type.startsWith('audio/mpeg') ||
        !blob.size
      ) {
        menu.value = info;
        error.value = '완성된 음악을 열지 못했어요. 다시 확인해 주세요.';
        return false;
      }
      const name =
        'ACE-Step ' + task.style + ' ' + task.id.slice(0, 8) + '.mp3';
      ready(
        new File([blob], name, { type: 'audio/mpeg' }),
        index,
        task.percussion
      );
    }
    menu.value = info;
    error.value =
      task?.state === 'FAILED'
        ? '음악을 완성하지 못했어요. 다시 생성하거나 내 음악을 올려 주세요.'
        : '';
    return task?.state === 'RUNNING';
  }

  useVisiblePolling(() => running.value?.id ?? null, {
    initialDelay: 1800,
    interval: 2500,
    poll: (_, signal) => inspect(signal),
    onError: () => {
      error.value = '음악 생성 상태에 다시 연결하고 있어요.';
    }
  });

  async function open() {
    close();
    if (!studio()) return;
    lifetime = new AbortController();
    const { signal } = lifetime;
    busy.value = true;
    try {
      await inspect(AbortSignal.any([signal, AbortSignal.timeout(12000)]));
    } catch {
      if (!signal.aborted) error.value = message(0);
    } finally {
      if (!signal.aborted) busy.value = false;
    }
  }

  async function submit(style?: string, percussion?: boolean) {
    const info = menu.value;
    const signal = lifetime?.signal;
    const cancel = style === undefined;
    if (
      !info ||
      busy.value ||
      !signal ||
      cancel !== Boolean(running.value) ||
      (!cancel && blocked.value)
    )
      return;
    busy.value = true;
    submitting.value = !cancel;
    error.value = '';
    try {
      const url = cancel
        ? endpoint() + '/' + encodeURIComponent(running.value!.id) + '/cancel'
        : endpoint();
      const response = await fetch(url, {
        ...options,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': info.csrf
        },
        body: JSON.stringify(cancel ? {} : { style, percussion }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)])
      });
      if (!response.ok) {
        if (!signal.aborted) error.value = message(response.status);
        return;
      }
      if (!cancel) {
        const latest: Status = await response.json();
        signal.throwIfAborted();
        menu.value = { ...info, latest };
        if (latest.state !== 'RUNNING') await inspect(signal);
      }
    } catch {
      if (!signal.aborted) {
        error.value =
          '접수 상태를 확인해 주세요. 자동으로 다시 생성하지 않아요.';
        menu.value = undefined;
      }
    } finally {
      if (!signal.aborted) {
        busy.value = false;
        submitting.value = false;
      }
    }
  }

  return {
    menu,
    busy,
    submitting,
    running,
    lastSeconds,
    error,
    blocked,
    open,
    close,
    submit
  };
}
