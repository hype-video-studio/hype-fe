<script setup lang="ts">
import { ref, useId } from 'vue';
const direction = defineModel<string>({ required: true });
defineProps<{ disabled: boolean; example?: string }>();
const id = useId();
const field = ref<HTMLTextAreaElement>();
defineExpose({ focus: () => field.value?.focus() });
</script>
<template>
  <div class="mx-auto w-full max-w-[824px] pb-3">
    <div class="mb-2 flex items-baseline justify-between gap-3">
      <label :for="id" class="font-semibold text-slate-100"
        >추가 지시
        <span class="ml-1 text-sm font-normal text-slate-300">선택 사항</span>
      </label>
      <span class="text-sm tabular-nums text-slate-300"
        >{{ direction.length }}/300</span
      >
    </div>
    <textarea
      ref="field"
      v-model="direction"
      :id="id"
      :aria-describedby="id + '-hint'"
      :readonly="disabled"
      maxlength="300"
      rows="2"
      :placeholder="example || '첫 장면은 넓게, 마지막은 천천히 줌인해 주세요.'"
      class="block max-h-40 min-h-20 w-full resize-y rounded-2xl bg-[#1e2127] px-4 py-3 text-base leading-6 text-white ring-1 ring-inset ring-white/20 outline-none placeholder:text-[#aab2c0] focus:ring-2 focus:ring-sky-300"
    />
    <p
      :id="id + '-hint'"
      class="mt-2 text-sm leading-relaxed break-keep text-slate-300"
    >
      <template v-if="example"
        >후보에 있는 장소를 첫 장면이나 마지막 장면으로 지정하면 위 카드에서
        순서를 확인할 수 있어요.
      </template>
      <template v-else
        >외부 AI에는 여행 장면의 구도, 속도, 분위기 등 인식된 연출 조건만
        전달해요.
      </template>
      추가 지시는 선택한 기획안의 대본과 함께 저장해요.
    </p>
  </div>
</template>
