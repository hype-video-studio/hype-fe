<script setup lang="ts">
import { ref, computed, nextTick, onMounted, watch, useId } from 'vue';
import { PenLine, X } from '@lucide/vue';
import {
  durationConflict,
  asThirtySeconds,
  isTopicError,
  topicIssue,
  type TopicNotice as Notice
} from '#shared/prompt';
import TopicNotice from './TopicNotice.vue';
const notice = useId();

const props = defineProps<{
  id: string;
  prompt: string;
  busy: boolean;
  showLabel?: boolean;
  savedNotice?: Notice | null;
}>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const modal = ref<HTMLDialogElement>(),
  field = ref<HTMLTextAreaElement>();
const editing = ref(false);
const value = ref(props.prompt),
  error = ref(''),
  saving = ref(false);
const conflict = computed(() => durationConflict(value.value));
const rejectedTopic = computed(() => isTopicError(error.value));
const suggestion = ref<string>();
const key = 'hype-revise:' + props.id;
onMounted(() => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (saved?.base === props.prompt && typeof saved.value === 'string')
      value.value = saved.value.slice(0, 2000);
  } catch {}
});
watch(value, (text) => {
  error.value = '';
  suggestion.value = undefined;
  try {
    if (text === props.prompt) sessionStorage.removeItem(key);
    else
      sessionStorage.setItem(
        key,
        JSON.stringify({ base: props.prompt, value: text })
      );
  } catch {}
});
async function open() {
  const saved = value.value === props.prompt ? props.savedNotice : null;
  error.value = saved?.error ?? '';
  suggestion.value = saved?.suggestion;
  editing.value = true;
  await nextTick();
  modal.value?.showModal();
  field.value?.focus();
}
async function submit() {
  const prompt = value.value.trim();
  if (
    !prompt ||
    prompt === props.prompt ||
    conflict.value ||
    props.busy ||
    saving.value
  )
    return;
  saving.value = true;
  try {
    const result = await fetch(
      apiBaseUrl + '/api/flows/' + props.id + '/prompt',
      {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, previous: props.prompt })
      }
    );
    const issue = await topicIssue(result);
    if (issue) {
      error.value = issue.error;
      suggestion.value = issue.suggestion;
      saving.value = false;
      field.value?.focus();
      return;
    }
    if (!result.ok)
      throw Error(
        result.status === 409
          ? '다른 창에서 이 작업을 바꿨어요. 새로고침하여 확인해 주세요.'
          : '주제를 수정할 수 없어요. 잠시 후 다시 시도해 주세요.'
      );
    try {
      sessionStorage.removeItem(key);
    } catch {}
    window.location.reload();
  } catch (e) {
    error.value = e instanceof Error ? e.message : '주제를 저장하지 못했어요.';
    saving.value = false;
  }
}
</script>
<template>
  <button
    type="button"
    aria-label="주제 수정"
    title="주제 수정"
    class="inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-sm text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50"
    :class="{ 'bg-white/10 px-4': showLabel }"
    @click="open"
    :disabled="busy"
  >
    <PenLine :size="17" aria-hidden="true" />
    <span v-if="showLabel">주제 수정</span>
  </button>
  <dialog
    v-if="editing"
    ref="modal"
    class="fixed inset-0 m-auto w-[min(520px,92vw)] rounded-2xl border border-white/15 p-5 sm:p-6"
    aria-labelledby="revise-heading"
    @close="editing = false"
    @cancel="saving && $event.preventDefault()"
  >
    <form class="grid gap-4" @submit.prevent="submit">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold" id="revise-heading">
          이 작업의 주제 수정
        </h2>
        <button
          type="button"
          aria-label="주제 수정 닫기"
          @click="modal?.close()"
          :disabled="saving"
          class="grid size-10 place-items-center"
        >
          <X :size="20" />
        </button>
      </div>
      <p class="text-sm text-zinc-300">
        새 기획안 세 가지를 받으면 선택한 장소와 음악, 추가 지시가 초기화돼요.
      </p>
      <textarea
        ref="field"
        :aria-describedby="rejectedTopic ? notice : undefined"
        :aria-invalid="rejectedTopic || undefined"
        :readonly="saving"
        v-model="value"
        class="w-full rounded-xl border border-white/30 p-3 leading-relaxed"
        aria-label="수정할 영상 주제"
        rows="4"
        required
        maxlength="2000"
      />
      <TopicNotice
        v-if="rejectedTopic"
        :id="notice"
        :message="error"
        :suggestion="suggestion"
        @use="
          value = $event;
          field?.focus();
        "
      />
      <p v-if="conflict" role="alert" class="text-sm text-amber-100">
        지금은 30초 영상만 만들 수 있어요.
        <button
          type="button"
          class="underline"
          @click="value = asThirtySeconds(value)"
        >
          30초로 변경
        </button>
      </p>
      <p
        v-if="error && !rejectedTopic"
        role="alert"
        class="text-sm text-rose-200"
      >
        {{ error }}
      </p>
      <div class="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          class="hype-secondary"
          @click="
            value = prompt;
            modal?.close();
          "
          :disabled="saving"
        >
          취소
        </button>
        <button
          type="submit"
          class="hype-primary"
          :disabled="
            saving || !value.trim() || value.trim() === prompt || !!conflict
          "
        >
          {{ saving ? '주제 저장 중…' : '기획안 다시 받기' }}
        </button>
      </div>
    </form>
  </dialog>
</template>
