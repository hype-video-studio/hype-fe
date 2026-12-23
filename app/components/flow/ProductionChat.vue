<script setup lang="ts">
import { computed, ref, nextTick, watch, onMounted } from 'vue';
import {
  ArrowRight,
  ArrowUp,
  Check,
  LoaderCircle,
  Film,
  AudioLines,
  PencilLine
} from '@lucide/vue';
import { useProduction } from '~/composables/flow/useProduction';
import { studioEditorHref, type AudioMode } from '#shared/studio';
import type { Production } from '#shared/production';
import type { Idea } from '#shared/types/idea';

const props = defineProps<{
  id: string;
  idea: Idea;
  resume: boolean;
  initial?: Production;
  compact?: boolean;
  opening?: boolean;
  openError?: string;
}>();
const emit = defineEmits<{ back: []; openEditor: []; complete: [] }>();
function openEditor(event: MouseEvent) {
  if (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.button !== 0
  )
    return;
  event.preventDefault();
  if (!props.opening) emit('openEditor');
}
const {
  url,
  state,
  quotaMessage,
  prompts,
  notice,
  saving,
  running,
  send,
  load
} = useProduction(props.id, props.idea.id, props.resume, props.initial);
const request = ref('');
const mode = ref<AudioMode>('INSTRUMENTAL');
const music = ref('');
const choices = [
  ['INSTRUMENTAL', '배경음악'],
  ['VOCAL', '노래'],
  ['SILENT', '현장음만']
] as const;
const phase = computed(() => state.value?.phase);
const approved = computed(
  () => !!phase.value && !['PLAN', 'REFERENCES', 'REVIEW'].includes(phase.value)
);
const valid = computed(
  () => prompts.value.length === 2 && prompts.value.every((v) => !!v.trim())
);
const header = ref<HTMLElement>();
const videos = ref<HTMLElement>();
const score = ref<HTMLElement>();
const final = ref<HTMLElement>();
const bubble =
  'ml-auto w-fit max-w-[86%] rounded-3xl bg-system-blue/25 px-5 py-3 whitespace-pre-wrap wrap-anywhere text-white';
const primary =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:cursor-default disabled:opacity-40';
const input =
  'w-full resize-y rounded-xl bg-white/5 p-4 text-[15px] leading-7 text-zinc-100 outline-none focus:ring-1 focus:ring-system-blue';
