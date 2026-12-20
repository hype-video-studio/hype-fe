<script setup lang="ts">
import {
  ref,
  computed,
  nextTick,
  watch,
  onMounted,
  onUnmounted,
  resolveComponent
} from 'vue';
import {
  Search,
  Trash2,
  Ellipsis,
  FilePenLine,
  Copy,
  Undo2,
  History,
  Check,
  ListChecks,
  X
} from '@lucide/vue';
import type { RecentFlow, RecentResult } from '#shared/types/recent';
import {
  studioEditorHref,
  studioUrl,
  studioPending,
  type StudioView
} from '#shared/studio';
import HypeCardLogo from './HypeCardLogo.vue';
import TrashReview from './TrashReview.vue';
import { useVisiblePolling } from '~/composables/useVisiblePolling';
const NuxtLink = resolveComponent('NuxtLink');
const emit = defineEmits<{ changed: [] }>();
const props = withDefaults(
  defineProps<{
    initial: RecentResult;
    initialTrash: boolean;
    initialPage?: number;
  }>(),
  { initialPage: 1 }
);
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const statusLabels: Record<NonNullable<StudioView['status']>, string> = {
  SCRIPT_PENDING: '대본 준비 중',
  SCRIPT_FAILED: '대본 다시 시도',
  REVIEW: '대본 검토',
  VIDEO_PENDING: '영상 생성 중',
  VIDEO_FAILED: '영상 다시 시도',
  VIDEO_UNCERTAIN: '영상 확인 필요',
  COMPLETE: '영상 완성'
};
const target = (item: RecentFlow) =>
  item.status
    ? studioEditorHref(item.id)
    : '/flow/' + encodeURIComponent(item.id);
const cover = (item: RecentFlow) =>
  item.coverCutIndex === null
    ? null
    : studioUrl(item.id, apiBaseUrl) + '/photos/' + item.coverCutIndex;
const trash = ref(props.initialTrash),
  search = ref(''),
  page = ref(props.initialPage),
  term = ref('');
const data = ref(props.initial),
  pending = ref(false),
  loading = ref(false),
  message = ref(''),
  error = ref('');
function recentHref(number: number, showTrash = trash.value) {
  const query = [
    ...(number > 1 ? ['recentPage=' + number] : []),
    ...(showTrash ? ['trash=1'] : [])
  ];
  return (
    '/' + (query.length ? '?' + query.join('&') : '') + '#recent-hype-title'
  );
}
const items = computed(() =>
  data.value.kind === 'ready' ? data.value.items : []
);
const selectionMode = ref(false);
const selected = ref(new Map<string, RecentFlow>());
const review = ref<InstanceType<typeof TrashReview>>();
const selectable = computed(() =>
  items.value.filter(
    (item) => !studioPending(item.status) && item.status !== 'VIDEO_UNCERTAIN'
  )
);
const pageSelected = computed(
  () =>
    selectable.value.length > 0 &&
    selectable.value.every((item) => selected.value.has(item.id))
);
function canSelect(item: RecentFlow) {
  return !loading.value && selectable.value.some(({ id }) => id === item.id);
}
function toggleSelection(item: RecentFlow) {
  if (!canSelect(item)) return;
  if (selected.value.has(item.id)) selected.value.delete(item.id);
  else selected.value.set(item.id, item);
}
function togglePage() {
  const remove = pageSelected.value;
  for (const item of selectable.value) {
    if (remove) selected.value.delete(item.id);
    else selected.value.set(item.id, item);
  }
}
function stopSelecting() {
  selected.value.clear();
  selectionMode.value = false;
}
async function batchChanged(status?: string) {
  stopSelecting();
  if (status) {
    message.value = status;
    emit('changed');
    if (trash.value) clearSearch();
    if (page.value !== 1) {
      await navigateTo(recentHref(1), { replace: true });
      return;
    }
  }
  await refresh();
}
const dialog = ref<HTMLDialogElement>(),
  current = ref<RecentFlow>(),
  name = ref('');
