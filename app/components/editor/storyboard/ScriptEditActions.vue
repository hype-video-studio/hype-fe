<script setup lang="ts">
defineProps<{ error: string; saving: boolean; canSave: boolean }>();
const emit = defineEmits<{ cancel: []; save: [] }>();
</script>
<template>
  <div data-script-actions class="space-y-2">
    <p
      v-if="error"
      role="alert"
      class="text-xs leading-relaxed text-red-300 break-keep"
    >
      {{ error }}
    </p>
    <div class="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        class="min-h-9 cursor-pointer rounded-md px-3 text-xs text-(--edit-secondary) focus-visible:outline-(--edit-accent) disabled:opacity-45"
        @click="emit('cancel')"
        :disabled="saving"
      >
        취소</button
      ><button
        type="button"
        class="min-h-9 cursor-pointer rounded-md bg-(--edit-accent) px-3 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-45"
        @click="emit('save')"
        :disabled="saving || !canSave"
      >
        수정 완료
      </button>
    </div>
    <output
      v-if="saving"
      class="block text-right text-xs text-(--edit-secondary)"
      >저장 중…</output
    >
  </div>
</template>
