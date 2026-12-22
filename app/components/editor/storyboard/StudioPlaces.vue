<script setup lang="ts">
import { isTextCard } from '#shared/studio';
import { computed, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue';
import { Lock, LockOpen, Search, Shuffle, Undo2, X } from '@lucide/vue';
import { exchangeStops, type PlanDraft } from '#shared/plan';
import { withEditorPlaces, type PlaceOption } from '#shared/editor-places';
import type { Script } from '#shared/studio';

const props = defineProps<{
  url: string;
  script: Script;
  revision: string | null;
  busy: boolean;
  onSave: (script: Script, revision: string | null) => Promise<string | null>;
}>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const id = useId();
const modal = ref<HTMLDialogElement>();
const active = ref(0);
const plan = ref<PlanDraft>({ route: [], locked: [] });
const before = shallowRef<string[]>();
const openedRevision = ref<string | null>(null);
const query = ref('');
const term = computed(() => query.value.trim());
const choices = shallowRef<PlaceOption[]>([]);
const matches = shallowRef<PlaceOption[]>([]);
const known = ref(new Map<string, PlaceOption>());
const loading = ref(false);
const lookupError = ref('');
const error = ref('');
const saving = ref(false);
const locked = computed(() => plan.value.locked[active.value]);
const stale = computed(() => openedRevision.value !== props.revision);
const changed = computed(
  () =>
    plan.value.route.filter((name, i) => name !== props.script.cuts[i]?.place)
      .length
);
const current = computed(() => plan.value.route[active.value]);
const available = computed(() =>
  choices.value.filter((item) => !plan.value.route.includes(item.name))
);
const results = computed(() =>
  term.value
    ? matches.value.filter((item) => item.name !== current.value)
    : available.value
);
const direct = computed(
  () =>
    !!term.value &&
    term.value !== plan.value.route[active.value] &&
    !results.value.some((item) => item.name === term.value)
);
const staged = computed(
  () => current.value !== props.script.cuts[active.value]?.place
);
const disabled = computed(() => saving.value || props.busy || stale.value);
const action =
  'inline-flex min-h-9 items-center justify-center gap-1 rounded-lg px-1 text-[13px] text-system-blue-contrast sm:gap-1.5 sm:px-2 sm:text-sm hover:bg-white/10 disabled:opacity-40';
let pending: AbortController | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
function stopLookup() {
  clearTimeout(timer);
  pending?.abort();
  loading.value = false;
}
onBeforeUnmount(stopLookup);
function lookup(text: string) {
  stopLookup();
  matches.value = [];
  lookupError.value = '';
  if (!modal.value?.open || (!text && choices.value.length)) return;
  const request = new AbortController();
  pending = request;
  loading.value = true;
  timer = setTimeout(
    async () => {
      try {
        const response = await fetch(
          props.url + '/places?q=' + encodeURIComponent(text),
          {
            credentials: 'include',
            cache: 'no-store',
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)])
          }
        );
        if (!response.ok) throw Error();
        const items: PlaceOption[] = await response.json();
        if (request.signal.aborted) return;
        for (const item of items) known.value.set(item.name, item);
        if (text) matches.value = items;
        else choices.value = items;
      } catch {
        if (!request.signal.aborted)
          lookupError.value =
            '장소 목록을 불러오지 못했어요. 이름을 직접 입력할 수 있어요.';
      } finally {
        if (!request.signal.aborted) loading.value = false;
      }
    },
    text ? 200 : 0
  );
}
watch(term, lookup, { flush: 'sync' });
function open(index: number) {
  if (
    props.busy ||
    saving.value ||
    !props.revision ||
    !props.script.cuts[index]
  )
    return;
  openedRevision.value = props.revision;
  plan.value = {
    route: props.script.cuts.map((c) => c.place),
    locked: props.script.cuts.map(() => false)
  };
  before.value = undefined;
  query.value = '';
  active.value = index;
  error.value = '';
  modal.value?.showModal();
  lookup('');
}
defineExpose({ open });
function select(index: number) {
  active.value = index;
  query.value = '';
}
function update(route: string[]) {
  before.value = plan.value.route;
  plan.value = { ...plan.value, route };
  query.value = '';
  error.value = '';
}
function change(name: string) {
  if (disabled.value || locked.value || !name || name === current.value) return;
  update(plan.value.route.with(active.value, name));
}
function shuffle() {
  if (disabled.value || !available.value.length) return;
  update(
    exchangeStops(
      plan.value,
      choices.value.map((item) => item.name)
    ).route
  );
}
function undo() {
  if (!before.value || disabled.value) return;
  plan.value.route = before.value;
  before.value = undefined;
  query.value = '';
  error.value = '';
}
function artwork(name: string, i: number) {
  const cut = props.script.cuts[i];
  if (cut?.photo?.origin === 'UPLOAD') return '내 사진 유지';
  if (name === cut?.place && cut.photo)
    return isTextCard(cut.photo.url) ? '기존 글자 카드' : '현재 사진';
  if (
    known.value.get(name)?.photoId &&
    !plan.value.route.slice(0, i).includes(name)
  )
    return '등록 사진 있음';
  return known.value.has(name) ? '저장 후 사진 검색' : '저장 후 등록 여부 확인';
}
async function save() {
  if (!changed.value || disabled.value || term.value) return;
  saving.value = true;
  error.value = '';
  try {
    const message = await props.onSave(
      withEditorPlaces(props.script, plan.value.route),
      openedRevision.value
    );
    if (message) error.value = message;
    else modal.value?.close();
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <dialog
    ref="modal"
    :aria-labelledby="id"
    class="fixed inset-0 m-auto max-h-[92dvh] w-[min(680px,94vw)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#202027] text-slate-100 open:flex backdrop:bg-black/70"
    @cancel="saving && $event.preventDefault()"
    @close="stopLookup"
  >
    <header
      class="flex shrink-0 items-center justify-between px-4 pt-3 sm:px-5"
    >
      <h2 :id="id" class="text-lg font-semibold">
        {{ active + 1 }}번 장면 교체
      </h2>
      <button
        type="button"
        aria-label="장소 편집 닫기"
        :disabled="saving"
        class="grid size-9 place-items-center rounded-full hover:bg-white/10"
        @click="modal?.close()"
      >
        <X :size="19" />
      </button>
    </header>
    <div
      class="min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 pb-4 sm:px-5"
    >
      <ol aria-label="컷별 장소" class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <li v-for="(name, i) in plan.route" :key="i" class="min-w-0">
          <button
            type="button"
            :aria-pressed="active === i"
            :disabled="saving"
            class="w-full rounded-lg border border-white/15 bg-black/20 px-2.5 py-2 text-left hover:border-white/40 aria-pressed:border-system-blue aria-pressed:bg-system-blue/10"
            @click="select(i)"
          >
            <span class="flex items-center gap-1 text-xs text-slate-300"
              >{{ i + 1 }}컷
              <Lock v-if="plan.locked[i]" :size="12" aria-label="고정" />
              <span
                v-if="name !== script.cuts[i]?.place"
                class="text-system-blue-contrast"
                >변경</span
              >
            </span>
            <span
              class="mt-1 block truncate text-sm font-semibold"
              :title="name"
              >{{ name }}</span
            >
          </button>
        </li>
      </ol>
      <div class="my-1 flex flex-wrap items-center gap-0.5 sm:gap-1">
        <button
          type="button"
          v-if="available.length || locked"
          :class="action"
          :disabled="disabled"
          :aria-pressed="!!locked"
          @click="
            query = '';
            plan.locked[active] = !locked;
            before = undefined;
          "
        >
          <component :is="locked ? Lock : LockOpen" :size="15" />{{
            locked ? '고정 해제' : '이 컷 고정'
          }}
        </button>
        <button
          v-if="available.length"
          type="button"
          :class="action"
          :disabled="disabled || plan.locked.every(Boolean)"
          @click="shuffle"
        >
          <Shuffle :size="15" />고정 외 교체
        </button>
        <button
          v-if="before"
          type="button"
          :class="action + ' ml-auto'"
          :disabled="disabled"
          @click="undo"
        >
          <Undo2 :size="15" />되돌리기
        </button>
      </div>
      <p v-if="locked" class="py-5 text-center text-sm text-slate-300">
        이 컷의 장소를 바꾸려면 고정을 해제하세요.
      </p>
      <template v-else>
        <div
          class="flex items-center gap-2 rounded-xl border border-white/25 bg-black/25 px-3 focus-within:border-system-blue"
        >
          <Search :size="17" class="shrink-0 text-slate-300" />
          <input
            v-model="query"
            aria-label="장소 검색 또는 직접 입력"
            :disabled="disabled"
            maxlength="100"
            autocomplete="off"
            placeholder="장소 검색 또는 직접 입력"
            class="min-h-11 min-w-0 flex-1 text-base placeholder:text-slate-400 focus-visible:outline-none!"
            @keydown.enter.prevent="!$event.isComposing && change(term)"
          />
          <button
            v-if="query"
            type="button"
            class="grid size-8 place-items-center"
            aria-label="검색어 지우기"
            @click="query = ''"
          >
            <X :size="16" />
          </button>
        </div>
        <button
          v-if="direct"
          type="button"
          :disabled="disabled"
          class="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-lg bg-system-blue/10 px-3 py-2 text-left text-sm text-system-blue-contrast hover:bg-system-blue/20"
          @click="change(term)"
        >
          <span class="min-w-0 break-words">‘{{ term }}’</span
          ><span class="shrink-0 font-semibold">직접 사용</span>
        </button>
        <p v-if="loading" role="status" class="mt-3 text-sm text-slate-300">
          장소 찾는 중…
        </p>
        <p
          v-else-if="lookupError"
          role="status"
          class="mt-3 text-sm text-amber-200"
        >
          {{ lookupError }}
        </p>
        <p
          v-else-if="!results.length"
          role="status"
          class="mt-3 text-sm text-slate-300"
        >
          {{
            term === current
              ? '현재 선택한 장소예요.'
              : term
                ? '검색 결과가 없어요. 입력한 이름을 그대로 쓸 수 있어요.'
                : '원하는 장소를 검색하거나 직접 입력해 주세요.'
          }}
        </p>
        <div v-else>
          <p class="mt-3 mb-2 text-sm font-medium text-slate-300">
            {{ term ? '검색 결과' : '추천 장소' }}
          </p>
          <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <button
              v-for="item in results"
              :key="item.name"
              type="button"
              :disabled="disabled"
              class="flex min-h-14 flex-col overflow-hidden rounded-lg border border-white/15 bg-black/15 text-left hover:border-system-blue focus-visible:outline-system-blue"
              @click="change(item.name)"
            >
              <img
                v-if="item.photoId"
                :src="apiBaseUrl + '/api/flows/place-photos/' + item.photoId"
                alt=""
                loading="lazy"
                class="aspect-[2/1] w-full object-cover"
              />
              <span class="flex w-full flex-1 flex-col gap-1 p-2.5">
                <span class="text-sm font-medium break-keep wrap-anywhere">{{
                  item.name
                }}</span>
                <span class="text-xs text-slate-300"
                  >{{ item.area ? item.area + ' · ' : ''
                  }}{{ artwork(item.name, active) }}</span
                >
              </span>
            </button>
          </div>
          <p
            v-if="results.some((item) => item.photoId)"
            class="mt-3 text-xs text-slate-400"
          >
            사진 제공 · 한국관광공사, 공공누리 제1유형
          </p>
        </div>
      </template>
    </div>
    <footer class="shrink-0 border-t border-white/10 px-4 py-3 sm:px-5">
      <p
        v-if="stale && !saving"
        role="alert"
        class="mb-2 text-sm text-amber-200"
      >
        대본이 바뀌었어요. 창을 닫고 최신 장소를 확인해 주세요.
      </p>
      <p v-else-if="error" role="alert" class="mb-2 text-sm text-rose-200">
        {{ error }}
      </p>
      <p
        v-else-if="staged"
        role="status"
        class="mb-2 text-sm wrap-anywhere text-system-blue"
      >
        {{ active + 1 }}컷 · {{ current }} · {{ artwork(current, active) }}
      </p>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <p
          class="w-full text-xs leading-relaxed break-keep text-slate-300 sm:min-w-0 sm:flex-1"
        >
          저장하면 대본의 시간대에 맞는 실제 사진을 찾아요. 등록 장소에 맞는
          사진이 없으면 OpenAI로 이미지를 만들며 비용이 들 수 있어요. 미등록
          장소는 직접 사진을 올려 주세요.
        </p>
        <button
          type="button"
          :disabled="saving"
          class="min-h-10 rounded-lg px-3 text-sm hover:bg-white/10"
          @click="modal?.close()"
        >
          취소
        </button>
        <button
          type="button"
          class="hype-primary"
          :disabled="!changed || disabled || !!term"
          @click="save"
        >
          {{ saving ? '저장 중…' : '변경 저장' }}
        </button>
      </div>
    </footer>
  </dialog>
</template>
