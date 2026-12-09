<script setup lang="ts">
import SiteFrame from '~/components/SiteFrame.vue';
</script>
<template>
  <SiteFrame
    ><NuxtPage :page-key="(route) => route.fullPath.split('#')[0]!"
  /></SiteFrame>
</template>
