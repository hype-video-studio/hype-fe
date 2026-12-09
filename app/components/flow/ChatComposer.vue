<script setup lang="ts">
import { shallowRef, useId, computed } from 'vue';
import { ArrowUp, LoaderCircle } from '@lucide/vue';
import { useStartFlow } from '~/composables/useStartFlow';
type ChatComposerProps = {
  busy: boolean;
};
const props = defineProps<ChatComposerProps>();
const { error, pending, submit } = useStartFlow('composer');
const inputId = useId();
const value = shallowRef('');
const prompt = computed(() => value.value.trim());
const canSubmit = computed(
  () => prompt.value.length > 0 && !props.busy && !pending.value
);
function handleKeyDown(event: KeyboardEvent) {
  // Ignore Enter while a Korean IME composition is still in progress.
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (canSubmit.value)
      (event.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
  }
}
</script>
<template>
  <form
    method="post"
    @submit="submit"
    class="flex items-end gap-2 rounded-[28px] bg-[#1e2127] p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] ring-1 ring-white/[0.06]"
  >
    <label :for="inputId" class="sr-only">영상 주제</label
    ><textarea
      :id="inputId"
      name="prompt"
      :rows="1"
      :value="value"
      placeholder="만들고 싶은 영상의 주제를 입력하세요"
      @input="
        (event) => (value = (event.currentTarget as HTMLInputElement).value)
      "
      @keydown="handleKeyDown"
      class="max-h-52 min-h-9 flex-1 resize-none bg-transparent px-3 py-1.5 text-base leading-6 text-slate-100 outline-none field-sizing-content placeholder:text-slate-500"
    /><button
      type="submit"
      :disabled="!canSubmit"
      aria-label="아이디어 발굴하기"
      class="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e2127] focus-visible:outline-none disabled:opacity-25"
    >
      <LoaderCircle
        v-if="busy || pending"
        class="size-4.5 animate-spin"
      /><ArrowUp v-else class="size-4.5" :strokeWidth="2.5" />
    </button>
  </form>
  <p v-if="!pending && error" role="alert" class="mt-2 text-sm text-red-300">
    {{ error }}
  </p>
</template>
