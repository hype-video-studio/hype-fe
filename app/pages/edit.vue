<script setup lang="ts">
import FlowPage from '~/components/flow/FlowPage.vue';
import SampleEditor from '~/components/editor/SampleEditor.vue';
definePageMeta({ key: (route) => '/edit:' + String(route.query.flow ?? '') });
const flow = useRoute().query.flow;
if (flow !== undefined && (typeof flow !== 'string' || !flow))
  await navigateTo('/', { replace: true });
</script>
<template>
  <SampleEditor v-if="flow === undefined" /><FlowPage
    v-else-if="typeof flow === 'string' && flow"
    :id="flow"
    editing
  />
</template>
