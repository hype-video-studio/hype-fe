<script setup lang="ts">
import { computed } from 'vue';
import { studioEditorHref } from '#shared/studio';
import ProjectLibrary from '~/components/home/ProjectLibrary.vue';
import NewProject from '~/components/home/NewProject.vue';
const route = useRoute();
const trash = route.query.trash === '1';
const { data, refresh } = await useFetch('/api/recent', {
  query: { page: 1, trash }
});
const recent = computed(() =>
  data.value?.kind === 'ready' && !trash ? data.value.items[0] : null
);
const resume = computed(() =>
  recent.value
    ? {
        title: recent.value.title,
        href: recent.value.status
          ? studioEditorHref(recent.value.id)
          : '/flow/' + recent.value.id
      }
    : undefined
);
</script>
<template>
  <div class="mx-auto w-full max-w-[1210px]">
    <NewProject :guest="!data || data.kind === 'login'" :resume="resume" />
    <ProjectLibrary
      v-if="data && data.kind !== 'login'"
      :initial="data"
      @changed="refresh()"
      :initial-trash="trash"
    />
  </div>
</template>