function reveal(el?: HTMLElement) {
  el?.scrollIntoView({ block: 'start' });
}
onMounted(() => {
  watch(
    phase,
    async (value, previous) => {
      if (props.compact) return;
      if (value === 'COMPLETE') emit('complete');
      await nextTick();
      if (!previous && props.resume)
        reveal(final.value ?? score.value ?? videos.value ?? header.value);
      else if (!value) reveal(header.value);
      else if (
        (value === 'VIDEO' || value === 'POLL_VIDEO' || value === 'SUGGEST') &&
        previous === 'REVIEW'
      )
        reveal(videos.value);
      else if (value === 'MUSIC') reveal(score.value);
      else if (value === 'COMPLETE') reveal(final.value);
    },
    { immediate: true }
  );
});
watch(
  [
    mode,
    () => state.value?.music?.instrumental,
    () => state.value?.music?.vocal
  ],
  () => {
    const suggestion = state.value?.music;
    if (suggestion)
      music.value =
        mode.value === 'VOCAL' ? suggestion.vocal : suggestion.instrumental;
  },
  { immediate: true }
);
async function revise() {
  if (
    request.value.trim() &&
    valid.value &&
    (await send('revise', { message: request.value, prompts: prompts.value }))
  )
    request.value = '';
}
</script>
<template>
  <section
    ref="header"
    data-production-chat
    aria-label="영상 제작 대화"
    class="mx-auto w-full max-w-3xl min-w-0 scroll-mt-8 text-zinc-100"
    :class="
      compact
        ? 'mt-4 space-y-4 text-sm leading-relaxed'
        : 'mt-8 space-y-7 pb-16 leading-7'
    "
  >
    <p :class="bubble">{{ idea.title }} 선택</p>
    <template v-if="state">
      <p v-if="state.summary && !state.history.length">{{ state.summary }}</p>
      <template v-for="(turn, i) in state.history" :key="i">
        <p :class="bubble">{{ turn.message }}</p>
        <p>{{ turn.reply }}</p>
      </template>
      <p
        v-if="
          state.instruction &&
          state.instruction !== state.history.at(-1)?.message
        "
        :class="bubble"
      >
        {{ state.instruction }}
      </p>
      <div v-if="state.cuts.length" class="space-y-4">
        <article
          v-for="(cut, i) in state.cuts"
          :key="i"
          class="rounded-2xl border border-white/10 bg-white/[0.025]"
          :class="compact ? 'p-3' : 'p-4 sm:p-5'"
        >
          <header class="mb-3 flex items-center gap-3">
            <span
              class="shrink-0 text-xs font-medium tracking-wider text-system-blue"
              >CUT 0{{ i + 1 }}</span
            >
            <h3 class="min-w-0 flex-1 font-semibold wrap-anywhere">
              {{ cut.title }}
            </h3>
            <span class="text-xs text-zinc-400 tabular-nums">{{
              i ? '15–30초' : '0–15초'
            }}</span>
          </header>
          <div class="flex flex-col gap-4 sm:flex-row">
            <figure
              v-if="cut.credit && !compact"
              :key="cut.hash ?? i"
              class="max-w-36 shrink-0"
            >
              <a :href="url + '/reference-' + i" target="_blank" rel="noopener"
                ><img
                  class="max-h-64 rounded-xl object-contain"
                  :src="url + '/reference-' + i"
                  :alt="cut.title + ' 참고 이미지'"
              /></a>
              <figcaption class="mt-1 text-xs wrap-anywhere text-zinc-400">
                <a
                  v-if="cut.sourceUrl"
                  :href="cut.sourceUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="underline"
                  >{{ cut.credit }}</a
                >
                <span v-else>{{ cut.credit }}</span>
                <span
                  v-if="cut.license && cut.credit !== 'AI 생성'"
                  class="block"
                  >{{ cut.license }}</span
                >
              </figcaption>
            </figure>
            <label v-if="phase === 'REVIEW' && !compact" class="min-w-0 flex-1">
              <span class="mb-2 flex items-center gap-1.5 text-sm text-zinc-400"
                ><PencilLine :size="14" />컷 {{ i + 1 }} 영상 프롬프트</span
              >
              <textarea
                v-model="prompts[i]"
                :disabled="saving"
                maxlength="1300"
                rows="7"
                :class="input"
              />
            </label>
            <details v-else class="min-w-0 flex-1 text-sm text-zinc-300">
              <summary class="cursor-pointer">영상 제작 프롬프트</summary>
              <p class="mt-2 whitespace-pre-wrap wrap-anywhere">
                {{ cut.prompt }}
              </p>
              <a
                v-if="compact && cut.credit"
                :href="url + '/reference-' + i"
                class="text-system-blue-contrast underline"
                target="_blank"
                rel="noopener"
                >{{ cut.credit }} 참고 이미지</a
              >
            </details>
          </div>
          <p v-if="cut.missingReference" class="mt-2 text-sm text-zinc-400">
            참고 이미지를 준비하지 못해 이 컷은 프롬프트만 사용해요.
          </p>
        </article>
      </div>
      <template v-if="phase === 'REVIEW' && !compact">
        <form
          class="flex items-end gap-2 rounded-2xl border border-white/15 bg-[#252525] p-3"
          @submit.prevent="revise"
        >
          <textarea
            v-model="request"
            :disabled="saving"
            aria-label="AI에게 연출 수정 요청"
            rows="2"
            maxlength="1000"
            placeholder="두 번째 컷은 대사 없이 야경으로 마무리해 줘"
            class="min-w-0 flex-1 resize-none px-2 py-1 outline-none"
            @keydown.enter.exact="
              (e) => {
                if (!e.isComposing) {
                  e.preventDefault();
                  revise();
                }
              }
            "
          />
          <button
            aria-label="수정 요청 보내기"
            :disabled="saving || !request.trim() || !valid"
            class="cursor-pointer rounded-full bg-white p-2 text-black disabled:opacity-40"
          >
            <ArrowUp :size="18" />
          </button>
        </form>
        <p class="text-sm leading-6 text-zinc-400">
          승인하면 Gemini Omni 1.2 Flash로 15초 영상 두 편을 만들어요. 360p 출력
          기준 약 $0.70이며 입력 비용은 별도예요. 프롬프트와 참고 이미지는
          Google에 전송되고 생성 결과는 다운로드를 위해 Google에 저장돼요.
        </p>
        <div class="flex flex-wrap items-center justify-end gap-4">
          <button
            class="cursor-pointer text-sm text-zinc-300 disabled:opacity-40"
            :disabled="saving || !valid"
            @click="send('save', { prompts })"
          >
            수정 저장
          </button>
          <button
            :class="primary"
            :disabled="!!quotaMessage || saving || !valid || !!request.trim()"
            @click="send('approve', { prompts, confirmed: true })"
          >
            승인하고 영상 제작 <ArrowRight :size="16" />
          </button>
        </div>
      </template>
      <section v-if="approved" ref="videos" class="scroll-mt-8 space-y-5">
        <p :class="bubble">두 컷 모두 이대로 제작해 주세요.</p>
        <p>
          {{
            state.cuts.every((c) => c.ready)
              ? '두 장면이 완성됐어요. 재생해서 대사와 현장음을 확인해 보세요.'
              : state.cuts.some((cut) => cut.stopped) ||
                  (state.error &&
                    ['VIDEO', 'POLL_VIDEO', 'DOWNLOAD'].includes(state.phase))
                ? '중지된 장면을 확인해 주세요. 완성된 장면은 그대로 보관돼요.'
                : '승인한 두 장면을 제작하고 있어요. 완성된 장면부터 확인할 수 있어요.'
          }}
        </p>
        <div v-if="compact" class="flex flex-wrap gap-x-5 gap-y-1">
          <a
            v-for="(_, i) in state.cuts"
            :key="i"
            :href="url + '/cut-' + i"
            class="text-[13px] text-system-blue-contrast hover:underline"
            target="_blank"
            rel="noopener"
            >원본 {{ i + 1 }} · 15초 ↗</a
          >
        </div>
        <div v-else class="grid grid-cols-2 gap-3 sm:gap-5">
          <article
            v-for="(cut, i) in state.cuts"
            :key="i"
            class="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
          >
            <video
              v-if="cut.ready"
              controls
              playsinline
              preload="metadata"
              :aria-label="'컷 ' + (i + 1) + ' 영상'"
              :src="url + '/cut-' + i"
              class="aspect-[9/16] w-full bg-black"
            />
            <div
              v-else
              class="relative grid aspect-[9/16] place-items-center overflow-hidden bg-linear-to-br from-slate-800 via-[#171a22] to-zinc-950"
            >
              <img
                v-if="cut.credit"
                :src="url + '/reference-' + i"
                alt=""
                class="absolute inset-0 size-full object-cover opacity-35 blur-sm"
              />
              <div
                class="relative flex flex-col items-center gap-3 text-sm text-white"
              >
                <LoaderCircle
                  v-if="
                    cut.stage ? !cut.stopped : state.index === i && !state.error
                  "
                  class="motion-safe:animate-spin"
                  :size="26"
                /><Film v-else :size="22" />
                {{
                  !cut.stage && state.index !== i
                    ? '대기 중'
                    : (cut.stage ? cut.stopped : state.error)
                      ? '중지됨'
                      : (cut.stage ?? phase) === 'DOWNLOAD'
                        ? '저장 중'
                        : '영상 생성 중'
                }}
              </div>
            </div>
            <div class="p-3">
              <p class="flex items-center gap-2 text-xs text-zinc-400">
                CUT 0{{ i + 1 }} · 15초
                <Check v-if="cut.ready" class="text-emerald-400" :size="14" />
              </p>
              <p class="mt-1 text-sm font-medium wrap-anywhere">
                {{ cut.title }}
              </p>
            </div>
          </article>
        </div>
      </section>
      <section v-if="state.music" ref="score" class="scroll-mt-8 space-y-4">
        <p>{{ state.music.reason }}</p>
        <template v-if="phase === 'MUSIC' && !compact">
          <p
            v-if="state.cuts.some((cut) => !cut.ready)"
            class="text-sm text-zinc-400"
          >
            영상이 완성되기 전에 음악을 선택하면 함께 제작할 수 있어요.
          </p>
          <div class="flex gap-2">
            <button
              v-for="[value, label] in choices"
              :key="value"
              class="min-h-11 flex-1 cursor-pointer rounded-xl border border-white/10 text-sm aria-pressed:border-system-blue aria-pressed:bg-system-blue/10"
              :aria-pressed="mode === value"
              @click="mode = value"
            >
              {{ label }}
            </button>
          </div>
          <template v-if="mode !== 'SILENT'">
            <textarea
              v-model="music"
              rows="5"
              aria-label="음악 제작 프롬프트"
              maxlength="1200"
              :class="input"
            />
            <p class="text-sm text-zinc-400">
              Lyria 4로 생성한 음악의 첫 30초를 영상에 맞춰요. 생성 비용은
              $0.10이에요.
            </p>
          </template>
          <div class="flex justify-end">
            <button
              :class="primary"
              :disabled="
                !!quotaMessage || saving || (mode !== 'SILENT' && !music.trim())
              "
              @click="send('finish', { mode, message: music, confirmed: true })"
            >
              {{ mode === 'SILENT' ? '현장음으로 완성' : '음악 생성 및 합성' }}
              <ArrowRight :size="16" />
            </button>
          </div>
        </template>
        <p v-else-if="state.mode" :class="bubble">
          {{ state.direction || '현장음만 사용해 주세요.' }}
        </p>
        <div
          v-if="!compact && state.scored"
          class="space-y-3 rounded-2xl border border-white/10 p-4"
        >
          <p class="flex items-center gap-2 text-sm">
            <AudioLines :size="18" />Lyria 4 ·
            {{ state.mode === 'VOCAL' ? '노래' : '배경음악' }} 원본
          </p>
          <audio
            controls
            preload="metadata"
            class="w-full"
            :src="url + '/score'"
          />
        </div>
      </section>
      <section
        v-if="phase === 'COMPLETE'"
        ref="final"
        class="scroll-mt-8 space-y-5"
      >
        <p>30초 홍보 영상이 완성됐어요.</p>
        <template v-if="!compact">
          <video
            data-final-video
            controls
            playsinline
            preload="metadata"
            aria-label="완성 영상"
            class="mx-auto aspect-[9/16] w-full max-w-80 rounded-2xl bg-black"
            :src="url + '/final'"
          />
          <p>편집 화면에서 장면 전환과 자막, 음량을 세밀하게 다듬어 보세요.</p>
          <a
            :href="studioEditorHref(id)"
            :class="primary"
            :aria-busy="opening"
            @click="openEditor"
          >
            {{ opening ? '편집기 준비 중' : '편집 화면으로 이동' }}
            <LoaderCircle
              v-if="opening"
              :size="16"
              class="motion-safe:animate-spin"
            />
            <ArrowRight v-else :size="16" />
          </a>
          <p v-if="openError" role="alert" class="text-sm text-rose-200">
            {{ openError }}
          </p>
        </template>
      </section>
      <div v-if="state.error && !compact" role="alert" class="space-y-3">
        <p>
          {{
            state.error === 'UNCERTAIN'
              ? '제공사의 처리 결과를 확인할 수 없어요. 다시 요청하면 중복 과금될 수 있어요.'
              : state.error === 'ACCESS'
                ? 'API 접근 권한이나 사용 한도를 확인해 주세요.'
                : phase === 'POLL_VIDEO'
                  ? '진행 중인 영상의 상태를 확인하지 못했어요. 같은 요청의 결과를 다시 확인할 수 있어요.'
                  : phase === 'DOWNLOAD'
                    ? '영상 파일을 저장하지 못했어요. 다시 시도하면 같은 파일을 내려받아요.'
                    : '이 단계에서 작업이 멈췄어요. 이전 결과는 보관했어요.'
          }}
        </p>
        <label v-if="phase === 'VIDEO'" class="block">
          컷 {{ state.index + 1 }} 프롬프트를 수정하고 다시 요청할 수 있어요.
          <textarea
            :class="input"
            v-model="prompts[state.index]"
            :disabled="saving"
            rows="6"
            maxlength="1300"
          />
        </label>
        <button
          v-if="phase === 'SCORE' || phase === 'SUGGEST'"
          class="mr-4 cursor-pointer text-sm underline"
          :disabled="saving || !!quotaMessage"
          @click="send('finish', { confirmed: true, mode: 'SILENT' })"
        >
          현장음만으로 완성
        </button>
        <button
          :class="primary"
          :disabled="!!quotaMessage || saving || (phase === 'VIDEO' && !valid)"
          @click="
            send('retry', {
              confirmed: true,
              message: phase === 'VIDEO' ? prompts[state.index] : undefined
            })
          "
        >
          {{
            state.error === 'UNCERTAIN'
              ? '추가 비용 가능성을 확인하고 재요청'
              : phase === 'POLL_VIDEO'
                ? '생성 결과 다시 확인'
                : phase === 'DOWNLOAD'
                  ? '영상 파일 다시 받기'
                  : '이 단계 다시 시도'
          }}
        </button>
      </div>
    </template>
    <p
      v-if="
        !notice &&
        (!state || running) &&
        !['VIDEO', 'POLL_VIDEO', 'DOWNLOAD'].includes(phase ?? '')
      "
      role="status"
      class="flex items-center gap-2 text-sm text-zinc-400"
    >
      <LoaderCircle :size="17" class="motion-safe:animate-spin" />
      {{
        phase === 'REFERENCES'
          ? '참고 이미지를 준비하고 있어요'
          : phase === 'SUGGEST'
            ? '장면에 어울리는 음악을 기획하고 있어요'
            : phase === 'SCORE'
              ? '음악을 만들고 있어요'
              : phase === 'MIX'
                ? '영상과 음향을 합치고 있어요'
                : '두 장면의 연출과 대사를 기획하고 있어요'
      }}
    </p>
    <p v-if="quotaMessage" role="status" class="text-sm text-zinc-300">
      {{ quotaMessage }}
    </p>
    <div
      v-if="notice"
      role="status"
      class="flex flex-wrap items-center gap-3 text-sm text-zinc-300"
    >
      {{ notice }}
      <button v-if="!state" class="cursor-pointer underline" @click="load">
        다시 확인
      </button>
      <button
        v-if="!state && !resume"
        class="cursor-pointer underline"
        @click="$emit('back')"
      >
        기획안 다시 보기
      </button>
    </div>
  </section>
</template>
