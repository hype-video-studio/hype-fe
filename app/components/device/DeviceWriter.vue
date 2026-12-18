<script setup lang="ts">
import { computed, ref } from 'vue';
import { Sparkles } from '@lucide/vue';
import { useDeviceTask } from '~/composables/useDeviceAI';
import {
  writing,
  suggestions,
  copyPrompt,
  type Brief,
  type WritingKind
} from '~/utils/device/writing';
import { durationConflict } from '#shared/prompt';
import DeviceDialog from './DeviceDialog.vue';
import DeviceRun from './DeviceRun.vue';

const props = defineProps<{
  kind: WritingKind;
  source: string;
  context?: string;
  disabled?: boolean;
  compact?: boolean;
}>();
const emit = defineEmits<{ accept: [text: string] }>();
const modal = ref<InstanceType<typeof DeviceDialog>>();
const job = useDeviceTask('write');
const { ai, active, result, quick, model } = job;
const { enabled } = ai;
const meta = computed(() => writing[props.kind]);
const input = ref('');
const original = ref('');
const reference = ref('');
const draft = ref('');
const variant = ref(0);
const basic = ref(false);
const changed = computed(
  () =>
    original.value !== props.source || reference.value !== (props.context ?? '')
);
const canSwitch = computed(
  () =>
    !!ai.choices('write')[0] &&
    ai.choices('write')[0] !== 'ideas' &&
    ai.choices('write', true)[0] === 'ideas'
);
const tooLong = computed(() => draft.value.length > meta.value.limit);
const conflict = computed(
  () => props.kind === 'topic' && durationConflict(draft.value)
);
function reset() {
  job.clear();
  draft.value = '';
  input.value = '';
  reference.value = '';
  basic.value = false;
  variant.value = 0;
}
function open() {
  reset();
  quick.value =
    ai.settings.value.mode === 'auto' &&
    !!ai.installed.value.ideas &&
    !ai.skipped.value.includes('ideas');
  original.value = props.source;
  input.value = props.source;
  reference.value = props.context ?? '';
  modal.value?.open();
  void ai.check();
}
async function generate() {
  const brief: Brief = {
    kind: props.kind,
    source: input.value.trim(),
    context: reference.value
  };
  const n = variant.value;
  const output = await job.run(() => ({
    kind: 'copy',
    text: brief.source + ' ' + brief.context,
    prompt: copyPrompt(brief, n),
    variation: n
  }));
  if (!output) return;
  const idea = suggestions(brief, output, n);
  draft.value = idea.text;
  basic.value = idea.template;
  variant.value = n + 1;
}
function accept() {
  if (
    !draft.value.trim() ||
    tooLong.value ||
    conflict.value ||
    active.value ||
    props.disabled ||
    changed.value
  )
    return;
  const text = draft.value.trim();
  modal.value?.close();
  emit('accept', text);
}
</script>

<template>
  <button
    v-if="enabled"
    type="button"
    :disabled="disabled"
    :aria-label="meta.label"
    :title="meta.label"
    class="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-[#8bc7ff] hover:bg-white/5 disabled:opacity-50"
    :class="compact ? 'min-h-9 min-w-9 px-1 sm:px-2' : 'min-h-8 px-1'"
    @click="open"
  >
    <Sparkles :size="compact ? 16 : 13" aria-hidden="true" />
    <span :class="compact ? 'hidden sm:inline' : ''">{{ meta.label }}</span>
  </button>
  <DeviceDialog v-if="enabled" ref="modal" :title="meta.label" @closed="reset">
    <label class="grid gap-1.5 text-[13px] text-zinc-300">
      {{
        kind === 'topic' ? '영상 주제와 원하는 분위기' : '원문 또는 아이디어'
      }}
      <textarea
        v-model="input"
        :rows="kind === 'topic' ? 3 : 2"
        maxlength="2000"
        :disabled="active"
        placeholder="담고 싶은 내용을 적어 주세요"
        class="max-h-40 w-full break-keep wrap-anywhere resize-y rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-base leading-6 text-zinc-100 focus:border-[#8bc7ff] focus:outline-none sm:text-sm"
        @input="
          variant = 0;
          draft = '';
          result = undefined;
        "
      />
    </label>
    <template v-if="!active">
      <div
        v-if="canSwitch"
        role="group"
        aria-label="문구 작성 방식"
        class="grid grid-cols-2 gap-1 rounded-xl bg-black/25 p-1"
      >
        <button
          v-for="choice in [true, false]"
          :key="String(choice)"
          type="button"
          :aria-pressed="quick === choice"
          class="min-h-10 cursor-pointer rounded-lg text-[13px] font-medium text-zinc-300 hover:text-white aria-pressed:bg-[#3d3d46] aria-pressed:text-white"
          @click="
            quick = choice;
            variant = 0;
            result = undefined;
            job.message.value = '';
          "
        >
          {{ choice ? '빠른 추천' : '새 문장 생성' }}
        </button>
      </div>
      <p v-if="model === 'ideas'" class="text-xs leading-5 text-zinc-300">
        입력한 내용과 어울리는 문구를 골라 조합해요.
      </p>
      <p v-else-if="model" class="text-xs leading-5 text-zinc-300">
        한국어 문장을 새로 써요. 처음에는 수십 초가 걸릴 수 있어요.
      </p>
      <div v-if="draft" class="grid gap-2">
        <p v-if="basic" class="text-xs leading-5 text-amber-200">
          생성 결과가 원문과 맞지 않아 기본 문구로 제안해요.
        </p>
        <label class="grid gap-1.5 font-medium text-[#8bc7ff]"
          >제안 문구
          <textarea
            v-model="draft"
            rows="3"
            class="max-h-48 w-full break-keep wrap-anywhere resize-y rounded-xl border border-[#3182f6]/60 bg-[#3182f6]/5 p-3 text-base leading-6 font-normal text-zinc-100 sm:text-sm"
          />
        </label>
        <p v-if="changed" role="alert" class="text-amber-200">
          편집하던 내용이 바뀌었어요. 창을 닫고 다시 시도해 주세요.
        </p>
        <p v-else-if="tooLong" role="alert" class="text-amber-200">
          {{ meta.limit }}자 이내로 줄여 주세요.
        </p>
        <p v-else-if="conflict" role="alert" class="text-amber-200">
          영상 길이는 30초로 맞춰 주세요.
        </p>
        <p v-else class="text-xs leading-5 text-zinc-300">
          장소와 사실을 확인해 주세요. 문구를 고친 뒤 입력란에 적용할 수 있어요.
        </p>
      </div>
    </template>
    <DeviceRun :job="job">
      <div class="mt-1 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          :class="draft ? 'hype-secondary' : 'hype-primary'"
          :disabled="!input.trim() && !reference.trim()"
          @click="generate"
        >
          {{
            draft
              ? '다른 제안'
              : model === 'ideas'
                ? '추천 받기'
                : '문장 만들기'
          }}
        </button>
        <button
          v-if="draft"
          type="button"
          class="hype-primary"
          :disabled="
            !draft.trim() || tooLong || !!conflict || changed || disabled
          "
          @click="accept"
        >
          문구 적용
        </button>
      </div>
    </DeviceRun>
  </DeviceDialog>
</template>
