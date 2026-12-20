<script setup lang="ts">
import { ref, computed, nextTick, onMounted, watch, useId } from 'vue';
import { PenLine, X } from '@lucide/vue';
import {
  durationConflict,
  asThirtySeconds,
  travelNotice,
  needsDestination,
  destinationError
} from '#shared/prompt';
const notice = useId();

const props = defineProps<{
  id: string;
  prompt: string;
  busy: boolean;
  compact?: boolean;
}>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const modal = ref<HTMLDialogElement>(),
  field = ref<HTMLTextAreaElement>();
const value = ref(props.prompt),
  error = ref(''),
  saving = ref(false);
const conflict = computed(() => durationConflict(value.value));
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
  modal.value?.showModal();
  await nextTick();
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
    if (await needsDestination(result)) {
      error.value = destinationError;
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
  <div
    class="relative"
    :class="
      compact
        ? ''
        : 'inline-flex min-h-14 w-full min-w-0 items-center gap-3 rounded-[28px] bg-[#1e2127] py-2.5 pr-2.5 pl-5 text-left shadow-[0_8px_24px_rgba(0,0,0,0.35)] ring-1 ring-white/[0.06] hover:ring-white/25 sm:w-auto sm:flex-1'
    "
  >
    <span v-if="!compact" class="flex-1 truncate text-[#aab2c0]">{{
      value
    }}</span>
    <button
      type="button"
      class="flex shrink-0 cursor-pointer items-center gap-2 text-sm text-zinc-100 after:absolute after:inset-0"
      :class="compact ? 'hype-secondary' : 'rounded-full bg-white/10 px-3 py-2'"
      @click="open"
      :disabled="busy"
    >
      <PenLine :size="15" />이 기획 수정
    </button>
  </div>
  <dialog
    ref="modal"
    class="fixed inset-0 m-auto w-[min(520px,92vw)] rounded-2xl border border-white/15 p-5 sm:p-6"
    aria-labelledby="revise-heading"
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
        :aria-describedby="notice"
        :aria-invalid="error === destinationError || undefined"
        :readonly="saving"
        v-model="value"
        class="w-full rounded-xl border border-white/30 p-3 leading-relaxed"
        aria-label="수정할 영상 주제"
        rows="4"
        required
        maxlength="2000"
      />
      <p
        :id="notice"
        :role="error === destinationError ? 'alert' : undefined"
        class="text-[15px] leading-relaxed break-keep"
        :class="
          error === destinationError ? 'text-amber-200' : 'text-slate-300'
        "
      >
        {{ error === destinationError ? error : travelNotice }}
      </p>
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
        v-if="error && error !== destinationError"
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
