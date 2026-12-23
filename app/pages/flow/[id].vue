<script setup lang="ts">
import FlowPage from '~/components/flow/FlowPage.vue';
defineProps<{ id: string; editing: boolean }>();
</script>
<template><FlowPage :id="id" :editing="editing" /></template>
