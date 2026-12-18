<script setup lang="ts">
import { ref, computed, nextTick, watch, onMounted, onUnmounted } from 'vue';
import {
  Search,
  Trash2,
  Ellipsis,
  Clapperboard,
  FilePenLine,
  Copy,
  Undo2,
  History,
  ChevronLeft,
  ChevronRight,
  X
} from '@lucide/vue';
import type { RecentFlow, RecentResult } from '#shared/types/recent';
import {
  studioEditorHref,
  studioUrl,
  studioPending,
  type StudioView
} from '#shared/studio';
import { useVisiblePolling } from '~/composables/useVisiblePolling';
const emit = defineEmits<{ changed: [] }>();
const props = defineProps<{ initial: RecentResult; initialTrash: boolean }>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const statusLabels: Record<NonNullable<StudioView['status']>, string> = {
  SCRIPT_PENDING: '대본 준비 중',
  SCRIPT_FAILED: '대본 확인',
  REVIEW: '대본 편집',
  VIDEO_PENDING: '영상 생성 중',
  VIDEO_FAILED: '다시 편집',
  VIDEO_UNCERTAIN: '상태 확인',
  COMPLETE: '영상 완성'
};
const target = (item: RecentFlow) =>
  item.status ? studioEditorHref(item.id) : '/flow/' + item.id;
const cover = (item: RecentFlow) =>
  item.coverCutIndex === null
    ? null
    : studioUrl(item.id, apiBaseUrl) + '/photos/' + item.coverCutIndex;
const trash = ref(props.initialTrash),
  search = ref(''),
  page = ref(1),
  term = ref('');
const data = ref(props.initial),
  pending = ref(false),
  loading = ref(false),
  message = ref(''),
  error = ref('');
const items = computed(() =>
  data.value.kind === 'ready' ? data.value.items : []
);
const dialog = ref<HTMLDialogElement>(),
  current = ref<RecentFlow>(),
  name = ref('');
