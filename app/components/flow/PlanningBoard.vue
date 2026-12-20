<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick, onUnmounted } from 'vue';
import { ArrowLeft, Plus, Music2, VolumeX } from '@lucide/vue';
import type { Idea } from '#shared/types/idea';
import type { Selection } from '#shared/studio';
import { isTopicError, directionError, type TopicNotice } from '#shared/prompt';
import {
  describeRoute,
  directedRoute,
  initialPlan,
  validatePlan,
  type PlanDraft
} from '#shared/plan';
import RevisePrompt from './RevisePrompt.vue';
import PlanDirection from './PlanDirection.vue';
import PlanStops from './PlanStops.vue';
import IdeaChooser from './IdeaChooser.vue';

const props = defineProps<{
  id: string;
  prompt: string;
  ideas: Idea[] | null;
  pending: boolean;
  error: string;
  savedNotice?: TopicNotice | null;
}>();
const emit = defineEmits<{
  choose: [selection: Selection];
  retry: [];
  clear: [];
}>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const key = 'hype-plans:1:' + props.id;
const direction = ref('');
const previewRoutes = computed(() =>
  drafts.value.map((draft, index) => {
    const idea = props.ideas?.[index];
    return idea ? directedRoute(draft, idea, direction.value) : draft.route;
  })
);
const picked = ref(-1),
  ready = ref(false),
  drafts = ref<PlanDraft[]>([]),
  heading = ref<HTMLElement>(),
  audio = ref<HTMLAudioElement>();
