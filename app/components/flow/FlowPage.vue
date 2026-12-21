<script setup lang="ts">
import FlowWorkspace from '~/components/flow/FlowWorkspace.vue';
const props = defineProps<{ id: string; editing?: boolean }>();
const { data, error } = await useFetch('/api/workspace', {
  query: { id: props.id, editing: !!props.editing }
});
if (error.value)
  throw createError({
    statusCode: error.value.statusCode,
    message: '저장된 주제를 불러오지 못했습니다.'
  });
if (data.value && 'redirect' in data.value)
  await navigateTo(data.value.redirect, { replace: true });
</script>
<template>
  <FlowWorkspace
    v-if="data && 'view' in data"
    :id="id"
    :initial="data.view"
    :initial-ideas="data.ideas"
    :thread="data.thread"
    :saved-notice="data.savedNotice"
    :editing="editing"
  />
</template>
