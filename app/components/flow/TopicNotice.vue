<script setup lang="ts">
defineProps<{ id: string; message: string; suggestion?: string }>();
const emit = defineEmits<{ use: [topic: string] }>();
</script>
<template>
  <div class="text-[15px] leading-relaxed font-medium break-keep">
    <p :id="id" role="alert" class="text-amber-200">{{ message }}</p>
    <button
      v-if="suggestion"
      type="button"
      class="mt-1 min-h-10 rounded-lg px-2 text-system-blue underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-system-blue"
      @click="emit('use', suggestion)"
    >
      ‘{{ suggestion }}’{{ suggestion.endsWith('골목') ? '으로' : '로' }} 바꾸기
    </button>
  </div>
</template>
