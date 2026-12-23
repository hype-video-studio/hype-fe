<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue';
import { directionError } from '#shared/prompt';
const direction = defineModel<string>({ required: true });
const props = defineProps<{
  disabled: boolean;
  example?: string;
  showHint?: boolean;
  invalid?: boolean;
}>();
const id = useId();
const field = ref<HTMLTextAreaElement>();
const group = ref<HTMLElement>();
function showDirection() {
  if (field.value?.matches(':focus')) {
    group.value?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
// Keep the hint visible as the textarea grows or the route preview wraps.
watch(direction, showDirection, { flush: 'post' });
watch(
  () => props.invalid,
  async (invalid) => {
    if (!invalid) return;
    // The music step closes and the hidden planning board becomes visible in the same update.
    await nextTick();
    if (!props.invalid) return;
    field.value?.focus({ preventScroll: true });
    showDirection();
  },
  { flush: 'post' }
);
</script>
<template>
  <div ref="group" class="group min-w-0 scroll-mb-2">
    <div
      class="flex min-h-14 items-end gap-2 rounded-[28px] bg-[#1e2127] px-5 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] ring-1 ring-white/15 hover:ring-white/25 focus-within:ring-system-blue"
      :class="{ 'ring-amber-300': invalid }"
    >
      <textarea
        ref="field"
        v-model="direction"
        :id="id"
        aria-label="추가 지시"
        :aria-describedby="id + '-hint'"
        :aria-invalid="invalid || undefined"
        :readonly="disabled"
        maxlength="300"
        rows="1"
        @focus="showDirection"
        placeholder="추가 지시를 입력하세요"
        class="max-h-36 min-h-9 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-base leading-6 text-slate-100 field-sizing-content placeholder:text-[#aab2c0] focus-visible:outline-none!"
      />
      <span
        v-if="direction.length"
        class="shrink-0 py-2 text-xs tabular-nums text-slate-300"
        >{{ direction.length }}/300</span
      >
    </div>
    <p
      v-if="invalid"
      :id="id + '-hint'"
      role="alert"
      class="mt-2 px-3 text-sm leading-relaxed break-keep text-amber-200"
    >
      {{ directionError }}
    </p>
    <p
      v-else
      :id="id + '-hint'"
      class="text-sm leading-relaxed break-keep text-slate-300"
      :class="
        showHint
          ? 'mt-2 px-3'
          : 'sr-only group-focus-within:not-sr-only group-focus-within:mt-2 group-focus-within:px-3'
      "
    >
      <template v-if="example">{{
        direction.trim()
          ? '기획안을 선택하면 추가 지시도 함께 저장돼요.'
          : '“' + example + '”처럼 적어 보세요.'
      }}</template>
      <template v-else>원하는 구도, 속도, 분위기를 적어 주세요.</template>
    </p>
  </div>
</template>
