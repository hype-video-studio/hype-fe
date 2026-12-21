import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import {
  canInstall,
  installProblems,
  knownPackage,
  type Catalog,
  type InstallId,
  type InstallJob,
  type InstallMenu
} from '~/utils/device/installation';

const endpoint = '/api/studio/device/models';
type Status = { job: InstallJob | null };

export function useModelInstall(onInstalled: () => void) {
  const catalog = shallowRef<Catalog>();
  const job = shallowRef<InstallJob>();
  const selected = ref<InstallId>();
  const detail = computed(() =>
    catalog.value?.plans.find((p) => p.id === selected.value)
  );
  const acknowledge = ref(false);
  const pending = ref(false);
  const error = ref('');
  const active = computed(() => !!job.value?.active);
  const ready = computed(
    () =>
      !pending.value &&
      !error.value &&
      !job.value &&
      !!catalog.value &&
      !!detail.value &&
      canInstall(detail.value, acknowledge.value, catalog.value.reserve)
  );
  let csrf = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sequence = 0;
  const lifetime = new AbortController();

  async function send<T>(path: string, body?: object): Promise<T> {
    const res = await fetch(endpoint + path, {
      method: body ? 'POST' : 'GET',
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(20000)]),
      headers: body
        ? { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf }
        : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) throw res.status;
    return await res.json();
  }
  function follow(next: InstallJob | null) {
    clearTimeout(timer);
    if (next && !knownPackage(next.id)) throw Error();
    const previous = job.value;
    if (next?.active) {
      job.value = next;
      timer = setTimeout(poll, 900);
    } else if (previous?.active) {
      job.value = next ?? undefined;
      if (!next || next.phase === 'DONE') onInstalled();
    }
  }
  async function poll(retries = 2) {
    const version = sequence;
    try {
      const data = await send<Status>('/status');
      if (version !== sequence) return;
      follow(data.job);
      if (!data.job?.active) await refresh();
    } catch {
      if (version !== sequence) return;
      if (retries && active.value) {
        timer = setTimeout(() => poll(retries - 1), 2000);
      } else {
        error.value = '설치 상태를 불러오지 못했어요. 다시 확인해 주세요.';
      }
    }
  }
  async function refresh() {
    if (pending.value) return;
    clearTimeout(timer);
    const version = ++sequence;
    pending.value = true;
    error.value = '';
    acknowledge.value = false;
    try {
      const menu = await send<InstallMenu>('');
      if (version !== sequence) return;
      const plans = menu.catalog?.plans?.filter((p) => knownPackage(p.id));
      if (!plans?.length || !menu.csrf) throw Error();
      catalog.value = { ...menu.catalog, plans };
      csrf = menu.csrf;
      follow(menu.job);
    } catch {
      if (version === sequence)
        error.value =
          '모델과 저장공간을 확인하지 못했어요. 로컬 작업실 연결을 확인해 주세요.';
    } finally {
      if (version === sequence) pending.value = false;
    }
  }
  function reset() {
    selected.value = undefined;
    acknowledge.value = false;
    if (!active.value) job.value = undefined;
  }
  function choose(id: InstallId) {
    if (active.value || pending.value) return;
    reset();
    selected.value = id;
    void refresh();
  }
  async function change(cancel = false) {
    if (pending.value || (!cancel && !ready.value)) return;
    const item = detail.value;
    const current = job.value;
    const body =
      cancel && current?.active
        ? { task: current.task }
        : !cancel && item
          ? {
              id: item.id,
              revision: item.revision,
              acceptLow: item.state === 'LOW' && acknowledge.value
            }
          : null;
    if (!body) return;
    const version = ++sequence;
    clearTimeout(timer);
    pending.value = true;
    let message = '';
    try {
      const data = await send<Status>(cancel ? '/cancel' : '/install', body);
      if (version !== sequence) return;
      if (!data.job) throw Error();
      follow(data.job);
    } catch (e) {
      if (version !== sequence) return;
      message =
        e === 409
          ? installProblems.CHANGED!
          : '요청을 확인하지 못했어요. 현재 설치 상태를 다시 확인해 주세요.';
    } finally {
      if (version === sequence) pending.value = false;
    }
    // A lost response may already have started the download. Read back before offering another attempt.
    if (message || !active.value) {
      await refresh();
      if (message && !active.value && !job.value && !error.value)
        error.value = message;
    }
  }
  onBeforeUnmount(() => {
    sequence++;
    clearTimeout(timer);
    lifetime.abort();
  });
  return {
    catalog,
    job,
    detail,
    selected,
    acknowledge,
    pending,
    active,
    ready,
    error,
    choose,
    refresh,
    reset,
    change
  };
}
export type ModelInstall = ReturnType<typeof useModelInstall>;
