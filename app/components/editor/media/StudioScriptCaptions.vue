<script setup lang="ts">
import { computed } from 'vue';
import { Pencil } from '@lucide/vue';
import { timecode, type ScriptCut, type ScriptDraft } from '#shared/studio';
import { storyboardPositions } from '#shared/storyboard';

const props = defineProps<{
  cuts: ScriptCut[];
  order: number[];
  active: number;
  draft: ScriptDraft | null;
  reordered: boolean;
  disabled: boolean;
}>();
defineEmits<{ edit: [index: number] }>();
const rows = computed(() =>
  storyboardPositions(props.cuts, props.order).map(({ index, start }) => {
    const cut = props.cuts[index];
    const draft = props.draft;
    return {
      index,
      start,
      end: start + cut.endSecond - cut.startSecond,
      title:
        draft?.kind === 'cut' && draft.values.startSecond === cut.startSecond
          ? draft.values.title
          : cut.title
    };
  })
);
</script>

<template>
  <section
    class="min-h-0 flex-1 overflow-y-auto px-3 pb-3 text-[13px] leading-relaxed break-keep"
    aria-label="기본 자막 편집"
  >
    <h3 class="text-sm font-semibold">컷별 기본 자막</h3>
    <p class="mt-1 text-(--edit-secondary)">
      컷 제목이 기본 자막이에요. 아래 문구를 누르면 대본에서 함께 수정할 수
      있어요.
    </p>
    <p
      v-if="draft || reordered"
      role="status"
      class="mt-2 text-system-blue-contrast"
    >
      {{
        reordered
          ? '컷 순서를 저장하거나 취소한 뒤 수정해 주세요.'
          : '대본에서 수정 중인 내용을 저장하거나 취소해 주세요.'
      }}
    </p>
    <ol
      aria-label="기본 자막 목록"
      class="my-2 divide-y divide-(--edit-separator)"
    >
      <li v-for="(row, slot) in rows" :key="row.index">
        <button
          type="button"
          :aria-current="row.index === active ? 'true' : undefined"
          :disabled="disabled || !!draft || reordered"
          class="group flex w-full cursor-pointer items-center gap-2 rounded-sm py-2.5 text-left hover:bg-white/5 disabled:cursor-default"
          @click="$emit('edit', row.index)"
        >
          <span class="min-w-0 flex-1">
            <span
              class="block text-xs tabular-nums text-(--edit-secondary) group-aria-current:text-system-blue-contrast"
            >
              {{ slot + 1 }}컷 · {{ timecode(row.start) }}–{{
                timecode(row.end)
              }}
            </span>
            <span class="mt-1 block text-sm wrap-anywhere">{{
              row.title
            }}</span>
          </span>
          <Pencil
            :size="14"
            aria-hidden="true"
            class="shrink-0 text-system-blue-contrast group-disabled:opacity-40"
          />
          <span class="sr-only">수정</span>
        </button>
      </li>
    </ol>
    <p class="text-(--edit-secondary)">
      영상을 만든 뒤에는 여기서 자막 문구와 시간을 따로 바꾸거나 SRT·VTT 파일을
      불러올 수 있어요.
    </p>
  </section>
</template>
