<script setup lang="ts">
import { ref, useId } from 'vue';
import { X } from '@lucide/vue';
defineProps<{ title: string; locked?: boolean }>();
const emit = defineEmits<{ closed: [] }>();
const modal = ref<HTMLDialogElement>();
const body = ref<HTMLDivElement>();
const actions = ref<HTMLDivElement>();
const heading = useId();
function open() {
  if (!modal.value?.open) modal.value?.showModal();
}
function close() {
  modal.value?.close();
}
function top() {
  if (body.value) body.value.scrollTop = 0;
}
defineExpose({ open, close, top });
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
      <header
        class="flex shrink-0 items-center justify-between gap-3 px-5 pt-4 pb-2 sm:px-6"
      >
        <h2
          :id="heading"
          class="text-[19px] leading-7 font-semibold tracking-tight"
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
      <div ref="body" class="min-h-0 overflow-y-auto overscroll-contain">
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
