<script setup lang="ts">
import { computed, ref, onBeforeUnmount } from 'vue';
import { Trash2, X } from '@lucide/vue';
import type { RecentFlow } from '#shared/types/recent';
import { isTrashPreview, type TrashEntry } from '#shared/trash';

type Entry = Pick<TrashEntry, 'id' | 'title'> &
  Partial<Pick<TrashEntry, 'deletedAt' | 'busy'>>;
const emit = defineEmits<{ changed: [message: string]; refresh: [] }>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const base = apiBaseUrl + '/api/flows/trash/';
const dialog = ref<HTMLDialogElement>();
const rows = ref<Entry[]>([]);
const revision = ref('');
const permanent = ref(false);
const approved = ref(false);
const loading = ref(false);
const pending = ref(false);
const message = ref('');
const blocked = computed(() => rows.value.some((item) => item.busy));
const ready = computed(
  () =>
    !pending.value &&
    !loading.value &&
    rows.value.length > 0 &&
    !message.value &&
    !blocked.value &&
    (!permanent.value || (approved.value && !!revision.value))
);
const date = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});
let controller: AbortController | undefined;
function reset() {
  controller?.abort();
  rows.value = [];
  message.value = '';
  approved.value = false;
  revision.value = '';
  loading.value = false;
}
onBeforeUnmount(reset);
function move(items: RecentFlow[]) {
  if (!items.length || pending.value) return;
  reset();
  permanent.value = false;
  rows.value = items.map(({ id, title }) => ({ id, title }));
  dialog.value?.showModal();
}
async function empty() {
  if (pending.value) return;
  reset();
  permanent.value = true;
  loading.value = true;
  if (!dialog.value?.open) dialog.value?.showModal();
  const request = new AbortController();
  controller = request;
  try {
    const response = await fetch(base + 'preview', {
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)])
    });
    if (!response.ok) throw new Error();
    const preview: unknown = await response.json();
    if (request.signal.aborted) return;
    if (!isTrashPreview(preview)) throw new Error();
    rows.value = preview.items;
    revision.value = preview.revision;
    if (!preview.items.length) emit('refresh');
  } catch {
    if (!request.signal.aborted)
      message.value = '휴지통 목록을 불러오지 못했어요. 다시 확인해 주세요.';
  } finally {
    if (!request.signal.aborted) loading.value = false;
  }
}
async function confirmAction() {
  if (!ready.value) return;
  pending.value = true;
  try {
    const response = await fetch(base + (permanent.value ? 'empty' : 'move'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        permanent.value
          ? { confirmed: approved.value, revision: revision.value }
          : { ids: rows.value.map((item) => item.id) }
      )
    });
    if (!response.ok) {
      message.value =
        response.status === 409
          ? permanent.value
            ? '목록이 바뀌었거나 작업이 진행 중이에요. 삭제하지 않았어요. 목록을 다시 확인해 주세요.'
            : '목록이 바뀌었거나 처리 중인 작업이 있어요. 이동하지 않았어요. 다시 선택해 주세요.'
          : response.status === 401
            ? '로그인 후 다시 시도해 주세요.'
            : '처리하지 못했어요. 목록을 다시 확인해 주세요.';
      emit('refresh');
      return;
    }
    const result: { count: number; mediaCleanupFailed: number } =
      await response.json();
    dialog.value?.close();
    emit(
      'changed',
      !permanent.value
        ? `작업 ${result.count}개를 휴지통으로 옮겼어요. 휴지통에서 복원할 수 있어요.`
        : result.mediaCleanupFailed
          ? `작업 ${result.count}개를 삭제했지만 작업 ${result.mediaCleanupFailed}개의 미디어가 기기에 남아 있을 수 있어요.`
          : `휴지통의 작업 ${result.count}개를 영구 삭제했어요.`
    );
  } catch {
    message.value =
      '처리 결과를 확인하지 못했어요. 다시 시도하기 전에 목록을 확인해 주세요.';
    emit('refresh');
  } finally {
    approved.value = false;
    pending.value = false;
  }
}
defineExpose({ move, empty });
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="trash-review-title"
    aria-describedby="trash-review-description"
    class="fixed inset-0 m-auto max-h-[90dvh] w-[min(484px,94vw)] overflow-y-auto rounded-2xl border border-white/15 p-5 sm:p-6"
    @cancel="pending && $event.preventDefault()"
    @close="reset"
  >
    <div class="mb-3 flex items-center justify-between gap-2">
      <h2 id="trash-review-title" class="text-lg font-bold">
        {{ permanent ? '휴지통 비우기' : '선택한 작업을 휴지통으로 이동' }}
      </h2>
      <button
        type="button"
        aria-label="닫기"
        :disabled="pending"
        class="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/10"
        @click="dialog?.close()"
      >
        <X :size="18" />
      </button>
    </div>
    <p
      id="trash-review-description"
      class="text-[15px] leading-relaxed text-zinc-200"
    >
      <template v-if="loading">휴지통 전체 목록을 확인하고 있어요.</template>
      <template v-else-if="permanent && rows.length">
        검색 결과와 관계없이 휴지통에 있는
        <strong class="text-white">작업 {{ rows.length }}개 전체</strong>와 해당
        작업의 저장된 미디어를 지워요. 따로 내려받은 파일은 유지돼요.
      </template>
      <template v-else-if="!permanent"
        >작업 {{ rows.length }}개를 휴지통으로 옮길까요? 나중에 복원할 수
        있어요.</template
      >
      <template v-else-if="!message">휴지통이 비어 있어요.</template>
    </p>
    <ul
      v-if="rows.length"
      class="my-4 max-h-[34dvh] divide-y divide-white/10 overflow-y-auto overscroll-contain border-y border-white/10"
      :aria-label="permanent ? '영구 삭제 대상' : '휴지통 이동 대상'"
      tabindex="0"
    >
      <li v-for="row in rows" :key="row.id" class="py-2.5 pr-3">
        <p class="font-medium wrap-anywhere">
          {{ row.title.trim() || '제목 없는 작업' }}
        </p>
        <p class="mt-1 text-sm text-slate-300">
          <span v-if="row.deletedAt"
            >{{ date.format(new Date(row.deletedAt)) }} · </span
          >#{{ row.id.slice(0, 8) }}
          <span v-if="row.busy" class="ml-1 text-amber-200"
            >진행 상태 확인 필요</span
          >
        </p>
      </li>
    </ul>
    <p v-if="blocked" class="mt-3 text-sm text-amber-200" role="alert">
      처리 중인 작업을 복원해 진행 상태를 확인한 뒤 비워 주세요.
    </p>
    <p v-if="message" class="mt-3 text-sm text-amber-200" role="alert">
      {{ message }}
    </p>
    <label
      v-if="permanent && rows.length && !message && !blocked"
      class="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-[15px] leading-relaxed"
    >
      <input
        type="checkbox"
        v-model="approved"
        :disabled="pending"
        class="size-5 shrink-0 accent-rose-300"
      />
      목록을 확인했으며 삭제 후 복원할 수 없음을 이해했어요.
    </label>
    <div class="mt-5 flex flex-wrap justify-end gap-2">
      <button
        type="button"
        class="hype-secondary"
        :disabled="pending"
        @click="dialog?.close()"
      >
        {{ message || blocked || (!loading && !rows.length) ? '닫기' : '취소' }}
      </button>
      <button
        v-if="message && permanent"
        type="button"
        class="hype-secondary"
        :disabled="pending"
        @click="empty"
      >
        목록 다시 확인
      </button>
      <button
        v-else-if="!message && !blocked && rows.length"
        type="button"
        :disabled="!ready"
        @click="confirmAction"
        :class="
          permanent
            ? 'inline-flex min-h-11 items-center gap-2 rounded-full bg-rose-300 px-5 text-sm font-semibold text-zinc-950 hover:bg-rose-200 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-300'
            : 'hype-primary'
        "
      >
        <Trash2 :size="16" />
        {{
          pending
            ? '처리 중…'
            : permanent
              ? rows.length + '개 영구 삭제'
              : rows.length + '개 이동하기'
        }}
      </button>
    </div>
  </dialog>
</template>
