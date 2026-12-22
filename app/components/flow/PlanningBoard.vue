<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { Plus } from '@lucide/vue';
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
import IdeaChooser from './IdeaChooser.vue';

const props = defineProps<{
  id: string;
  prompt: string;
  ideas: Idea[] | null;
  pending: boolean;
  adding: boolean;
  error: string;
  savedNotice?: TopicNotice | null;
}>();
const emit = defineEmits<{
  choose: [selection: Omit<Selection, 'audioMode'>, card: Idea];
  more: [];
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
const ready = ref(false),
  drafts = ref<PlanDraft[]>([]),
  heading = ref<HTMLElement>(),
  alert = ref<HTMLElement>();
watch(
  () => props.error,
  () => alert.value?.scrollIntoView({ block: 'nearest' }),
  { flush: 'post' }
);
const cards = computed(
  () =>
    props.ideas?.map((idea, i) =>
      describeRoute(idea, previewRoutes.value[i])
    ) ?? []
);
const noteExample = computed(() => {
  const stops = props.ideas?.[0]?.itinerary;
  return stops && stops.length > 1
    ? `첫 장면은 ${stops[0]}, 마지막은 ${stops.at(-1)}`
    : '첫 장면은 넓게, 마지막은 천천히 줌인';
});
const needsPhotoLookup = computed(() =>
  cards.value.some(
    (idea) =>
      (idea.itinerary ?? []).some((stop) => !idea.treatment?.photos[stop]) ||
      (idea.treatment?.sequence?.length ?? 0) > (idea.itinerary?.length ?? 0)
  )
);
const sceneTimes = ['0–6초', '6–14초', '14–22초', '22–30초'];
const signature = computed(() =>
  JSON.stringify([props.prompt, props.ideas?.slice(0, 3).map((i) => i.title)])
);
function restore() {
  if (!props.ideas) return;
  let saved: {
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
  ready.value = true;
}
function scrollToTop() {
  heading.value?.closest('main')?.scrollTo({ top: 0, behavior: 'instant' });
}
onMounted(() => {
  restore();
  void nextTick(scrollToTop);
  watch(
    () => props.ideas,
    (next, previous) => {
      if (
        previous &&
        next &&
        next.length > previous.length &&
        previous.every(
          (idea, i) =>
            idea.title === next[i]?.title && idea.hook === next[i]?.hook
        )
      ) {
        drafts.value = [
          ...drafts.value,
          ...next.slice(previous.length).map(initialPlan)
        ];
        return;
      }
      restore();
    }
  );
  watch(
    [drafts, direction],
    () => {
      if (!ready.value) return;
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            base: signature.value,
            direction: direction.value,
            plans: drafts.value
          })
        );
      } catch {}
    },
    { deep: true, flush: 'sync', immediate: true }
  );
});
function cover(idea: Idea, i: number) {
  const stop = previewRoutes.value[i]?.[0] ?? idea.itinerary?.[0];
  const id = stop && idea.treatment?.photos[stop];
  return id ? apiBaseUrl + '/api/flows/place-photos/' + id : undefined;
}
function pick(idea: Idea) {
  if (!ready.value || props.pending || props.adding || props.savedNotice)
    return;
  const index = cards.value.indexOf(idea);
  const saved = props.ideas?.[index];
  if (!saved) return;
  emit('clear');
  // Identify the original card even when a direction changes the route preview.
  const { title, id: ideaId, hook } = saved;
  emit(
    'choose',
    {
      ideaId,
      title,
      hook,
      ...(direction.value.trim() ? { direction: direction.value.trim() } : {}),
      itinerary: [...previewRoutes.value[index]]
    },
    idea
  );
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
        :busy="pending || adding"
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
        :busy="pending || adding"
        :saved-notice="savedNotice"
        show-label
      />
    </div>
    <template v-else>
      <IdeaChooser
        :prompt="prompt"
        :ideas="ideas && ready ? cards : null"
        :picked="null"
        numbered
        :disabled="pending || !!savedNotice"
        :recommend="!savedNotice"
        :adding="adding"
        @more="emit('more')"
        @pick="pick"
      >
        <template #topicAction>
          <RevisePrompt
            v-if="ideas && ready && !savedNotice"
            :id="id"
            :prompt="prompt"
            :busy="pending || adding"
          />
        </template>
      </IdeaChooser>
      <details
        v-if="ideas && ready"
        class="mx-auto w-full max-w-[1480px] text-sm text-zinc-300"
      >
        <summary class="mx-auto w-fit rounded-md px-2 py-2 hover:text-white">
          사진과 기획 의도, 문구 예시 비교
        </summary>
        <div class="mt-3 grid gap-4 sm:grid-cols-2 min-[1140px]:grid-cols-4">
          <article
            v-for="(idea, i) in cards"
            :key="i"
            class="min-w-0 rounded-xl border border-white/10 bg-[#1c1c1e] p-4 wrap-anywhere"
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
            <div class="space-y-2 leading-relaxed break-keep">
              <p v-if="idea.treatment">{{ idea.treatment.reason }}</p>
              <p>
                <span class="block font-medium text-slate-100"
                  >첫 3초<template v-if="idea.treatment">
                    · {{ idea.treatment.style }}</template
                  ></span
                >
                {{ idea.hook }}
              </p>
              <p v-if="idea.treatment?.transition">
                <span class="block font-medium text-slate-100">장면 전환</span>
                {{ idea.treatment.transition }}
              </p>
            </div>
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
        v-if="needsPhotoLookup"
        class="mx-auto mt-2 max-w-[824px] text-center text-sm leading-relaxed break-keep wrap-anywhere text-zinc-300"
      >
        저장된 사진이 없으면 실제 장소 사진을 검색해요. 사용할 사진을 찾지 못한
        컷만 OpenAI로 이미지를 생성하며 API 비용이 발생할 수 있어요.
      </p>
      <p
        v-if="pending"
        role="status"
        class="mt-2 text-center text-sm text-system-blue"
      >
        편집기를 여는 중이에요.
      </p>
      <p
        v-else-if="ideas && error && !savedNotice && error !== directionError"
        ref="alert"
        role="alert"
        class="mx-auto mt-2 max-w-xl text-center text-sm break-keep text-rose-200"
      >
        {{ error }}
      </p>
    </template>
    <div
      class="short:pt-2 mx-auto mt-auto flex w-full max-w-[940px] items-start justify-center gap-2 pt-6"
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
