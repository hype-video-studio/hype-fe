<script setup lang="ts">
import { computed } from 'vue';
import { studioEditorHref } from '#shared/studio';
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
const recent = computed(() =>
  data.value?.kind === 'ready' && !initialTrash && !trash.value
    ? data.value.items[0]
    : null
);
const resume = computed(() =>
  recent.value
    ? {
        title: recent.value.title,
        href: recent.value.status
          ? studioEditorHref(recent.value.id)
          : '/flow/' + encodeURIComponent(recent.value.id)
      }
    : undefined
);
</script>
<template>
  <div class="min-w-0">
    <NewProject :guest="!data || data.kind === 'login'" :resume="resume" />
    <ProjectLibrary
      :initial="data ?? unavailable"
      :initial-page="page"
      @changed="refresh()"
      :initial-trash="trash"
    />
  </div>
</template>