const cards = computed(
  () =>
    props.ideas?.map((idea, i) =>
      describeRoute(idea, previewRoutes.value[i])
    ) ?? []
);
const choice = computed(() => cards.value[picked.value]);
const noteExample = computed(() => {
  const stops = (props.ideas?.[picked.value] ?? props.ideas?.[0])?.itinerary;
  return stops && stops.length > 1
    ? `첫 장면은 ${stops[0]}, 마지막은 ${stops.at(-1)}`
    : '첫 장면은 넓게, 마지막은 천천히 줌인';
});
const missingPhotos = computed(() => [
  ...new Set(
    cards.value.flatMap((idea) =>
      (idea.itinerary ?? []).filter((stop) => !idea.treatment?.photos[stop])
    )
  )
]);
// Selecting a card previews its route. Persist the preview only if the user
// deliberately changes a stop or locks it. Clearing a note undoes its preview.
const plan = computed({
  get: () => {
    const draft = drafts.value[picked.value];
    return draft
      ? { ...draft, route: previewRoutes.value[picked.value] }
      : draft;
  },
  set: (next) => {
    drafts.value[picked.value] = {
      ...next,
      reviewedDirection: direction.value.trim()
    };
  }
});
const sceneTimes = ['0–6초', '6–14초', '14–22초', '22–30초'];
const score = '/media/edit/travel.m4a';
const audioOptions = [
  {
    mode: 'INSTRUMENTAL',
    label: '기본 연주곡',
    hint: '30초 · 96 BPM',
    icon: Music2
  },
  {
    mode: 'SILENT',
    label: '무음',
    hint: '내 음악은 편집기에서 추가',
    icon: VolumeX
  }
] as const;
const signature = computed(() =>
  JSON.stringify([props.prompt, props.ideas?.map((i) => i.title)])
);
function restore() {
  if (!props.ideas) return;
  let saved: {
    picked: number;
    plans: PlanDraft[];
    base: string;
    direction?: string;
  } | null = null;
  try {
    const record = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (record?.base === signature.value && Array.isArray(record.plans))
      saved = record;
  } catch {}
  direction.value =
    typeof saved?.direction === 'string' ? saved.direction.slice(0, 300) : '';
  drafts.value = props.ideas.map((idea, i) =>
    saved ? validatePlan(idea, saved.plans[i]) : initialPlan(idea)
  );
  if (saved && Number.isInteger(saved.picked) && props.ideas[saved.picked])
    picked.value = saved.picked;
  ready.value = true;
}
function scrollToTop() {
  heading.value?.closest('main')?.scrollTo({ top: 0, behavior: 'instant' });
}
onMounted(() => {
  restore();
  void nextTick(scrollToTop);
  watch(() => props.ideas, restore);
  watch(
    [drafts, picked, direction],
    () => {
      if (!ready.value) return;
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            base: signature.value,
            direction: direction.value,
            picked: picked.value,
            plans: drafts.value
          })
        );
      } catch {}
    },
    { deep: true, flush: 'sync' }
  );
});
onUnmounted(() => audio.value?.pause());
watch(
  () => plan.value?.audio,
  () => audio.value?.pause()
);
function cover(idea: Idea, i: number) {
  const stop = previewRoutes.value[i]?.[0] ?? idea.itinerary?.[0];
  const id = stop && idea.treatment?.photos[stop];
  return id ? apiBaseUrl + '/api/flows/place-photos/' + id : undefined;
}
async function pick(i: number) {
  if (props.pending) return;
  emit('clear');
  audio.value?.pause();
  picked.value = i;
  await nextTick();
  heading.value
    ?.querySelector<HTMLElement>('h1')
    ?.focus({ preventScroll: true });
  scrollToTop();
}
function submit() {
  if (!choice.value || !plan.value || props.pending || props.savedNotice)
    return;
  audio.value?.pause();
  const saved = props.ideas?.[picked.value];
  if (!saved) return;
  const { title, kind, hook } = saved;
  emit('choose', {
    kind,
    title,
    hook,
    ...(direction.value.trim() ? { direction: direction.value.trim() } : {}),
    itinerary: [...plan.value.route],
    audioMode: plan.value.audio
  });
}
</script>
<template>
  <div ref="heading" class="dark flex min-w-0 flex-1 flex-col">
    <div
      v-if="ideas && savedNotice"
      class="mx-auto my-3 max-w-2xl text-center text-sm leading-relaxed break-keep"
    >
      <p role="alert" class="text-amber-200">{{ savedNotice.error }}</p>
      <p class="my-2 text-slate-200">
        기존 기획안은 그대로 보관했어요. 주제를 수정하면 새 기획안을 받을 수
        있어요.
      </p>
      <RevisePrompt
        :id="id"
        :prompt="prompt"
        :busy="pending"
        :saved-notice="savedNotice"
        show-label
      />
    </div>
    <div
      v-if="!ideas && error"
      role="alert"
      class="grid justify-items-center gap-4 py-12"
    >
      <p>{{ error }}</p>
      <button
        v-if="!isTopicError(error)"
        class="hype-secondary"
        @click="emit('retry')"
      >
        다시 시도
      </button>
      <RevisePrompt
        v-else
        :id="id"
        :prompt="prompt"
        :busy="pending"
        :saved-notice="savedNotice"
        show-label
      />
    </div>
    <template v-else-if="!choice || !plan">
      <IdeaChooser
        :prompt="prompt"
        :ideas="ideas && ready ? cards : null"
        :picked="null"
        numbered
        @pick="pick(cards.indexOf($event))"
      >
        <template #topicAction>
          <RevisePrompt
            v-if="ideas && ready && !savedNotice"
            :id="id"
            :prompt="prompt"
            :busy="pending"
          />
        </template>
      </IdeaChooser>
      <details
        v-if="ideas && ready"
        class="mx-auto w-full max-w-[824px] text-sm text-zinc-300"
      >
        <summary class="mx-auto w-fit rounded-md px-2 py-2 hover:text-white">
          사진과 기획 의도, 문구 예시 비교
        </summary>
        <div class="mt-3 grid gap-4 md:grid-cols-3">
          <article
            v-for="(idea, i) in cards"
            :key="idea.kind"
            class="min-w-0 rounded-xl border border-white/10 bg-[#1c1c1e] p-4"
          >
            <img
              v-if="cover(idea, i)"
              :src="cover(idea, i)"
              loading="lazy"
              :alt="idea.itinerary?.[0]"
              class="mb-3 aspect-video w-full rounded-lg object-cover"
            />
            <h2 class="mb-2 font-semibold text-white">
              {{ i + 1 }}안 · {{ idea.title }}
            </h2>
            <p v-if="idea.treatment" class="leading-relaxed break-keep">
              {{ idea.treatment.reason }}
            </p>
            <ol
              v-if="idea.itinerary?.length"
              class="my-3 grid gap-1 border-y border-white/10 py-3"
            >
              <li
                v-for="(stop, n) in idea.itinerary"
                :key="n"
                class="flex gap-2"
              >
                <span
                  class="w-12 shrink-0 text-xs tabular-nums text-zinc-400"
                  >{{
                    idea.itinerary.length === 4 ? sceneTimes[n] : n + 1
                  }}</span
                >
                {{ stop }}
              </li>
            </ol>
            <p v-for="(line, j) in idea.lyrics?.lines" :key="j" class="py-0.5">
              {{ line }}
            </p>
          </article>
        </div>
        <p
          class="mt-3 text-xs text-zinc-400"
          v-if="ideas.some((item, i) => cover(item, i))"
        >
          사진 제공 · 한국관광공사, 공공누리 제1유형
        </p>
      </details>
      <p
        v-if="missingPhotos.length"
        class="mx-auto mt-2 max-w-[824px] text-center text-sm leading-relaxed break-keep wrap-anywhere text-zinc-300"
      >
        <template v-if="missingPhotos.length === 1"
          >‘{{ missingPhotos[0] }}’ 장면은 내장 사진이 없어 글자 카드로
          시작해요.</template
        >
        <template v-else
          >내장 사진이 없는 장소는 글자 카드로 시작해요.</template
        >
        대본에서 컷별로 내 사진을 올릴 수 있어요.
      </p>
    </template>
    <div v-else class="mx-auto w-full max-w-xl">
      <button
        type="button"
        class="mb-2 inline-flex min-h-9 items-center gap-2 text-sm text-white/70 hover:text-white disabled:opacity-40"
        :disabled="pending"
        @click="pick(-1)"
      >
        <ArrowLeft :size="16" />기획안 다시 비교
      </button>
      <p class="mb-1 text-sm text-white/65">
        {{ choice.title }} · 세로 9:16 · 30초
      </p>
      <h1
        tabindex="-1"
        class="mb-2 text-2xl font-semibold tracking-tight outline-none"
      >
        {{ choice.treatment?.placeholders ? '장면과' : '장소와' }} 음악을 골라
        주세요
      </h1>
      <PlanStops
        v-if="drafts[picked]"
        v-model="plan"
        :key="choice.kind"
        :idea="choice"
        :busy="pending"
      />
      <div class="mt-4 flex min-w-0 flex-col gap-3">
        <fieldset class="grid grid-cols-2 gap-3" :disabled="pending">
          <legend class="mb-2 text-lg font-bold">배경음악</legend>
          <label
            v-for="option in audioOptions"
            :key="option.mode"
            class="relative flex min-h-[70px] cursor-pointer items-center gap-3 rounded-xl bg-[#1c1c1e] p-3 text-sm text-white/80 ring-1 ring-white/10 ring-inset hover:ring-white/30 has-checked:text-white has-checked:ring-[#0091ff] has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-[#65b4ff]"
          >
            <input
              type="radio"
              name="score"
              v-model="drafts[picked].audio"
              :value="option.mode"
              :aria-label="option.label"
              class="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
            />
            <component
              :is="option.icon"
              class="shrink-0 max-[430px]:hidden"
              :size="18"
            />
            <span
              ><strong class="block font-medium break-keep">{{
                option.label
              }}</strong
              ><span class="mt-1 block text-xs break-keep text-white/65">{{
                option.hint
              }}</span></span
            >
          </label>
        </fieldset>
        <audio
          v-if="plan.audio === 'INSTRUMENTAL'"
          ref="audio"
          :src="score"
          controls
          preload="metadata"
          class="h-10 w-full"
          aria-label="기본 연주곡 미리듣기"
        />
        <p class="text-sm leading-relaxed break-keep text-zinc-300">
          {{
            plan.audio === 'INSTRUMENTAL'
              ? '사진으로 영상을 만들면 이 곡이 원본에 포함돼요. 편집기의 음악 트랙에는 나중에 추가한 곡만 표시돼요.'
              : '원본은 무음으로 만들어요. 나중에 편집기에서 음악을 추가할 수 있어요.'
          }}
        </p>
        <p
          v-if="error && error !== directionError"
          role="alert"
          class="text-sm text-rose-200"
        >
          {{ error }}
        </p>
        <div class="flex flex-wrap items-center justify-end gap-3">
          <p
            class="min-w-0 flex-1 basis-52 text-sm leading-relaxed break-keep text-white/70"
          >
            대본을 열고 사진과 문구를 고친 뒤 이 PC에서 영상을 만들 수 있어요.
          </p>
          <button
            type="button"
            class="hype-primary"
            :disabled="pending || !!savedNotice"
            @click="submit"
          >
            {{ pending ? '대본 준비 중…' : '대본 편집 시작' }}
          </button>
        </div>
      </div>
    </div>
    <div
      class="short:pt-2 mx-auto mt-auto flex w-full max-w-3xl items-start justify-center gap-2 pt-6"
    >
      <PlanDirection
        v-if="ideas && ready && !savedNotice"
        v-model="direction"
        class="flex-1"
        :example="noteExample"
        :disabled="pending"
        :invalid="error === directionError"
        @update:model-value="error === directionError && emit('clear')"
      />
      <NuxtLink
        to="/"
        class="mt-1.5 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-sm text-zinc-200 hover:bg-white/10 hover:text-white sm:px-3"
        ><Plus :size="16" />새 주제</NuxtLink
      >
    </div>
  </div>
</template>
