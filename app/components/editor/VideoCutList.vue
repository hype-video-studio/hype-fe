<script setup lang="ts">
import { computed } from 'vue';
import { usd, type VideoCut } from '~/utils/external-video';

const props = defineProps<{
  cuts: VideoCut[];
  source: (index: number) => string;
  unit?: number;
  readonly?: boolean;
  finished?: number;
}>();
const picked = defineModel<number[]>({ required: true });
const all = computed(() => picked.value.length === props.cuts.length);
</script>
<template>
  <fieldset class="grid min-w-0 gap-1">
    <legend class="sr-only">생성할 컷</legend>
    <div
      v-if="!readonly"
      class="mb-1 flex items-center justify-between text-[13px]"
    >
      <strong>{{ picked.length }} / {{ cuts.length }}컷 선택</strong>
      <button
        type="button"
        class="min-h-8 cursor-pointer px-1 font-medium text-[#9acfff]"
        @click="picked = all ? [] : cuts.map((c) => c.index)"
      >
        {{ all ? '전체 해제' : '전체 선택' }}
      </button>
    </div>
    <div
      v-for="(cut, i) of cuts"
      :key="cut.index"
      class="grid min-w-0 gap-1 rounded-xl border border-white/10 px-2.5 py-2"
      :class="!readonly && picked.includes(cut.index) ? 'bg-white/[0.045]' : ''"
    >
      <component
        :is="readonly ? 'div' : 'label'"
        class="flex min-w-0 items-center gap-2.5"
        :class="!readonly && 'cursor-pointer'"
      >
        <input
          v-if="!readonly"
          v-model="picked"
          type="checkbox"
          :value="cut.index"
          :aria-label="cut.index + 1 + '번 컷 선택'"
          class="size-4 shrink-0 accent-[#2682d9]"
        />
        <img
          class="h-12 w-7 shrink-0 rounded bg-black object-cover"
          :src="source(cut.index)"
          alt=""
        />
        <span class="min-w-0 flex-1 leading-5">
          <span class="block truncate text-[13px] font-medium"
            >{{ cut.index + 1 }}. {{ cut.title }}</span
          >
          <span class="block text-xs text-zinc-300"
            >{{ cut.upload ? '내 자료 · ' : '' }}{{ cut.seconds }}초<template
              v-if="unit && cut.billableSeconds !== cut.seconds"
            >
              · {{ cut.billableSeconds }}초 생성 후
              {{
                cut.billableSeconds < cut.seconds ? '늘림' : '자름'
              }}</template
            ></span
          >
        </span>
        <span
          v-if="finished != null && i < finished"
          class="shrink-0 text-xs font-medium text-emerald-300"
          >수신 완료</span
        >
        <span
          v-else-if="unit"
          class="shrink-0 text-[13px] tabular-nums text-zinc-200"
          >{{ usd(unit * cut.billableSeconds) }}</span
        >
      </component>
      <details class="min-w-0 text-xs" v-if="cut.prompt">
        <summary class="cursor-pointer py-1 text-[#a9d4ff]">
          {{ unit ? '전송할 사진과 지시문' : '참조 사진과 지시문' }}
        </summary>
        <div class="grid justify-items-center gap-2 py-2">
          <img
            class="max-h-60 aspect-9/16 rounded-md object-cover"
            :src="source(cut.index)"
            :alt="cut.index + 1 + '번 컷 참조 사진'"
          />
          <p
            class="w-full leading-relaxed whitespace-pre-line text-zinc-300 [overflow-wrap:anywhere]"
          >
            {{ cut.prompt }}
          </p>
        </div>
      </details>
    </div>
  </fieldset>
</template>
