<script setup lang="ts">
import {
  computed,
  ref,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount
} from 'vue';
import { ArrowUp, Check, ArrowRight } from '@lucide/vue';
import type { Idea } from '#shared/types/idea';
import type {
  PlanningStep,
  PlanningThread,
  PlanningTurn
} from '#shared/planningThread';
import {
  readPlanningStream,
  PlanningFailure
} from '~/utils/flow/planningStream';
import WorkLog from './WorkLog.vue';

const props = defineProps<{
  id: string;
  prompt: string;
  thread: PlanningThread | null;
  ideas?: Idea[] | null;
  selected: Idea | null;
  disabled: boolean;
  compact?: boolean;
}>();
const emit = defineEmits<{ pick: [idea: Idea]; updated: [prompt: string] }>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const turns = ref<PlanningTurn[]>(
  props.thread?.turns ??
    (props.ideas
      ? [{ message: props.prompt, steps: [], ideas: props.ideas, elapsedMs: 0 }]
      : [])
);
const draft = ref('');
const steps = ref<PlanningStep[]>([]);
const pending = ref(false);
const failure = ref('');
const incomplete = ref(!!props.thread?.pending);
const retrying = ref(false);
const sent = ref('');
const history = ref<HTMLElement>();
const footer = ref<HTMLElement>();
const footerHeight = ref(0);

