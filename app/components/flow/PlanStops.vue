<script setup lang="ts">
import { ref, computed } from 'vue';
import { ArrowLeftRight, Undo2, Lock, LockOpen, X, Shuffle } from '@lucide/vue';
import type { Idea } from '#shared/types/idea';
import { exchangeStops, type PlanDraft } from '#shared/plan';
const props = defineProps<{ idea: Idea; busy: boolean }>();
const plan = defineModel<PlanDraft>({ required: true });
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const choices = computed(() => props.idea.treatment?.choices ?? []);
const available = computed(() =>
  choices.value.filter((p) => !plan.value.route.includes(p))
);
const before = ref<string[]>(),
  picking = ref(-1),
  picker = ref<HTMLDialogElement>(),
  status = ref('');
function photo(place: string) {
  const id = props.idea.treatment?.photos[place];
  return id ? apiBaseUrl + '/api/flows/place-photos/' + id : null;
}
function update(route: string[], message: string) {
  before.value = plan.value.route;
  plan.value = { ...plan.value, route };
  status.value = message;
}
function change(place: string) {
  const i = picking.value;
  if (
    i < 0 ||
    !available.value.includes(place) ||
    plan.value.locked[i] ||
    props.busy
  )
    return;
  update(
    plan.value.route.with(i, place),
    `${i + 1}번 장면을 ${place}(으)로 바꿨어요.`
  );
  picker.value?.close();
}
function shuffle() {
  const start =
    choices.value.indexOf(
      plan.value.route.find((_, i) => !plan.value.locked[i]) ?? ''
    ) + 1;
  const pool = [
    ...choices.value.slice(start),
    ...choices.value.slice(0, start)
  ];
  update(
    exchangeStops(plan.value, pool).route,
    '고정하지 않은 장면을 바꿨어요.'
  );
}
function undo() {
  if (!before.value) return;
  plan.value = { ...plan.value, route: before.value };
  before.value = undefined;
  status.value = '직전 장면으로 되돌렸어요.';
}
function toggle(i: number) {
  const locked = !plan.value.locked[i];
  plan.value = { ...plan.value, locked: plan.value.locked.with(i, locked) };
  before.value = undefined;
  status.value = `${i + 1}번 장면 ${locked ? '고정' : '고정 해제'}`;
}
</script>
<template>
  <section
    aria-labelledby="stops-title"
    v-if="plan.route.length"
    class="min-w-0"
  >
    <div class="mb-1 flex flex-wrap items-center justify-between gap-x-5">
      <h2 id="stops-title" class="text-lg font-bold">
        {{ idea.treatment?.sequence?.length ? '촬영 장소' : '장면 순서' }}
      </h2>
      <div class="flex items-center gap-3 text-sm">
        <button
          type="button"
          v-if="before"
          @click="undo"
          :disabled="busy"
          class="inline-flex min-h-10 items-center gap-1.5 text-[#8bc7ff]"
        >
          <Undo2 :size="15" />되돌리기
        </button>
        <button
          type="button"
          v-if="available.length"
          @click="shuffle"
          :disabled="busy || plan.locked.every(Boolean)"
          class="inline-flex min-h-10 items-center gap-1.5 text-[#8bc7ff] disabled:opacity-50"
        >
          <Shuffle :size="15" />고정 외 교체
        </button>
      </div>
    </div>
    <p
      v-if="idea.treatment?.sequence?.length"
      class="mb-2 text-sm text-slate-300"
    >
      장소 {{ plan.route.length }}곳을 서로 다른 구도로 나눠 4컷을 만들어요.
    </p>
    <ol class="grid gap-2">
      <li
        v-for="(stop, i) in plan.route"
        :key="i"
        class="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#1c1c1e] px-2 py-1.5 sm:gap-4"
      >
        <div
          class="relative grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-zinc-800 sm:w-28"
        >
          <img
            v-if="photo(stop)"
            :src="photo(stop)!"
            class="size-full object-cover"
            alt=""
          />
          <span v-else class="text-xs text-slate-200">글자 카드</span>
          <span
            class="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-xs font-semibold"
            >{{ i + 1 }}</span
          >
        </div>
        <div class="min-w-0 flex-1">
          <p
            v-if="plan.route.length === 4"
            class="text-xs text-zinc-300 tabular-nums"
          >
            {{ ['0–6초', '6–14초', '14–22초', '22–30초'][i] }}
          </p>
          <p class="mt-1 text-sm font-semibold sm:text-base">{{ stop }}</p>
          <p
            v-if="before && before[i] !== stop"
            class="mt-0.5 text-xs text-zinc-300"
          >
            이전 장면 <s>{{ before[i] }}</s>
          </p>
        </div>
        <div
          v-if="choices.length > plan.route.length"
          class="flex shrink-0 items-center"
        >
          <button
            type="button"
            :aria-label="`${i + 1}번 장면 고정`"
            :title="plan.locked[i] ? '고정 해제' : '이 장면 고정'"
            :aria-pressed="plan.locked[i]"
            :disabled="busy"
            @click="toggle(i)"
            class="grid size-10 place-items-center rounded-lg text-zinc-300 hover:bg-white/10 aria-pressed:bg-sky-400/15 aria-pressed:text-[#8bc7ff]"
          >
            <component :is="plan.locked[i] ? Lock : LockOpen" :size="17" />
          </button>
          <button
            type="button"
            :aria-label="`${i + 1}번 장면 교체`"
            :disabled="busy || plan.locked[i]"
            @click="
              picking = i;
              picker?.showModal();
            "
            class="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg px-1.5 text-sm text-[#8bc7ff] hover:bg-white/10 disabled:opacity-40"
          >
            <ArrowLeftRight :size="16" /><span class="hidden sm:inline"
              >교체</span
            >
          </button>
        </div>
      </li>
    </ol>
    <p aria-live="polite" class="sr-only">{{ status }}</p>
    <p class="mt-2 text-[13px] leading-relaxed text-zinc-300">
      {{
        plan.route.some((x) => !photo(x))
          ? '사진을 올리지 않으면 글자 카드가 영상에 그대로 나와요. 대본에서 ‘내 사진 올리기’로 바꿀 수 있어요.'
          : '사진 제공 · 한국관광공사, 공공누리 제1유형'
      }}
      <span v-if="!idea.treatment?.placeholders"
        >장면 순서는 실제 이동 경로와 다를 수 있어요.</span
      >
    </p>
    <dialog
      ref="picker"
      aria-labelledby="pick-place"
      class="fixed inset-0 m-auto max-h-[90dvh] w-[min(690px,94vw)] overflow-y-auto rounded-2xl border border-white/15 px-4 pb-5 sm:px-6"
    >
      <div
        class="sticky top-0 z-10 mb-2 flex items-center justify-between bg-[#202027] py-3"
      >
        <h3 id="pick-place" class="text-lg font-bold">
          {{ picking + 1 }}번 장면 교체
        </h3>
        <button
          type="button"
          class="grid size-10 place-items-center"
          @click="picker?.close()"
          aria-label="장면 목록 닫기"
        >
          <X :size="20" />
        </button>
      </div>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <button
          v-for="place in available"
          :key="place"
          type="button"
          class="flex min-h-12 flex-col justify-center overflow-hidden rounded-lg border border-white/15 text-left hover:border-blue-300"
          @click="change(place)"
        >
          <img
            v-if="photo(place)"
            alt=""
            :src="photo(place)!"
            class="aspect-[5/3] w-full object-cover"
          />
          <span class="p-2 text-sm font-medium">{{ place }}</span>
        </button>
      </div>
      <p
        v-if="available.some((x) => photo(x))"
        class="mt-3 text-xs text-zinc-300"
      >
        사진 제공 · 한국관광공사, 공공누리 제1유형
      </p>
    </dialog>
  </section>
</template>
