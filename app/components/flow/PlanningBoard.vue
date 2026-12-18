<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick, onUnmounted } from 'vue';
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  LoaderCircle,
  Music2,
  VolumeX
} from '@lucide/vue';
import type { Idea } from '#shared/types/idea';
import type { Selection } from '#shared/studio';
import {
  describeRoute,
  initialPlan,
  validatePlan,
  type PlanDraft
} from '#shared/plan';
import RevisePrompt from './RevisePrompt.vue';
import PlanStops from './PlanStops.vue';

const props = defineProps<{
  id: string;
  prompt: string;
  ideas: Idea[] | null;
  pending: boolean;
  error: string;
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
const picked = ref(-1),
  ready = ref(false),
  drafts = ref<PlanDraft[]>([]),
  heading = ref<HTMLElement>(),
  audio = ref<HTMLAudioElement>();
const cards = computed(
  () =>
    props.ideas?.map((idea, i) =>
      describeRoute(idea, drafts.value[i]?.route)
    ) ?? []
);
const choice = computed(() => cards.value[picked.value]);
const plan = computed({
  get: () => drafts.value[picked.value],
  set: (next) => {
    drafts.value[picked.value] = next;
  }
});
const sceneTimes = ['0–6초', '6–14초', '14–22초', '22–30초'];
const score = '/media/edit/travel.m4a';
const audioOptions = [
  {
    mode: 'INSTRUMENTAL',
    label: '여행 필름 연주곡',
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
  let saved: { picked: number; plans: PlanDraft[]; base: string } | null = null;
  try {
    const record = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (record?.base === signature.value && Array.isArray(record.plans))
      saved = record;
  } catch {}
  drafts.value = props.ideas.map((idea, i) =>
    saved ? validatePlan(idea, saved.plans[i]) : initialPlan(idea)
  );
  if (saved && Number.isInteger(saved.picked) && props.ideas[saved.picked])
    picked.value = saved.picked;
  ready.value = true;
}
onMounted(() => {
  restore();
  watch(() => props.ideas, restore);
  watch(
    [drafts, picked],
    () => {
      if (!ready.value) return;
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            base: signature.value,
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
  const stop = drafts.value[i]?.route[0] ?? idea.itinerary?.[0];
  const id = stop && idea.treatment?.photos[stop];
  return id ? apiBaseUrl + '/api/flows/place-photos/' + id : undefined;
}
async function pick(i: number) {
  if (props.pending) return;
  emit('clear');
  audio.value?.pause();
  picked.value = i;
  await nextTick();
  heading.value?.focus({ preventScroll: true });
  heading.value?.closest('main')?.scrollTo({ top: 0 });
}
function submit() {
  if (!choice.value || !plan.value || props.pending) return;
  audio.value?.pause();
  const saved = props.ideas?.[picked.value];
  if (!saved) return;
  const { title, kind, hook } = saved;
  emit('choose', {
    kind,
    title,
    hook,
    itinerary: [...plan.value.route],
    audioMode: plan.value.audio
  });
}
</script>
<template>
  <div class="mx-auto w-full max-w-[1160px] pb-4">
    <header
      class="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3"
    >
      <div class="min-w-0 flex-1 basis-60">
        <p class="text-sm font-semibold text-blue-200">30초 · 세로 9:16</p>
        <h1
          ref="heading"
          tabindex="-1"
          class="mt-2 text-[clamp(25px,2.3vw,34px)] leading-tight font-bold tracking-[-.05em] outline-none"
        >
          {{ choice ? '장소와 음악을 골라 주세요' : '어떤 시선으로 담을까요?' }}
        </h1>
        <p
          class="mt-2 line-clamp-3 text-[15px] leading-relaxed text-slate-300"
          :title="prompt"
        >
          {{ prompt }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <RevisePrompt :id="id" :prompt="prompt" :busy="pending || !ideas" />
        <NuxtLink to="/" class="hype-secondary"
          ><Plus :size="16" />새 주제</NuxtLink
        >
      </div>
    </header>
    <template v-if="!ideas">
      <div
        v-if="error"
        role="alert"
        class="grid justify-items-center gap-4 py-12"
      >
        <p>{{ error }}</p>
        <button class="hype-secondary" @click="emit('retry')">다시 시도</button>
      </div>
      <p
        v-else
        role="status"
        class="flex items-center justify-center gap-2 py-16 text-slate-300"
      >
        <LoaderCircle :size="18" class="motion-safe:animate-spin" />기획안 세
        가지를 준비하고 있어요.
      </p>
    </template>
    <template v-else-if="!choice || !plan">
      <section
        class="grid items-start gap-4 md:grid-cols-3 xl:gap-6"
        aria-label="기획안 비교"
      >
        <article
          v-for="(idea, i) in cards"
          :key="idea.kind"
          class="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#1c2231]"
        >
          <div
            class="relative grid aspect-[2.25] min-h-28 w-full overflow-hidden bg-slate-700"
          >
            <img
              v-if="cover(idea, i)"
              :src="cover(idea, i)"
              alt=""
              class="absolute inset-0 size-full object-cover"
            />
            <div
              v-else
              class="absolute inset-0 grid place-items-center px-4 text-center text-2xl font-semibold"
              :class="['bg-[#234571]', 'bg-[#155856]', 'bg-[#613757]'][i]"
            >
              {{ idea.treatment?.style ?? idea.title }}
            </div>
            <span
              class="absolute top-3 left-3 rounded-md bg-[#090e1c]/85 px-2.5 py-1.5 text-[13px] font-semibold"
              >0{{ i + 1 }} · {{ idea.treatment?.style ?? '기획안' }}</span
            >
          </div>
          <div class="flex flex-1 flex-col gap-2.5 p-4 lg:px-5">
            <div class="lg:min-h-[58px]">
              <p class="text-sm text-blue-200">{{ idea.topic }}</p>
              <h2
                class="mt-1.5 text-xl leading-tight font-bold tracking-[-.035em]"
              >
                {{ idea.title }}
              </h2>
            </div>
            <p class="text-[15px] leading-relaxed md:min-h-[73px]">
              <strong class="mb-1 block text-[13px] text-pink-200"
                >첫 3초</strong
              >{{ idea.hook }}
            </p>
            <p
              v-if="idea.treatment"
              class="text-sm leading-relaxed text-slate-300 md:min-h-[46px]"
            >
              {{ idea.treatment.transition }}
            </p>
            <ol
              v-if="idea.itinerary?.length"
              class="grid gap-0.5 border-t border-white/10 pt-2 text-sm"
            >
              <li
                v-for="(stop, n) in idea.itinerary"
                :key="n"
                class="flex items-baseline gap-2"
              >
                <span
                  class="w-12 shrink-0 text-xs text-slate-400 tabular-nums"
                  >{{
                    idea.itinerary?.length === 4 ? sceneTimes[n] : n + 1
                  }}</span><span>{{ stop }}</span>
              </li>
            </ol>
            <details
              v-if="idea.treatment || idea.lyrics"
              class="text-sm text-slate-300"
            >
              <summary class="py-2 text-slate-200">
                기획 의도와 문구 예시
              </summary>
              <p class="mb-2 leading-relaxed">{{ idea.treatment?.reason }}</p>
              <p
                v-for="(line, j) in idea.lyrics?.lines"
                :key="j"
                class="py-0.5"
              >
                {{ line }}
              </p>
            </details>
            <button
              type="button"
              class="hype-primary w-full"
              :aria-label="`${i + 1}안 선택`"
              @click="pick(i)"
              :disabled="!ready"
            >
              {{ i + 1 }}안 선택<ArrowRight :size="16" />
            </button>
          </div>
        </article>
      </section>
      <p
        v-if="ideas.some((item, i) => cover(item, i))"
        class="mt-4 text-sm text-slate-300"
      >
        사진 제공 · 한국관광공사, 공공누리 제1유형
      </p>
      <p v-else class="mt-4 text-sm text-slate-300">
        사진이 없는 장소는 이름을 담은 카드로 시작해요. 대본에서 장소를 바꾸고
        내 사진을 추가할 수 있어요.
      </p>
    </template>
    <div v-else class="grid gap-x-12 gap-y-5 lg:grid-cols-[1.25fr_1fr]">
      <div class="min-w-0">
        <button
          type="button"
          class="mb-2 inline-flex min-h-10 items-center gap-1.5 text-sm text-blue-200"
          :disabled="pending"
          @click="pick(-1)"
        >
          <ArrowLeft :size="16" />기획안 다시 비교
        </button>
        <p class="mb-2 text-2xl font-bold">{{ choice.title }}</p>
        <p class="mb-5 text-sm leading-relaxed text-slate-300">
          {{ choice.hook }}
        </p>
        <PlanStops
          v-if="drafts[picked]"
          v-model="drafts[picked]"
          :key="choice.kind"
          :idea="choice"
          :busy="pending"
        />
      </div>
      <div class="flex min-w-0 flex-col gap-4 lg:pt-14">
        <fieldset class="grid gap-2.5" :disabled="pending">
          <legend class="mb-3 text-lg font-bold">배경음악</legend>
          <label
            v-for="option in audioOptions"
            :key="option.mode"
            class="flex min-h-[74px] cursor-pointer items-center gap-3 rounded-xl border border-slate-600 px-4 py-3 has-checked:border-[#87b2ff] has-checked:bg-[#1b2d50]"
          >
            <input
              type="radio"
              name="score"
              v-model="plan.audio"
              :value="option.mode"
              :aria-label="option.label"
              class="size-4 accent-blue-500"
            />
            <component :is="option.icon" :size="18" />
            <span
              ><strong class="block text-[15px]">{{ option.label }}</strong
              ><span class="text-sm text-slate-300">{{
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
          aria-label="여행 필름 연주곡 미리듣기"
        />
        <p class="text-sm leading-relaxed text-slate-300">
          이 PC에서 사진과 문구로 대본을 준비해요. 편집기에서 사진을 교체하거나
          음악을 더한 뒤 영상을 만들 수 있어요.
        </p>
        <p v-if="error" role="alert" class="text-sm text-rose-200">
          {{ error }}
        </p>
        <button
          type="button"
          class="hype-primary min-h-12"
          :disabled="pending"
          @click="submit"
        >
          <LoaderCircle
            v-if="pending"
            class="motion-safe:animate-spin"
            :size="16"
          />{{ pending ? '대본 준비 중…' : '대본 편집 시작'
          }}<ArrowRight v-if="!pending" :size="17" />
        </button>
      </div>
    </div>
  </div>
</template>
