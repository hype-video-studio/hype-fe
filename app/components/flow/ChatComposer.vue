<script setup lang="ts">
import { ref, watch, useId } from 'vue';
import { ArrowUp, LoaderCircle } from '@lucide/vue';
import { useStartFlow } from '~/composables/useStartFlow';
const props = defineProps<{
  busy: boolean;
  guest?: boolean;
  seed?: string;
  label?: string;
}>();
const { error, pending, submit, savedHref } = useStartFlow('composer');
const field = useId(),
  box = ref<HTMLTextAreaElement>();
const value = ref(props.seed ?? '');
watch(value, () => {
  savedHref.value = '';
  error.value = '';
});
function enter(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && !e.shiftKey) {
    e.preventDefault();
    if (value.value.trim())
      (e.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
  }
}
async function send(event: SubmitEvent) {
  if (!value.value.trim() || props.busy || pending.value) return;
  if (savedHref.value) {
    window.location.assign(savedHref.value);
    return;
  }
  if (props.guest) {
    document.querySelector<HTMLDialogElement>('#login-dialog')?.showModal();
    return;
  }
  if (!(await submit(event)) && error.value) box.value?.focus();
}
function setTopic(text: string) {
  value.value = text;
  box.value?.focus();
}
const previousTopic = ref<string>();
function useExample(text: string) {
  if (pending.value || props.busy) return;
  if (value.value && text !== value.value) previousTopic.value = value.value;
  setTopic(text);
  box.value?.scrollIntoView({ block: 'center' });
}
defineExpose({ setTopic, useExample });
</script>
<template>
  <form method="post" @submit.prevent="send">
    <label :for="field" class="sr-only">영상 주제</label>
    <div
      class="grid grid-cols-[1fr_auto] items-center gap-1 rounded-[26px] border border-white/15 bg-[#242428] px-4 py-3 shadow-lg focus-within:border-white/35"
    >
      <textarea
        ref="box"
        :id="field"
        :aria-describedby="error ? field + '-notice' : undefined"
        :aria-invalid="!!error || undefined"
        v-model="value"
        :readonly="pending"
        name="prompt"
        rows="1"
        required
        maxlength="2000"
        @keydown="enter"
        placeholder="무엇이든 이야기해 보세요"
        class="col-span-2 max-h-52 min-h-10 min-w-0 resize-none bg-transparent px-1 py-1 text-base leading-6 text-slate-100 field-sizing-content placeholder:text-[#9ba7b9] focus-visible:outline-none!"
      />
      <button
        type="submit"
        :aria-label="
          pending
            ? '저장 중'
            : savedHref
              ? '저장한 기획안 열기'
              : (label ?? '아이디어 발굴하기')
        "
        :title="
          savedHref ? '저장한 기획안 열기' : (label ?? '아이디어 발굴하기')
        "
        :disabled="!value.trim() || busy || pending"
        class="col-start-2 flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e2127] disabled:opacity-25"
      >
        <LoaderCircle
          v-if="pending || busy"
          class="size-4.5 animate-spin motion-reduce:animate-none"
        />
        <ArrowUp v-else class="size-4.5" :strokeWidth="2.5" />
      </button>
    </div>
    <p v-if="savedHref" role="status" class="mt-2 text-sm text-sky-200">
      주제를 저장했어요.
      <a :href="savedHref" class="font-semibold underline underline-offset-4"
        >저장한 기획안 열기</a
      >
    </p>
    <p v-if="previousTopic" class="mt-2 text-center text-sm text-zinc-300">
      예시를 입력했어요.
      <button
        type="button"
        class="min-h-9 text-sky-200 underline underline-offset-4"
        @click="
          setTopic(previousTopic);
          previousTopic = undefined;
        "
      >
        이전 주제로 되돌리기
      </button>
    </p>
    <p
      v-if="error"
      :id="field + '-notice'"
      role="alert"
      class="mt-2 text-sm text-red-300"
    >
      {{ error }}
    </p>
  </form>
</template>
