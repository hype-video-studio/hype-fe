<script setup lang="ts">
import { ref, useId } from 'vue';
import { ArrowLeft, X } from '@lucide/vue';
defineProps<{ title: string; locked?: boolean; back?: string }>();
const emit = defineEmits<{ closed: []; back: [] }>();
const modal = ref<HTMLDialogElement>();
const body = ref<HTMLDivElement>();
const actions = ref<HTMLDivElement>();
const heading = useId();
const titleElement = ref<HTMLHeadingElement>();
function open() {
  if (!modal.value?.open) modal.value?.showModal();
}
function close() {
  modal.value?.close();
}
function top() {
  if (body.value) body.value.scrollTop = 0;
}
function showPage() {
  top();
  titleElement.value?.focus({ preventScroll: true });
}
defineExpose({ open, close, top, showPage });
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="modal"
      :aria-labelledby="heading"
      class="fixed inset-0 m-auto max-h-[90dvh] w-[min(532px,calc(100vw-24px))] flex-col overflow-hidden rounded-[22px] border border-white/10 text-left text-sm text-zinc-100 shadow-2xl shadow-black/50 open:flex"
      @keydown.stop
      @cancel="locked && $event.preventDefault()"
      @close="emit('closed')"
    >
      <header class="flex shrink-0 items-center gap-2 px-5 pt-4 pb-2 sm:px-6">
        <button
          v-if="back"
          type="button"
          :aria-label="back"
          class="-ml-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10"
          @click="emit('back')"
        >
          <ArrowLeft :size="20" aria-hidden="true" />
        </button>
        <h2
          :id="heading"
          ref="titleElement"
          tabindex="-1"
          class="mr-auto text-[19px] leading-7 font-semibold tracking-tight focus:outline-none"
        >
          {{ title }}
        </h2>
        <button
          class="-mr-2 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-300 hover:bg-white/10"
          type="button"
          aria-label="닫기"
          :disabled="locked"
          @click="close"
        >
          <X aria-hidden="true" :size="20" />
        </button>
      </header>
      <!-- Keep visually hidden controls in the scrolling body. Focusing a
           radio below the fold must not scroll the header and footer away. -->
      <div
        ref="body"
        class="relative min-h-0 overflow-y-auto overscroll-contain"
      >
        <div
          class="grid min-w-0 gap-4 px-5 pt-1 pb-5 sm:px-6 sm:pb-6 [&_.hype-primary]:transition-none!"
        >
          <slot :actions="actions" />
        </div>
      </div>
      <div
        ref="actions"
        class="grid shrink-0 border-t border-white/10 px-5 py-3 empty:hidden sm:px-6"
      />
    </dialog>
  </Teleport>
</template>