const action = ref<'menu' | 'name' | 'copies' | 'restore'>('menu');
const title = computed(
  () =>
    ({
      menu: '작업 관리',
      name: '작업 이름 변경',
      copies: '사본 만들기',
      restore: '작업 복원'
    })[action.value]
);
const names = computed(
  () =>
    new Set(
      items.value
        .filter(
          (item, i, a) => a.findIndex((el) => el.title === item.title) !== i
        )
        .map((i) => i.title)
    )
);
const stamp = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});
function modified(item: RecentFlow) {
  return item.modifiedAt
    ? stamp.format(new Date(item.modifiedAt))
    : '시간 정보 없음';
}
let timer: ReturnType<typeof setTimeout>,
  token = 0;
let controller: AbortController | undefined;
const refresh = async (quiet = false) => {
  const turn = ++token;
  controller?.abort();
  controller = new AbortController();
  if (!quiet) loading.value = true;
  try {
    const next = await $fetch<RecentResult>('/api/recent', {
      query: { q: term.value, page: page.value, trash: trash.value },
      signal: controller.signal,
      retry: 0,
      cache: 'no-store'
    });
    if (turn !== token) return;
    if (next.kind === 'error') throw Error();
    data.value = next;
  } catch {
    if (turn === token && !quiet) data.value = { kind: 'error' };
  } finally {
    if (turn === token) loading.value = false;
  }
};
function clearSearch() {
  clearTimeout(timer);
  term.value = search.value = '';
}
watch(
  [() => props.initialPage, () => props.initialTrash],
  ([nextPage, nextTrash]) => {
    if (trash.value !== nextTrash) stopSelecting();
    page.value = nextPage;
    trash.value = nextTrash;
    void refresh();
  }
);
watch(search, (val) => {
  clearTimeout(timer);
  if (val.trim() === term.value) return;
  timer = setTimeout(() => {
    term.value = val.trim();
    if (page.value === 1) void refresh();
    else void navigateTo(recentHref(1), { replace: true });
  }, 220);
});
onUnmounted(() => {
  clearTimeout(timer);
  token++;
  controller?.abort();
});
useVisiblePolling(
  () =>
    !trash.value &&
    !loading.value &&
    (data.value.kind === 'error' ||
      items.value.some((i) => studioPending(i.status)))
      ? page.value
      : null,
  {
    initialDelay: 3500,
    interval: 5000,
    async poll() {
      await refresh(true);
      return (
        data.value.kind === 'error' ||
        items.value.some((i) => studioPending(i.status))
      );
    }
  }
);
function changeList() {
  message.value = '';
  void navigateTo(recentHref(1, !trash.value));
}
async function moveToTrash(item: RecentFlow) {
  if (!canSelect(item)) return;
  if (dialog.value?.open) {
    dialog.value.close();
    await nextTick();
  }
  review.value?.move([item]);
}
async function manage(item: RecentFlow, kind: typeof action.value) {
  current.value = item;
  action.value = kind;
  error.value = '';
  name.value =
    kind === 'copies'
      ? item.title.slice(0, 95) + ' 사본'
      : item.title.slice(0, 100);
  await nextTick();
  if (!dialog.value?.open) dialog.value?.showModal();
  dialog.value?.querySelector('input')?.select();
}
async function submit() {
  const item = current.value;
  const kind = action.value;
  if (pending.value || !item || kind === 'menu') return;
  pending.value = true;
  error.value = '';
  try {
    const response = await fetch(
      apiBaseUrl + '/api/flows/' + item.id + '/' + kind,
      {
        method: kind === 'copies' ? 'POST' : 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.value.trim() })
      }
    );
    if (response.status === 409)
      throw Error('처리 중인 작업이에요. 완료 후에 복제해 주세요.');
    if (!response.ok)
      throw Error(
        response.status === 401
          ? '로그인하고 다시 시도해 주세요.'
          : '작업을 변경하지 못했어요. 새로고침한 뒤 다시 시도해 주세요.'
      );
    dialog.value?.close();
    message.value = {
      copies: '사본을 만들었어요.',
      name: '작업 이름을 바꿨어요.',
      restore: '최근 작업으로 복원했어요.'
    }[kind];
    clearSearch();
    emit('changed');
    if (page.value !== 1 || trash.value)
      await navigateTo(recentHref(1, false), { replace: true });
    else await refresh();
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : '다시 시도해 주세요.';
  } finally {
    pending.value = false;
  }
}
onMounted(() => {
  if (location.hash === '#recent-hype-title' || props.initialTrash)
    document
      .getElementById('recent-hype-title')
      ?.scrollIntoView({ block: 'start' });
});
</script>
<template>
  <section
    aria-labelledby="recent-hype-title"
    class="mt-12 min-w-0 scroll-mt-4 pb-6 sm:pl-7"
  >
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 id="recent-hype-title" class="scroll-mt-4 text-2xl font-normal">
        {{ trash && data.kind !== 'login' ? '휴지통' : '최근 제작한 Hype' }}
      </h2>
      <div
        v-if="data.kind === 'ready'"
        class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 max-sm:w-full max-sm:justify-between"
      >
        <label
          class="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-[#1e2127] px-3 text-zinc-300 focus-within:ring-2 focus-within:ring-sky-300 max-sm:basis-full"
        >
          <Search :size="16" aria-hidden="true" /><input
            v-model="search"
            type="search"
            aria-label="작업 검색"
            placeholder="이름이나 주제 검색"
            maxlength="100"
            class="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-400 focus-visible:outline-none"
          />
        </label>
        <button
          v-if="trash"
          type="button"
          class="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-rose-200 hover:text-rose-100 disabled:text-zinc-500"
          :disabled="
            loading || data.kind !== 'ready' || (!items.length && !term)
          "
          aria-haspopup="dialog"
          @click="review?.empty()"
        >
          <Trash2 :size="16" />휴지통 비우기
        </button>
        <button
          v-else
          type="button"
          class="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-sky-200 hover:text-white disabled:text-zinc-500"
          :disabled="!selectionMode && (loading || !items.length)"
          :aria-pressed="selectionMode"
          @click="selectionMode ? stopSelecting() : (selectionMode = true)"
        >
          <ListChecks :size="17" />{{
            selectionMode ? '선택 취소' : '여러 개 선택'
          }}
        </button>
        <button
          type="button"
          class="flex min-h-10 items-center gap-2 text-sm font-medium text-zinc-300 hover:text-white"
          @click="changeList"
        >
          <History v-if="trash" :size="16" /><Trash2 v-else :size="16" />{{
            trash ? '최근 작업' : '휴지통'
          }}
        </button>
      </div>
    </div>
    <div
      v-if="selectionMode && data.kind === 'ready'"
      class="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-sky-300/25 bg-sky-300/5 px-4 py-2"
    >
      <p
        role="status"
        class="text-[15px] font-semibold text-sky-100 tabular-nums"
      >
        {{ selected.size }}개 선택
      </p>
      <button
        type="button"
        class="min-h-10 text-sm font-medium text-zinc-100 underline-offset-4 hover:underline disabled:opacity-50"
        :disabled="loading || !selectable.length"
        @click="togglePage"
      >
        {{ pageSelected ? '이 페이지 선택 해제' : '이 페이지 전체 선택' }}
      </button>
      <button
        v-if="selected.size"
        type="button"
        class="min-h-10 text-sm text-zinc-300 hover:text-white"
        @click="selected.clear()"
      >
        모두 해제
      </button>
      <button
        type="button"
        class="hype-secondary ml-auto"
        :disabled="loading || !selected.size"
        aria-haspopup="dialog"
        @click="review?.move(Array.from(selected.values()))"
      >
        <Trash2 :size="16" />선택한 작업 휴지통으로 이동
      </button>
      <p
        v-if="selectable.length !== items.length"
        class="basis-full pb-1 text-sm text-zinc-300"
      >
        진행 상태를 확인해야 하는 작업은 선택에서 제외돼요.
      </p>
    </div>
    <TrashReview
      ref="review"
      @changed="batchChanged"
      @refresh="batchChanged()"
    />
    <p v-if="message" class="mb-4 text-sm text-[#8bc7ff]" role="status">
      {{ message }}
    </p>
    <template v-if="data.kind !== 'ready' || !items.length">
      <div
        class="relative isolate flex h-[360px] w-80 max-w-full items-center justify-center overflow-hidden rounded-2xl bg-black p-6"
      >
        <HypeCardLogo />
        <p
          role="status"
          class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 via-black/40 to-transparent px-4 pt-6 pb-4 text-sm font-medium text-white"
        >
          {{
            loading
              ? '불러오는 중…'
              : data.kind === 'login'
                ? '로그인하면 최근 작업을 볼 수 있어요.'
                : data.kind === 'error'
                  ? '최근 작업을 불러오지 못했어요.'
                  : term
                    ? '일치하는 작업이 없어요. 다른 단어를 입력해 보세요.'
                    : page > 1
                      ? '이 페이지에는 작업이 없어요.'
                      : trash
                        ? '휴지통이 비어 있어요.'
                        : '아직 제작한 Hype가 없습니다.'
          }}
        </p>
      </div>
      <button
        v-if="data.kind === 'error'"
        type="button"
        class="mt-4 hype-secondary"
        @click="refresh()"
      >
        다시 시도
      </button>
      <NuxtLink
        v-else-if="data.kind === 'ready' && page > 1"
        :href="recentHref(1)"
        class="mt-4 inline-block text-sm text-white/75 underline underline-offset-4"
        >{{
          trash ? '휴지통 첫 페이지로 돌아가기' : '최근 작업으로 돌아가기'
        }}</NuxtLink
      >
    </template>
    <ul
      v-else
      :aria-busy="loading"
      class="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
    >
      <li v-for="item in items" :key="item.id" class="relative min-w-0">
        <component
          :is="trash || selectionMode ? 'button' : NuxtLink"
          :type="trash || selectionMode ? 'button' : undefined"
          :href="trash || selectionMode ? undefined : target(item)"
          :prefetch="trash || selectionMode ? undefined : false"
          :disabled="selectionMode && !canSelect(item)"
          :aria-pressed="selectionMode ? selected.has(item.id) : undefined"
          :aria-label="
            selectionMode
              ? item.title + ' #' + item.id.slice(0, 8) + ' 선택'
              : undefined
          "
          :title="item.title + ' · ' + modified(item)"
          class="group relative isolate flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl bg-black p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6] sm:p-6"
          :class="
            trash
              ? 'grayscale'
              : selectionMode
                ? selected.has(item.id)
                  ? 'ring-2 ring-sky-300 ring-offset-2 ring-offset-[#17171c]'
                  : 'disabled:opacity-45'
                : ''
          "
          @click="
            selectionMode
              ? toggleSelection(item)
              : trash && manage(item, 'restore')
          "
        >
          <HypeCardLogo />
          <img
            v-if="!trash && cover(item)"
            alt=""
            :src="cover(item)!"
            loading="lazy"
            class="absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105"
            @error="($event.currentTarget as HTMLImageElement).hidden = true"
          />
          <div
            class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/95 via-black/75 to-transparent px-3 pt-8 pb-3 text-white sm:px-4"
          >
            <span class="flex items-center gap-x-2 text-xs text-white/90">
              <span class="shrink-0">{{
                trash
                  ? '복원하기'
                  : item.status
                    ? statusLabels[item.status]
                    : '소재 선택'
              }}</span>
              <span v-if="names.has(item.title)" class="shrink-0 text-white"
                >#{{ item.id.slice(0, 4) }}</span
              >
              <time
                :datetime="item.modifiedAt ?? undefined"
                class="ml-auto hidden truncate text-right tabular-nums xl:inline"
                >{{ modified(item) }}</time
              >
            </span>
            <span
              class="mt-1 line-clamp-2 text-sm font-semibold break-keep wrap-anywhere"
              >{{ item.title }}</span
            >
          </div>
          <span
            v-if="selectionMode"
            aria-hidden="true"
            class="absolute top-3 right-3 grid size-7 place-items-center rounded-lg border-2"
            :class="
              selected.has(item.id)
                ? 'border-sky-200 bg-sky-200 text-zinc-950'
                : 'border-white bg-black/60'
            "
          >
            <Check v-if="selected.has(item.id)" :size="19" :stroke-width="3" />
          </span>
        </component>
        <div
          v-if="!trash && !selectionMode"
          class="absolute top-2 right-2 z-10 flex gap-1"
        >
          <button
            type="button"
            class="inline-grid size-10 place-items-center rounded-lg bg-black/70 text-white shadow-sm hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6]"
            :aria-label="
              item.title +
              (names.has(item.title) ? ' #' + item.id.slice(0, 4) : '') +
              ' 작업 관리'
            "
            @click="manage(item, 'menu')"
            aria-haspopup="dialog"
          >
            <Ellipsis :size="19" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="inline-grid size-10 place-items-center rounded-lg bg-black/70 text-white shadow-sm hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6] disabled:opacity-50"
            :aria-label="
              item.title +
              (names.has(item.title) ? ' #' + item.id.slice(0, 4) : '') +
              ' 휴지통으로 이동'
            "
            :disabled="!canSelect(item)"
            aria-haspopup="dialog"
            @click="moveToTrash(item)"
          >
            <Trash2 :size="17" aria-hidden="true" />
          </button>
        </div>
      </li>
    </ul>
    <nav
      v-if="data.kind === 'ready' && items.length && (page > 1 || data.hasMore)"
      class="mt-4 flex gap-4 text-sm text-white/75"
      :aria-label="trash ? '휴지통 페이지' : '최근 제작 목록 페이지'"
    >
      <NuxtLink
        v-if="page > 1"
        :href="recentHref(page - 1)"
        class="underline underline-offset-4"
      >
        더 최근 작업
      </NuxtLink>
      <NuxtLink
        v-if="data.hasMore"
        :href="recentHref(page + 1)"
        class="underline underline-offset-4"
      >
        이전 작업
      </NuxtLink>
    </nav>
    <dialog
      ref="dialog"
      class="fixed inset-0 m-auto w-[min(400px,92vw)] rounded-2xl border border-white/15 p-5"
      aria-labelledby="project-action"
      @cancel="pending && $event.preventDefault()"
    >
      <form v-if="current" @submit.prevent="submit">
        <div class="mb-5 flex items-center justify-between">
          <h2 id="project-action" class="text-lg font-bold">{{ title }}</h2>
          <button
            type="button"
            aria-label="닫기"
            class="grid size-9 place-items-center rounded-lg hover:bg-white/10"
            :disabled="pending"
            @click="dialog?.close()"
          >
            <X :size="18" />
          </button>
        </div>
        <div class="mb-4 flex items-center gap-3">
          <img
            v-if="!trash && cover(current)"
            alt=""
            :src="cover(current)!"
            class="h-16 w-20 rounded-lg object-cover"
          />
          <div>
            <p class="font-semibold">{{ current.title }}</p>
            <p class="mt-1 text-xs text-zinc-300">
              {{ modified(current) }} · #{{ current.id.slice(0, 6) }}
            </p>
          </div>
        </div>
        <div v-if="action === 'menu'" class="grid gap-1">
          <button
            v-for="option in [
              ['name', '이름 변경', FilePenLine],
              ['copies', '복제', Copy]
            ] as const"
            :key="option[0]"
            type="button"
            class="flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-white/10"
            @click="manage(current, option[0])"
          >
            <component :is="option[2]" :size="17" />{{ option[1] }}
          </button>
          <button
            type="button"
            class="flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm text-rose-300 hover:bg-white/10 disabled:opacity-50"
            :disabled="!canSelect(current)"
            aria-haspopup="dialog"
            @click="moveToTrash(current)"
          >
            <Trash2 :size="17" aria-hidden="true" />휴지통으로 이동
          </button>
        </div>
        <template v-else>
          <label
            v-if="action === 'name' || action === 'copies'"
            class="block text-sm"
            >작업 이름<input
              v-model="name"
              class="mt-2 block w-full rounded-lg border border-slate-500 bg-black/20 p-3 text-base"
              maxlength="100"
              required
          /></label>
          <p v-else class="text-sm text-zinc-300">
            이 작업을 최근 작업으로 되돌릴까요?
          </p>
          <p v-if="error" role="alert" class="mt-2 text-red-300">{{ error }}</p>
          <div class="mt-5 flex justify-end gap-2">
            <button
              type="button"
              :disabled="pending"
              class="hype-secondary"
              @click="dialog?.close()"
            >
              취소</button
            ><button
              type="submit"
              :disabled="
                pending ||
                ((action === 'name' || action === 'copies') && !name.trim())
              "
              class="hype-primary"
            >
              {{ pending ? '처리 중…' : action === 'name' ? '저장' : title }}
            </button>
          </div>
        </template>
      </form>
    </dialog>
  </section>
</template>