const action = ref<'menu' | 'name' | 'copies' | 'delete' | 'restore'>('menu');
const title = computed(
  () =>
    ({
      menu: '작업 관리',
      name: '작업 이름 변경',
      copies: '사본 만들기',
      delete: '휴지통으로 이동',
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
    if (next.kind === 'ready' && !next.items.length && page.value > 1) {
      page.value--;
      void refresh();
    }
  } catch {
    if (turn === token && !quiet) data.value = { kind: 'error' };
  } finally {
    if (turn === token) loading.value = false;
  }
};
watch(search, (val) => {
  clearTimeout(timer);
  if (val.trim() === term.value) return;
  timer = setTimeout(() => {
    term.value = val.trim();
    page.value = 1;
    void refresh();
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
    items.value.some((i) => studioPending(i.status))
      ? page.value
      : null,
  {
    initialDelay: 3500,
    interval: 5000,
    async poll() {
      await refresh(true);
      return items.value.some((i) => studioPending(i.status));
    }
  }
);
function changeList() {
  trash.value = !trash.value;
  page.value = 1;
  message.value = '';
  void refresh();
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
  const deleting = kind === 'delete';
  pending.value = true;
  error.value = '';
  try {
    const response = await fetch(
      apiBaseUrl + '/api/flows/' + item.id + (deleting ? '' : '/' + kind),
      {
        method: deleting ? 'DELETE' : kind === 'copies' ? 'POST' : 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: deleting ? undefined : JSON.stringify({ name: name.value.trim() })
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
      delete: '휴지통으로 옮겼어요. 휴지통에서 복원할 수 있어요.',
      copies: '사본을 만들었어요.',
      name: '작업 이름을 바꿨어요.',
      restore: '최근 작업으로 복원했어요.'
    }[kind];
    if (!deleting) {
      clearTimeout(timer);
      page.value = 1;
      search.value = term.value = '';
      trash.value = false;
    }
    emit('changed');
    await refresh();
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
    class="mt-10 min-w-0 scroll-mt-4 pb-6 sm:mt-12"
  >
    <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <h2
          id="recent-hype-title"
          class="scroll-mt-4 text-[22px] font-bold tracking-tight text-slate-50 sm:text-[25px]"
        >
          {{ trash ? '휴지통' : '최근 작업' }}
        </h2>
        <span class="text-[13px] text-[#a4b3cd]">{{
          trash ? '삭제한 순서' : '수정한 순서'
        }}</span>
      </div>
      <div class="flex min-w-0 items-center gap-3 max-sm:w-full">
        <label
          class="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg bg-[#1d2537] px-3 text-slate-300 focus-within:ring-2 focus-within:ring-sky-300"
        >
          <Search :size="16" aria-hidden="true" /><input
            v-model="search"
            type="search"
            aria-label="작업 검색"
            placeholder="이름이나 주제 검색"
            maxlength="100"
            class="min-w-0 flex-1 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-400 focus-visible:outline-none"
          />
        </label>
        <button
          type="button"
          class="flex min-h-10 items-center gap-2 text-sm font-medium text-slate-300 hover:text-white"
          @click="changeList"
        >
          <History v-if="trash" :size="16" /><Trash2 v-else :size="16" />{{
            trash ? '최근 작업' : '휴지통'
          }}
        </button>
      </div>
    </div>
    <p v-if="message" class="mb-4 text-sm text-sky-200" role="status">
      {{ message }}
    </p>
    <p v-if="data.kind === 'error'" class="py-8 text-slate-300">
      작업을 불러오지 못했어요.
      <button class="hype-secondary" @click="refresh()">다시 시도</button>
    </p>
    <p
      v-else-if="!items.length"
      class="rounded-xl border border-dashed border-slate-600 py-9 text-center text-[15px] text-slate-300"
      role="status"
    >
      {{
        loading
          ? '불러오는 중…'
          : term
            ? '일치하는 작업이 없어요. 다른 단어를 입력해 보세요.'
            : trash
              ? '휴지통이 비어 있어요.'
              : '처음 만든 영상이 여기에 저장돼요.'
      }}
    </p>
    <ul
      v-else
      :aria-busy="loading"
      class="grid min-w-0 grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4"
    >
      <li
        v-for="(item, i) in items"
        :key="item.id"
        class="group relative min-w-0"
      >
        <component
          :is="trash ? 'button' : 'a'"
          :href="trash ? undefined : target(item)"
          class="block w-full min-w-0 rounded-xl text-left"
          @click="trash && manage(item, 'restore')"
        >
          <div
            class="relative isolate flex aspect-[16/9] items-center justify-center overflow-hidden rounded-xl bg-[#26324a]"
            :class="trash ? 'grayscale' : ''"
          >
            <Clapperboard class="text-[#94a9ce]" :size="36" />
            <img
              v-if="!trash && cover(item)"
              alt=""
              :src="cover(item)!"
              loading="lazy"
              class="absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105"
              @error="($event.currentTarget as HTMLImageElement).hidden = true"
            />
            <div
              v-if="!trash && !cover(item)"
              aria-hidden="true"
              class="absolute inset-0 flex items-center justify-center bg-[#253652] px-6 text-center text-base font-bold text-sky-100"
              :class="i % 2 ? 'bg-[#39335a]' : ''"
            >
              <span class="line-clamp-3">{{ item.title }}</span>
            </div>
            <span
              class="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-md bg-[#0b1123e8] px-2 py-1 text-xs font-medium text-white"
            >
              <span
                v-if="!trash"
                class="size-1.5 rounded-full"
                :class="
                  item.status === 'COMPLETE'
                    ? 'bg-teal-300'
                    : item.status?.includes('FAILED')
                      ? 'bg-amber-300'
                      : 'bg-blue-300'
                "
              />
              {{
                trash
                  ? '복원하기'
                  : item.status
                    ? statusLabels[item.status]
                    : '기획 중'
              }}</span
            >
          </div>
          <div
            class="mt-3 min-w-0 pr-8 text-[15px] font-semibold leading-snug text-slate-100 group-hover:text-sky-200 sm:text-[17px]"
          >
            <span class="line-clamp-2">{{ item.title }}</span>
          </div>
          <div
            class="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-slate-400 sm:text-[13px]"
          >
            <time :datetime="item.modifiedAt ?? undefined">{{
              modified(item)
            }}</time>
            <span v-if="names.has(item.title)" class="text-sky-200"
              >#{{ item.id.slice(0, 4) }}</span
            >
          </div>
        </component>
        <button
          v-if="!trash"
          type="button"
          class="absolute top-[auto] right-[-5px] bottom-3 grid size-9 place-items-center rounded-lg text-slate-300 hover:bg-white/10"
          :aria-label="item.title + ' 작업 관리'"
          @click="manage(item, 'menu')"
          aria-haspopup="dialog"
        >
          <Ellipsis :size="20" />
        </button>
      </li>
    </ul>
    <nav
      v-if="data.kind === 'ready' && (page > 1 || data.hasMore)"
      class="mt-6 flex items-center justify-center gap-4"
      aria-label="작업 페이지"
    >
      <button
        class="hype-secondary"
        :disabled="page === 1 || loading"
        @click="
          page--;
          refresh();
        "
      >
        <ChevronLeft :size="16" />이전</button
      >{{ page }}
      <button
        class="hype-secondary"
        :disabled="!data.hasMore || loading"
        @click="
          page++;
          refresh();
        "
      >
        다음<ChevronRight :size="16" />
      </button>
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
            <p class="mt-1 text-xs text-slate-300">
              {{ modified(current) }} · #{{ current.id.slice(0, 6) }}
            </p>
          </div>
        </div>
        <div v-if="action === 'menu'" class="grid gap-1">
          <button
            v-for="option in [
              ['name', '이름 변경', FilePenLine],
              ['copies', '복제', Copy],
              ['delete', '휴지통으로 이동', Trash2]
            ] as const"
            :key="option[0]"
            type="button"
            class="flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-white/10"
            :class="option[0] === 'delete' ? 'text-rose-300' : ''"
            @click="manage(current, option[0])"
          >
            <component :is="option[2]" :size="17" />{{ option[1] }}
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
          <p v-else-if="action === 'delete'" class="text-sm text-slate-300">
            작업 목록에서 사라집니다. 휴지통에서 복원할 수 있어요.
          </p>
          <p v-else class="text-sm text-slate-300">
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
              {{
                pending
                  ? '처리 중…'
                  : action === 'delete'
                    ? '이동하기'
                    : action === 'name'
                      ? '저장'
                      : title
              }}
            </button>
          </div>
        </template>
      </form>
    </dialog>
  </section>
</template>
