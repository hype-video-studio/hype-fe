<script setup lang="ts">
import SiteFrame from '~/components/SiteFrame.vue';
import { defineAsyncComponent } from 'vue';
import type { RouteLocationNormalizedLoaded } from 'vue-router';

const Project = defineAsyncComponent(() => import('~/pages/flow/[id].vue'));
function projectId(route: RouteLocationNormalizedLoaded) {
  const id =
    route.name === 'flow-id'
      ? route.params.id
      : route.name === 'edit'
        ? route.query.flow
        : undefined;
  return typeof id === 'string' && id ? id : undefined;
}
// Keep a project mounted while its conversation docks into the editor.
function pageKey(route: RouteLocationNormalizedLoaded) {
  if (route.name === 'index') return 'index';
  const id = projectId(route);
  if (id) return 'project:' + id;
  return route.fullPath.split('#')[0]!;
}
</script>
<template>
  <SiteFrame>
    <NuxtPage v-slot="{ Component, route }" :page-key="pageKey">
      <Project
        v-if="projectId(route)"
        :id="projectId(route)!"
        :editing="route.name === 'edit'"
      />
      <component v-else :is="Component" />
    </NuxtPage>
  </SiteFrame>
</template>