const reply = ref('');
const controller = new AbortController();
const limit = 2000;
const active = computed(() =>
  turns.value.findLast((turn) => turn.ideas.length > 0)
);
// Saved plans may predate keywords. Prefer a distinctive landmark or title word.
const labels = computed(() =>
  turns.value.map(({ ideas }) => {
    const candidates = ideas.map((card) =>
      [
        card.keyword,
        ...(card.itinerary ?? []).map((place) => place.replace(/\s/g, '')),
        ...(card.title.match(/[가-힣A-Za-z0-9]+/g) ?? []).map((word) =>
          word.replace(/(?<=[가-힣]{2})(의|에서|으로|을|를)$/u, '')
        )
      ].filter(
        (word): word is string =>
          !!word && /^(?=.*[가-힣A-Za-z])[가-힣A-Za-z0-9]{1,8}$/.test(word)
      )
    );
    const used = new Set<string>();
    return candidates.map((words, i) => {
      const keyword = ideas[i].keyword;
      if (keyword && words.includes(keyword) && !used.has(keyword)) {
        used.add(keyword);
        return keyword;
      }
      const distinct = words.find((word) =>
        candidates.every((other, j) => i === j || !other.includes(word))
      );
      const label = distinct ?? words.find((word) => !used.has(word));
      if (label) used.add(label);
      return label;
    });
  })
);
const following = ref(turns.value.length !== 1);
const composer = ref<HTMLTextAreaElement>();
function track() {
  const panel = history.value;
  if (panel && !props.selected)
    following.value =
      panel.scrollHeight - panel.scrollTop - panel.clientHeight < 96;
}
async function follow(force = false) {
  if (force) following.value = true;
  await nextTick();
  const panel = history.value;
  if (panel && following.value && !props.selected)
    panel.scrollTop = panel.scrollHeight;
}
// Keep the last message clear of the overlay as the composer grows or wraps.
watch(
  footer,
  (element, _previous, onCleanup) => {
    if (!element) return;
    const resize = () => {
      footerHeight.value = element.offsetHeight;
      void follow();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    onCleanup(() => observer.disconnect());
    resize();
  },
  { flush: 'post' }
);
onMounted(() => {
  if (!turns.value.length && !props.selected && !props.compact)
    void generate('');
  else if (!following.value) void nextTick(track);
});
onBeforeUnmount(() => controller.abort());
function explain(error: unknown) {
  if (error instanceof PlanningFailure) {
    if (error.message) return error.message;
    switch (error.status) {
      case 401:
      case 403:
        return '로그인 상태를 확인하고 다시 시도해 주세요.';
      case 409:
        return '다른 창에서 작업이 변경됐어요. 새로고침해 주세요.';
      case 429:
        return '오늘 대화 요청 한도를 모두 사용했어요. 한국 시간 오전 9시부터 다시 받을 수 있어요.';
      case 503:
        return 'AI 서비스에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
    }
  }
  return '답변을 받지 못했어요. 저장된 작업은 그대로 남아 있어요.';
}
function retryPitches() {
  const last = turns.value.at(-1);
  if (last && incomplete.value) void generate(last.message, true);
}
async function generate(message: string, retry = false) {
  if (pending.value || props.disabled || props.selected) return;
  reply.value = '';
  retrying.value = retry;
  sent.value = message;
  steps.value = [];
  pending.value = true;
  failure.value = '';
  if (!retry) draft.value = '';
  void follow(true);
  try {
    while (!controller.signal.aborted) {
      try {
        const response = await fetch(
          apiBaseUrl +
            '/api/flows/' +
            encodeURIComponent(props.id) +
            '/ideas?stream=true',
          {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'text/event-stream'
            },
            body: JSON.stringify({
              previous: props.prompt,
              message,
              count: turns.value.length - (retry ? 1 : 0)
            }),
            signal: controller.signal
          }
        );
        const thread = await readPlanningStream(response, (step) => {
          if (step.kind === 'delta') reply.value += step.label;
          else steps.value.push(step);
          void follow();
        });
        incomplete.value = !!thread.pending;
        turns.value = thread.turns;
        if (thread.topic) emit('updated', thread.topic);
        break;
      } catch (error) {
        if (!(error instanceof PlanningFailure) || error.status !== 202)
          throw error;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  } catch (error) {
    if (controller.signal.aborted) return;
    failure.value = explain(error);
    if (!retry) draft.value = message;
  } finally {
    pending.value = false;
    void follow();
    if (
      message &&
      !controller.signal.aborted &&
      document.activeElement === document.body
    ) {
      await nextTick();
      composer.value?.focus({ preventScroll: true });
    }
  }
}
function submit() {
  const text = draft.value.trim();
  if (!text || text.length > limit) return;
  void generate(text);
}
function keydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    submit();
  }
}
</script>
<template>
  <div
    class="w-full text-zinc-100"
    :class="[
      compact ? 'text-sm leading-relaxed' : 'text-base leading-7',
      { 'absolute inset-0': !selected }
    ]"
  >
    <div
      ref="history"
      role="region"
      aria-label="대화 내역"
      :class="{
        'h-full overflow-y-auto overscroll-y-contain px-4 pt-6 [scrollbar-width:thin] sm:px-5 sm:pt-10':
          !selected
      }"
      :style="
        !selected
          ? {
              paddingBottom: footerHeight + 'px',
              scrollPaddingBottom: footerHeight + 'px'
            }
          : undefined
      "
      @scroll.passive="track"
    >
      <div class="mx-auto flex max-w-3xl flex-col gap-8">
        <h1 class="sr-only absolute">영상 기획 대화</h1>
        <p
          v-if="selected && !turns.length && prompt"
          class="ml-auto w-fit max-w-[86%] rounded-3xl bg-[#193f76] px-5 py-3 whitespace-pre-wrap wrap-anywhere text-white"
        >
          {{ prompt }}
        </p>
        <article v-for="(turn, index) in turns" :key="index" class="space-y-6">
          <p
            class="ml-auto w-fit max-w-[86%] rounded-3xl bg-[#193f76] px-5 py-3 whitespace-pre-wrap wrap-anywhere text-white"
          >
            {{ turn.message }}
          </p>
          <p v-if="turn.answer" class="whitespace-pre-wrap wrap-anywhere">
            {{ turn.answer }}
          </p>
          <WorkLog
            v-if="turn.steps.length"
            :steps="turn.steps"
            :elapsed-ms="turn.elapsedMs"
          />
          <div v-if="turn.ideas.length">
            <p>
              {{
                turn.steps.find((step) => step.kind === 'summary')?.label ??
                (index
                  ? '새 기획안을 준비했어요.'
                  : '영상 기획안을 준비했어요.')
              }}
            </p>
            <p
              v-if="turn === active && !selected && !pending"
              class="text-zinc-400"
            >
              안을 선택하면 두 컷의 연출을 기획하고 필요할 때 참고 이미지를
              생성해요. OpenAI 사용료가 발생할 수 있어요.
            </p>
          </div>
          <details
            v-if="compact && turn.ideas.length"
            class="space-y-2 text-[13px] text-zinc-300"
          >
            <summary class="cursor-pointer text-sky-300">
              기획안 {{ turn.ideas.length }}개
            </summary>
            <div
              v-for="card in turn.ideas"
              :key="card.id"
              class="border-l-2 pl-3"
              :class="
                selected?.id === card.id ? 'border-sky-400' : 'border-white/15'
              "
            >
              <p class="font-medium text-zinc-100">{{ card.title }}</p>
              <p>{{ card.hook }}</p>
              <p v-if="card.itinerary?.length">
                {{ card.itinerary.join(' → ') }}
              </p>
            </div>
          </details>
          <ol
            v-else-if="turn.ideas.length"
            :class="
              turn.ideas.length === 1
                ? 'grid-cols-1'
                : turn.ideas.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-3'
            "
            class="grid items-stretch gap-1.5 min-[420px]:gap-2 sm:gap-4"
            aria-label="기획안 비교"
          >
            <li v-for="(card, i) in turn.ideas" :key="card.id" class="min-w-0">
              <button
                type="button"
                :disabled="turn !== active || pending || disabled || !!selected"
                class="group flex h-full w-full cursor-pointer flex-col items-start gap-2 rounded-xl border border-white/10 bg-[#212126] px-2 py-3 text-left break-keep wrap-anywhere transition-colors enabled:hover:border-system-blue/70 enabled:hover:bg-[#242a33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-system-blue disabled:cursor-default aria-pressed:border-system-blue aria-pressed:bg-[#192d40] min-[420px]:px-3 sm:gap-3 sm:rounded-2xl sm:p-5"
                :aria-pressed="turn === active && selected?.id === card.id"
                @click="emit('pick', card)"
              >
                <span
                  v-if="labels[index][i]"
                  class="max-w-full self-center rounded-full bg-white/10 px-2 py-0.5 text-center text-xs leading-5 font-medium text-zinc-300 group-aria-pressed:bg-system-blue/15 group-aria-pressed:text-system-blue-contrast"
                  >{{ labels[index][i] }}</span
                >
                <span
                  class="text-sm leading-5 font-semibold text-balance text-zinc-50 sm:text-lg sm:leading-6"
                  >{{ card.title }}</span
                >
                <span
                  class="text-[13px] leading-5 text-zinc-300 sm:text-[15px] sm:leading-6"
                  >{{ card.hook }}</span
                >
                <span
                  v-if="card.itinerary?.length"
                  class="text-xs leading-5 text-zinc-400 sm:text-sm"
                  >{{ card.itinerary.join(' → ') }}</span
                >
                <span
                  v-if="
                    turn === active && (!selected || selected?.id === card.id)
                  "
                  class="mt-auto flex w-full items-center justify-between gap-1 pt-2 text-xs leading-5 font-medium text-system-blue sm:pt-4 sm:text-sm"
                >
                  {{ selected ? '선택함' : '선택' }}
                  <Check v-if="selected" :size="16" />
                  <ArrowRight v-else :size="16" />
                </span>
              </button>
            </li>
          </ol>
        </article>
        <div
          v-if="incomplete && !pending && !failure && !selected"
          class="space-y-2"
        >
          <p role="status" class="text-zinc-300">
            대화는 저장했어요. 기획안만 다시 만들 수 있어요.
          </p>
          <button
            class="cursor-pointer text-sm text-system-blue hover:underline"
            @click="retryPitches"
          >
            기획안 다시 만들기
          </button>
        </div>
        <div
          v-if="pending || failure || (!turns.length && !selected)"
          aria-live="polite"
          class="space-y-6"
        >
          <p
            v-if="!retrying"
            class="ml-auto w-fit max-w-[86%] rounded-3xl bg-[#193f76] px-5 py-3 whitespace-pre-wrap wrap-anywhere text-white"
          >
            {{ sent || prompt }}
          </p>
          <p v-if="reply" class="whitespace-pre-wrap wrap-anywhere">
            {{ reply }}
          </p>
          <WorkLog
            :steps="steps"
            :running="pending && (!reply || steps.length > 0)"
            :elapsed-ms="0"
          />
          <div v-if="failure" class="space-y-2">
            <p role="alert" class="text-amber-200">{{ failure }}</p>
            <button
              class="cursor-pointer text-sm text-system-blue hover:underline"
              @click="generate(sent, retrying)"
            >
              다시 시도
            </button>
          </div>
        </div>
      </div>
    </div>
    <footer
      v-if="!selected"
      ref="footer"
      data-planning-footer
      class="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-linear-to-b from-transparent to-[#17171c] to-80% px-4 pt-8 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-5 sm:pb-[max(40px,env(safe-area-inset-bottom))]"
    >
      <form
        class="pointer-events-auto mx-auto max-w-3xl rounded-[26px] border border-white/15 bg-[#242428] px-4 py-3 shadow-lg focus-within:border-white/35"
        @submit.prevent="submit"
      >
        <textarea
          ref="composer"
          v-model="draft"
          :maxlength="limit"
          :disabled="pending"
          aria-label="기획안 추가 요청"
          placeholder="메시지를 입력하세요"
          rows="1"
          class="block max-h-36 min-h-10 w-full resize-none px-1 py-1 field-sizing-content placeholder:text-zinc-400 focus-visible:outline-none!"
          @keydown="keydown"
        />
        <button
          type="submit"
          aria-label="추가 요청 보내기"
          :disabled="pending || !draft.trim()"
          class="mt-1 ml-auto grid size-9 cursor-pointer place-items-center rounded-full bg-white text-black hover:bg-zinc-200 disabled:cursor-default disabled:opacity-30"
        >
          <ArrowUp :size="19" />
        </button>
      </form>
    </footer>
  </div>
</template>
