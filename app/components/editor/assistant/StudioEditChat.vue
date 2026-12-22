<script setup lang="ts">
import {
  computed,
  nextTick,
  ref,
  shallowRef,
  watch,
  onMounted,
  onBeforeUnmount
} from 'vue';
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  Captions,
  Film,
  Lightbulb,
  Music2,
  PlayCircle,
  Sparkles,
  Undo2,
  LoaderCircle,
  X
} from '@lucide/vue';
import { MediaRequired } from '~/utils/editor/assistant/media';
import type { Operation } from '~/utils/editor/assistant/operation';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import { picturePositions } from '#shared/studio-timeline';
import { timecode } from '#shared/studio';
import { useEditProposals } from '~/composables/editor/useEditProposals';
import { useEditTools } from '~/composables/editor/useEditTools';
import { useEditSuggestions } from '~/composables/editor/useEditSuggestions';
import type { StudioTimeline } from '~/composables/editor/useStudioTimeline';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
import type { EditPlan } from '~/utils/editor/assistant/plan';
import {
  controlFor,
  NeedCaption,
  type Control
} from '~/utils/editor/assistant/language';
import {
  editFallback,
  revise,
  subsetFor
} from '~/utils/editor/assistant/dialog';
import type { EditContext } from '~/utils/editor/assistant/context';
import StudioEditGuide from './StudioEditGuide.vue';
import StudioEditSteps from './StudioEditSteps.vue';

