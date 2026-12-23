<script setup lang="ts">
import FlowWorkspace from '~/components/flow/FlowWorkspace.vue';
const props = defineProps<{ id: string; editing?: boolean }>();
const workspace = useWorkspaceStore();
await workspace.open(props.id, !!props.editing, useRoute().query.version);
const data = workspace.snapshot;
if (data && 'redirect' in data)
  await navigateTo(data.redirect, { replace: true });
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
