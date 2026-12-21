<script setup lang="ts">
import { computed } from 'vue';
import type { RecentResult } from '#shared/types/recent';
import ProjectLibrary from '~/components/home/ProjectLibrary.vue';
import NewProject from '~/components/home/NewProject.vue';
const route = useRoute();
const trash = computed(() => route.query.trash === '1');
const page = computed(() => {
  const raw = route.query.recentPage;
  const number = typeof raw === 'string' ? Number(raw) : 1;
  return Number.isInteger(number) && number >= 1 && number <= 2147483647
    ? number
    : 1;
});
const initialTrash = trash.value;
// ProjectLibrary refreshes subsequent pages without rebuilding its selection.
const { data, refresh } = await useFetch('/api/recent', {
  query: { page: page.value, trash: initialTrash }
});
const unavailable: RecentResult = { kind: 'error' };
</script>
<template>
  <div class="min-w-0">
    <NewProject :guest="!data || data.kind === 'login'" />
    <ProjectLibrary
      :initial="data ?? unavailable"
      :initial-page="page"
      @changed="refresh()"
      :initial-trash="trash"
    />
  </div>
</template>