const props = defineProps<{
  url: string;
  timeline: StudioTimeline;
  playback: StudioPlayback;
  title: string;
  desktop: boolean;
  visible: boolean;
}>();
const emit = defineEmits<{
  tool: [command: Control];
  watchVideo: [];
  historyReady: [target: HTMLElement];
}>();
const preview = defineModel<EditPlan | null>('proposal', { required: true });
const guide = shallowRef<InstanceType<typeof StudioEditGuide>>();
const guideIndex = shallowRef(-1);
const partial = shallowRef<EditPlan | null>(null);
const proposal = shallowRef<EditPlan | null>(null);
watch([proposal, partial], () => {
  preview.value = proposal.value ? (partial.value ?? proposal.value) : null;
});
const before = defineModel<boolean>('before', { required: true });
const {
  audioEditor: audio,
  pictureTimeline: picture,
  canSaveAudio,
  canSavePicture
} = props.timeline;
const { playing, togglePlayback, stopPlayback } = props.playback;
const {
  options,
  asking: askingAi,
  checking,
  load,
  request
} = useEditSuggestions(props.url);
const messages = shallowRef<{ user: boolean; text: string }[]>([]);
const input = ref('');
const field = shallowRef<HTMLTextAreaElement>();
const scroll = shallowRef<HTMLElement>();
const historyHost = shallowRef<HTMLElement>();
const readingHistory = shallowRef(false);
let historyResize: ResizeObserver | undefined;
onMounted(() => {
  const host = historyHost.value;
  if (!host) return;
  // On a direct link, production messages can arrive after the editor has mounted.
  historyResize = new ResizeObserver(() => {
    if (!readingHistory.value) void bottom();
  });
  historyResize.observe(host);
  if (scroll.value) historyResize.observe(scroll.value);
  emit('historyReady', host);
});
onBeforeUnmount(() => historyResize?.disconnect());
function showHistory() {
  const log = scroll.value;
  if (!log) return;
  log.scrollTop = 0;
  historyHost.value?.focus({ preventScroll: true });
}
function followScroll() {
  const log = scroll.value;
  readingHistory.value =
    !!log && log.scrollHeight - log.clientHeight - log.scrollTop > 52;
}
const examplesOpen = shallowRef(false);
const confirmAi = shallowRef(false);
const followup = shallowRef<{
  question: NeedCaption;
  base: EditContext;
} | null>(null);
const retry = shallowRef('');
const requiredTool = shallowRef<'visual' | 'audio' | null>(null);
const {
  review,
  frame,
  blocked,
  context,
  current,
  inspect,
  suggest,
  toggle,
  cancel,
  apply: applyPlan,
  history,
  canUndo
} = useEditProposals(
  props.timeline,
  props.playback,
  proposal,
  before,
  feedback
);
const {
  generate,
  apply,
  status: toolStatus,
  elapsed,
  abort,
  uploading
} = useEditTools(props.url, audio, review, suggest, applyPlan, feedback);
const asking = computed(() => askingAi.value || !!toolStatus.value);
function stopTool() {
  abort();
  feedback('요청을 취소했어요. 편집 내용은 그대로예요.');
}
const active = computed(() =>
  picture.positions.findIndex((p) => frame.value < p.endFrame)
);
const cutTitle = computed(() => {
  const current = picture.positions[active.value];
  return current
    ? picture.view?.sourceCuts[current.clip.cutIndex]?.title
    : undefined;
});
const examples = computed(() => {
  const title = (props.title || cutTitle.value || '여행의 시작')
    .replace(/[“”"'‘’]/g, '')
    .slice(0, 36);
  const cuts = picture.positions;
  return [
    { icon: Captions, text: `첫 3초에 “${title}” 넣어 줘` },
    ...(audio.draft.clips.length
      ? [{ icon: Music2, text: '이 장면에서 음악을 조금 줄여 줘' }]
      : [{ icon: Music2, text: '음악 탭 열어 줘' }]),
    {
      icon: Film,
      text:
        cuts.length > 1
          ? '장면 전환을 부드럽게 해 줘'
          : '마지막에 화면이 서서히 어두워지게 해 줘'
    },
    ...(examplesOpen.value
      ? [
          { icon: Sparkles, text: '알아서 깔끔하게 다듬어 줘' },
          { icon: Captions, text: '장면마다 제목을 자막으로 넣어 줘' },
          { icon: Captions, text: '자막을 노란색으로 바꿔 줘' },
          { icon: Captions, text: '장면마다 영어 자막 넣어 줘' },
          { icon: Music2, text: '내레이션 자동으로 만들어 줘' },
          { icon: Film, text: '첫 장면을 1.5배속으로 해 줘' },
          { icon: Film, text: '영상 색보정해 줘' },
          { icon: Film, text: '여기에 마커를 남겨 줘' }
        ]
      : [])
  ];
});

function feedback(text: string, user = false) {
  messages.value = [...messages.value.slice(-19), { text, user }];
}
async function bottom() {
  await nextTick();
  const el = scroll.value;
  if (el) el.scrollTop = el.scrollHeight;
}
watch(
  [messages, review, examplesOpen, confirmAi, toolStatus, () => props.visible],
  bottom
);
watch(
  () => picture.positions.length,
  () => {
    if (!readingHistory.value && !messages.value.length) void bottom();
  }
);
watch([before, playing], ([original, isPlaying]) => {
  if (original || isPlaying) guide.value?.stop();
});
watch(
  () => review.value?.all,
  () => guide.value?.stop(),
  { flush: 'sync' }
);
watch([() => picture.draft, () => audio.draft], () => {
  followup.value = null;
  retry.value = '';
  confirmAi.value = false;
});
async function showVideo(position: number, play = false) {
  guide.value?.stop();
  await nextTick();
  inspect(position);
  emit('watchVideo');
  if (play) togglePlayback();
}
function dismiss() {
  const staged = !!review.value || !!followup.value;
  cancel();
  followup.value = null;
  confirmAi.value = false;
  feedback(staged ? '적용하지 않고 취소했어요.' : '진행 중인 제안이 없어요.');
}

async function run(command: Control) {
  guide.value?.stop();
  if (command === 'apply') {
    await apply();
    return;
  }
  if (command === 'cancel') {
    dismiss();
    return;
  }
  if (command === 'help') {
    examplesOpen.value = true;
    feedback(
      '장면 번호나 시간과 함께 원하는 변화를 적어 주세요. 다음 예시를 눌러 볼 수도 있어요.'
    );
    return;
  }
  if (command === 'undo' || command === 'redo') {
    history(command === 'redo');
    return;
  }
  if (command === 'mutePreview' || command === 'unmutePreview') {
    const muted = command === 'mutePreview';
    props.playback.volume.value = muted ? 0 : 100;
    feedback(muted ? '미리보기 소리만 껐어요.' : '미리보기 소리를 켰어요.');
    return;
  }
  if (command === 'loop') {
    const current = proposal.value?.picture.clips ?? picture.draft?.clips;
    const range =
      current &&
      picturePositions(current).find(
        (c) => c.startFrame <= frame.value && frame.value < c.endFrame
      );
    if (!range) return;
    props.playback.loopScene(range.startFrame, range.endFrame);
    emit('watchVideo');
    return;
  }
  if (command === 'play' || command === 'pause') {
    if (command === 'play' && !playing.value) togglePlayback();
    if (command === 'pause') stopPlayback();
    if (command === 'play') emit('watchVideo');
    return;
  }
  if (command === 'preview' || command === 'before' || command === 'after') {
    const first = proposal.value?.steps[0];
    if (!first) {
      feedback('먼저 편집하고 싶은 내용을 알려 주세요.');
      return;
    }
    before.value = command === 'before';
    const play = command === 'preview';
    showVideo(play ? (first.playFrom ?? first.frame) : first.frame, play);
    return;
  }
  if (command === 'save' || command === 'export' || command === 'getCaptions') {
    if (review.value) {
      feedback('먼저 제안에서 원하는 항목을 적용하거나 취소해 주세요.');
      return;
    }
    if (blocked.value) {
      feedback(blocked.value);
      return;
    }
    if (command === 'getCaptions') {
      if (!props.timeline.captions.captionTrack.value.length)
        feedback('아직 내려받을 자막이 없어요. 자막부터 추가해 주세요.');
      else props.timeline.captions.downloadCaptions();
      return;
    }
    if (command === 'export') {
      if (!audio.ready) {
        feedback('음악을 다시 불러와야 소리 설정을 포함해 내보낼 수 있어요.');
        return;
      }
      props.timeline.reviewExport();
      return;
    }
    if (!canSaveAudio.value && !canSavePicture.value) {
      feedback('이미 저장된 상태예요.');
      return;
    }
    const hadPicture = canSavePicture.value;
    await props.timeline.saveTimeline();
    const failure = picture.error || audio.error;
    if (failure || picture.dirty || audio.dirty)
      feedback(
        (hadPicture && !picture.dirty && audio.dirty
          ? '화면은 저장됐고 음악은 초안에 남아 있어요. '
          : '') + (failure || '저장 상태를 확인해 주세요.')
      );
    else feedback('이 프로젝트에 변경 내용을 저장했어요.');
    return;
  }
  emit('tool', command);
}

async function send(text = input.value, ai = false) {
  const message = text.trim();
  if (!message || asking.value || message.length > 800) return;
  const command = ai ? undefined : controlFor(message);
  const answering = followup.value;
  if (blocked.value && !command) {
    feedback(blocked.value);
    return;
  }
  input.value = '';
  retry.value = '';
  requiredTool.value = null;
  examplesOpen.value = false;
  confirmAi.value = false;
  feedback(message, true);
  try {
    if (command && (!answering || command === 'cancel')) {
      await run(command);
      return;
    }
    const filter = !ai && !answering && subsetFor(message);
    if (filter) {
      guide.value?.stop();
      await apply(filter);
      return;
    }
    const base = answering?.base ?? { ...context(), title: props.title };
    if (!current(base)) {
      followup.value = null;
      feedback('편집이 바뀌었어요. 어느 장면인지 다시 알려 주세요.');
      return;
    }
    let actions: Operation[];
    if (answering) {
      actions = answering.question.answer(message);
      followup.value = null;
    } else if (ai) {
      const response = await request(message, base);
      if (!response) return;
      if (response.question) {
        feedback(response.question);
        return;
      }
      actions = response.actions;
    } else {
      try {
        if (await generate(message, base)) return;
        const editing = review.value;
        const selected =
          editing?.selected.map((i) => editing.all.steps[i]!.action) ?? [];
        actions = revise(message, base, selected);
      } catch (error) {
        if (!(error instanceof NeedCaption)) throw error;
        cancel();
        followup.value = { base, question: error };
        feedback(error.message);
        return;
      }
    }
    if (!actions.length) {
      retry.value = message;
      feedback(
        editFallback(message) +
          (review.value ? ' 이전 제안은 그대로 남아 있어요.' : '')
      );
      return;
    }
    suggest(base, actions);
    if (actions[0]?.kind === 'SEEK') {
      if (
        !ai &&
        /(?:반복|루프)\s*(?:재생)?(?:해)?\s*(?:줘요?|주세요)?[.!?]*$/.test(
          message
        )
      )
        await run('loop');
      else if (
        !ai &&
        /(?:재생(?:해)?|틀어)\s*(?:줘요?|주세요)?[.!?]*$/.test(message)
      )
        await run('play');
      else emit('watchVideo');
    }
  } catch (error) {
    if (error instanceof MediaRequired) {
      requiredTool.value = error.tool;
      retry.value = message;
    }
    feedback(
      error instanceof Error
        ? error.message
        : '편집 내용을 확인할 수 없어요. 다시 시도해 주세요.'
    );
  }
}
function enter(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229 || event.shiftKey) return;
  event.preventDefault();
  if (!confirmAi.value) void send();
}
async function openAi() {
  if (!input.value.trim() && retry.value) input.value = retry.value;
  stopPlayback();
  confirmAi.value = true;
  await load();
  if (!confirmAi.value) return;
  if (!options.value?.remaining) {
    confirmAi.value = false;
    feedback(
      options.value
        ? '오늘의 AI 제안 횟수를 모두 썼어요. 이 기기에서 편집은 계속할 수 있어요.'
        : '지금은 AI 제안에 연결할 수 없어요. 입력한 내용은 전송하지 않았어요. 예시를 선택하거나 직접 편집해 주세요.'
    );
    return;
  }
  await nextTick();
  field.value?.focus();
}
</script>
<template>
  <div class="flex min-h-0 flex-1 flex-col" data-edit-chat>
    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <button
        v-if="readingHistory"
        type="button"
        class="flex min-h-8 shrink-0 items-center justify-center gap-1.5 border-b border-white/10 text-xs text-system-blue-contrast hover:bg-white/5"
        @click="bottom"
      >
        <ArrowUp :size="13" class="rotate-180" /> 최신 대화로
      </button>
      <div
        ref="scroll"
        data-edit-log
        @scroll.passive="followScroll"
        class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 text-sm leading-relaxed break-keep [scrollbar-width:thin]"
      >
        <div
          ref="historyHost"
          tabindex="-1"
          data-edit-history
          aria-label="이전 기획 및 제작 대화"
          role="region"
          class="empty:hidden"
        />
        <div class="flex items-center gap-3 text-xs text-zinc-400">
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded py-1 text-system-blue-contrast hover:underline"
            @click="showHistory"
          >
            <ArrowUp :size="13" aria-hidden="true" /> 처음부터 보기
          </button>
          <span class="h-px flex-1 bg-white/15" />편집 시작
        </div>
        <div v-if="!messages.length" data-intro class="space-y-2">
          <p
            class="flex items-center gap-1.5 text-[13px] font-semibold text-system-blue-contrast"
          >
            <Sparkles :size="15" aria-hidden="true" /> Hype
          </p>
          <p class="text-[15px] font-medium">어느 장면을 다듬을까요?</p>
          <p
            v-if="picture.positions.length"
            class="text-[13px] leading-relaxed text-zinc-300"
          >
            지금 타임라인에 {{ picture.positions.length }}컷이 있어요. 장면
            번호나 시간을 알려 주세요.
          </p>
        </div>
        <div
          role="log"
          aria-label="편집 대화 내역"
          class="space-y-3 empty:hidden"
        >
          <div
            v-for="(message, index) in messages"
            :key="index"
            class="wrap-anywhere whitespace-pre-line"
            :class="
              message.user
                ? 'ms-auto w-fit max-w-[92%] rounded-2xl rounded-br-sm bg-system-blue/25 px-3.5 py-2.5 text-slate-50'
                : 'space-y-1 text-zinc-100'
            "
          >
            <p
              v-if="!message.user"
              class="flex items-center gap-1.5 text-[13px] font-semibold text-system-blue-contrast"
            >
              <Sparkles :size="15" aria-hidden="true" /> Hype
            </p>
            <span v-else class="sr-only">내 요청</span>{{ message.text }}
          </div>
          <p
            v-if="asking"
            role="status"
            class="flex items-center gap-2 text-zinc-300"
          >
            <LoaderCircle
              :size="15"
              class="animate-spin motion-reduce:animate-none"
            />{{
              toolStatus
                ? toolStatus + ' · ' + elapsed + '초'
                : '편집 제안을 만들고 있어요.'
            }}
            <button
              v-if="toolStatus && !uploading"
              type="button"
              class="ml-auto shrink-0 rounded bg-white/10 px-2 py-1 text-sm"
              @click="stopTool"
            >
              중지
            </button>
          </p>
        </div>
        <div
          v-if="review && audio.voicePreview"
          class="space-y-1.5 text-xs text-zinc-300"
        >
          내레이션을 먼저 들어보세요. 적용하면 음원 목록에 추가돼요.
          <audio
            controls
            preload="metadata"
            class="h-9 w-full"
            aria-label="내레이션 미리 듣기"
            :src="audio.voicePreview.url"
            @play="stopPlayback"
          />
        </div>
        <StudioEditSteps
          v-if="review"
          :steps="review.all.steps"
          :active="guideIndex"
          :selected="review.selected"
          :disabled="!!blocked || asking"
          @toggle="
            guide?.stop();
            toggle($event);
          "
          @inspect="showVideo"
        />
        <div
          v-if="(!messages.length || examplesOpen) && !followup && !confirmAi"
          class="space-y-2"
          role="group"
          aria-label="편집 요청 예시"
        >
          <button
            v-for="example in examplesOpen ? examples : examples.slice(0, 1)"
            :key="example.text"
            type="button"
            :disabled="!!blocked || asking"
            class="group flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 text-left text-[13px] leading-5 text-slate-100 hover:border-system-blue/50 hover:bg-system-blue/15 disabled:cursor-default disabled:opacity-60"
            @click="send(example.text)"
          >
            <component
              :is="example.icon"
              :size="16"
              aria-hidden="true"
              class="shrink-0 text-system-blue-contrast"
            />
            <span class="flex-1 wrap-anywhere">{{ example.text }}</span>
            <ArrowUpRight
              :size="14"
              class="shrink-0 text-zinc-400 group-hover:text-white"
              aria-hidden="true"
            />
          </button>
        </div>
        <div v-if="retry" class="flex flex-wrap items-center gap-2">
          <button
            class="rounded-lg border border-white/15 p-2 text-xs text-system-blue-contrast"
            type="button"
            @click="
              input = retry;
              field?.focus();
            "
          >
            요청 고치기
          </button>
          <button
            v-if="requiredTool"
            type="button"
            class="rounded-lg border border-white/15 p-2 text-xs text-system-blue-contrast"
            @click="emit('tool', requiredTool)"
          >
            {{ requiredTool === 'audio' ? '음악 열기' : '내 미디어 열기' }}
          </button>
          <button
            v-else-if="!confirmAi && !checking"
            class="rounded-lg border border-white/15 p-2 text-xs text-system-blue-contrast"
            type="button"
            @click="openAi"
          >
            AI로 해석하기
          </button>
        </div>
      </div>
    </div>
    <div
      data-edit-footer
      class="max-h-full shrink-0 space-y-2 overflow-y-auto overscroll-contain px-3 pb-3 pt-1 [scrollbar-width:thin]"
    >
      <div
        class="flex items-center justify-between gap-1 text-xs text-zinc-400"
        data-guide-toolbar
      >
        <span v-if="guideIndex < 0 || !review" class="truncate ps-1">{{
          confirmAi
            ? '전송 전 확인'
            : toolStatus
              ? '서버에서 처리 중'
              : askingAi
                ? 'AI 제안 요청 중'
                : '편집 도구'
        }}</span>
        <StudioEditGuide
          ref="guide"
          :plan="review?.all ?? null"
          :replayable="
            !before &&
            !playing &&
            !!review &&
            review.selected.length === review.all.steps.length
          "
          :base="review?.base"
          :visible="visible"
          :desktop="desktop"
          v-model:showing="partial"
          v-model:index="guideIndex"
          @inspect="inspect"
        />
      </div>
      <p v-if="blocked && !asking" class="text-xs text-zinc-300" role="status">
        {{ blocked }}
        <button
          v-if="
            picture.error &&
            !picture.loading &&
            !picture.draft &&
            !picture.conflict
          "
          type="button"
          class="ml-1 min-h-8 font-semibold text-system-blue-contrast"
          @click="picture.reload()"
        >
          다시 불러오기
        </button>
      </p>
      <div
        v-else-if="!audio.loading && !audio.ready && !review && !confirmAi"
        role="status"
        class="flex items-center gap-2 text-xs text-zinc-300"
      >
        <span class="flex-1"
          >음악을 불러오지 못했어요. 장면과 자막은 편집할 수 있어요.</span
        >
        <button
          type="button"
          class="min-h-8 shrink-0 font-semibold text-system-blue-contrast"
          @click="audio.reload()"
        >
          음악 다시 불러오기
        </button>
      </div>
      <div
        v-if="review && !confirmAi"
        class="flex flex-wrap items-center gap-1 text-xs"
      >
        <button
          type="button"
          class="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-1.5 font-medium text-system-blue-contrast hover:bg-white/5 disabled:opacity-45"
          :disabled="!proposal || !!blocked || asking"
          @click="run('preview')"
        >
          <PlayCircle :size="15" aria-hidden="true" />미리 재생
        </button>
        <button
          type="button"
          class="ml-auto min-h-9 cursor-pointer rounded-lg border border-white/15 px-2.5 text-zinc-200 hover:bg-white/10"
          :disabled="asking"
          @click="dismiss"
        >
          취소
        </button>
        <button
          type="button"
          class="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-system-blue px-3 font-semibold text-zinc-950 hover:bg-system-blue-contrast disabled:cursor-default disabled:opacity-45"
          :disabled="
            guideIndex >= 0 || !!blocked || !proposal?.steps.length || asking
          "
          @click="apply()"
        >
          <Check :size="15" aria-hidden="true" />{{ review.selected.length }}개
          적용
        </button>
      </div>
      <div
        v-else-if="followup"
        class="flex items-center justify-between text-xs text-system-blue-contrast"
      >
        <span
          >{{ timecode(Math.floor(followup.question.range.start / fps)) }} –
          {{ timecode(Math.floor(followup.question.range.end / fps)) }} 자막
          입력</span
        ><button type="button" class="px-2 py-1" @click="dismiss">취소</button>
      </div>
      <div
        v-else-if="canUndo && messages.length && !confirmAi"
        class="flex items-center justify-end gap-3 text-xs text-system-blue-contrast"
      >
        <button
          type="button"
          class="inline-flex min-h-8 cursor-pointer items-center gap-1"
          :disabled="!!blocked || asking"
          @click="history(false)"
        >
          <Undo2 :size="14" aria-hidden="true" />되돌리기
        </button>
        <button
          v-if="canSavePicture || canSaveAudio"
          type="button"
          class="min-h-8 cursor-pointer rounded-lg border border-white/15 px-2"
          :disabled="!!blocked || asking"
          @click="run('save')"
        >
          프로젝트에 저장
        </button>
      </div>
      <div
        data-ai-confirm
        v-if="confirmAi && options"
        class="rounded-xl bg-system-blue/15 p-3 text-xs leading-5 text-slate-200"
      >
        <div class="flex items-center justify-between gap-2">
          <strong>AI 제안 · 오늘 {{ options.remaining }}회 남음</strong>
          <button
            aria-label="AI 제안 닫기"
            type="button"
            @click="confirmAi = false"
          >
            <X :size="16" />
          </button>
        </div>
        <p>
          이번 요청, 장면 제목·시간, 현재 자막과 음악 설정을 OpenAI에 보냅니다.
          서버의 API 사용료가 발생할 수 있어요.
        </p>
        <button
          type="button"
          class="mt-2 min-h-9 w-full rounded-md bg-slate-100 px-2 font-semibold text-zinc-950 disabled:opacity-50"
          :disabled="!!blocked || !input.trim() || asking || !options.remaining"
          @click="send(input, true)"
        >
          이번 요청만 보내기
        </button>
      </div>
      <div
        class="rounded-2xl border border-[#474b55] bg-[#25262d] p-2.5 focus-within:border-system-blue"
      >
        <textarea
          ref="field"
          v-model="input"
          aria-label="편집 요청"
          :placeholder="
            followup
              ? '영상에 넣을 문구를 적어 주세요'
              : review
                ? '더 바꾸거나 “적용해 줘”라고 해 보세요'
                : '예: 이 장면에서 음악을 조금 줄여 줘'
          "
          class="block min-h-11 w-full resize-none bg-transparent px-1 py-0.5 text-sm leading-5 placeholder:text-[#a6abb7] focus-visible:!outline-none"
          rows="2"
          maxlength="800"
          :readonly="asking"
          :aria-busy="asking"
          @keydown.enter="enter"
          @keydown.esc="
            confirmAi ? (confirmAi = false) : (examplesOpen = false)
          "
        />
        <div class="mt-1.5 flex items-center gap-1.5">
          <button
            type="button"
            class="inline-flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg bg-system-blue/10 px-2 text-xs text-system-blue-contrast disabled:opacity-60"
            :disabled="!cutTitle"
            :title="cutTitle"
            @click="emit('tool', 'cut')"
          >
            <Film :size="13" class="shrink-0" aria-hidden="true" /><span
              class="truncate"
              >{{
                active >= 0 ? active + 1 + ' · ' + cutTitle : '장면 불러오는 중'
              }}</span
            >
          </button>
          <button
            v-if="!followup"
            type="button"
            class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1 text-xs text-zinc-300 hover:bg-white/10"
            :aria-pressed="examplesOpen"
            @click="examplesOpen = !examplesOpen"
          >
            <Lightbulb :size="13" aria-hidden="true" />예시
          </button>
          <button
            v-if="!followup"
            type="button"
            :disabled="asking || checking"
            class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1 text-xs text-zinc-300 hover:bg-white/10 disabled:opacity-50"
            :aria-expanded="confirmAi"
            title="원하는 요청만 AI로 제안 받기"
            @click="confirmAi ? (confirmAi = false) : openAi()"
          >
            <LoaderCircle
              v-if="checking"
              class="animate-spin motion-reduce:animate-none"
              :size="13"
              aria-hidden="true"
            /><Sparkles v-else :size="13" aria-hidden="true" />{{
              checking ? '확인 중' : 'AI 제안'
            }}
          </button>
          <button
            aria-label="편집 요청 보내기"
            type="button"
            class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-white text-[#101013] disabled:cursor-default disabled:bg-[#494e5a] disabled:text-zinc-300"
            :disabled="!input.trim() || asking || confirmAi"
            @click="send()"
          >
            <ArrowUp :size="18" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
