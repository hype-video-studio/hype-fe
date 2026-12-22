<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
const SampleEditor = defineAsyncComponent(
  () => import('~/components/editor/SampleEditor.vue')
);
const route = useRoute();
const flow = route.query.flow;
if (flow !== undefined && (typeof flow !== 'string' || !flow))
  await navigateTo('/', { replace: true });
</script>
<template>
  <SampleEditor v-if="flow === undefined" />
</template>
