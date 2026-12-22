<script setup lang="ts">
import {
  initialWorkspace,
  useWorkspace
} from '~/composables/flow/useWorkspace';
import FlowWorkspace from '~/components/flow/FlowWorkspace.vue';
const props = defineProps<{ id: string; editing?: boolean }>();
const initial = inject(initialWorkspace, null);
const { data, error } =
  props.editing &&
  initial?.id === props.id &&
  (import.meta.server || useNuxtApp().isHydrating)
    ? initial.result
    : await useWorkspace(props.id, !!props.editing, useRoute().query.version);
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
    :initial-production="data.production"
    :initial-editor="data.editor"
    :initial-ideas="data.ideas"
    :thread="data.thread"
    :saved-notice="data.savedNotice"
    :editing="editing"
  />
</template>
