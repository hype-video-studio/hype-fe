<script setup lang="ts">
import FlowPage from '~/components/flow/FlowPage.vue';
const route = useRoute();
</script>
<template><FlowPage :id="String(route.params.id)" /></template>
