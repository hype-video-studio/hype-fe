<script setup lang="ts">
import {
  editorTitle,
  initialWorkspace,
  useWorkspace,
  workspaceTitle
} from '~/composables/flow/useWorkspace';
import SiteHeader from '~/components/SiteHeader.vue';
const {
  public: { appUrl }
} = useRuntimeConfig();
const shareImage = new URL('/opengraph-image.jpg', appUrl).href;
useSeoMeta({ ogImage: shareImage, twitterImage: shareImage });
const formResult = useState<{ error: string; suggestion?: string } | undefined>(
  'submitted-flow',
  () => useRequestEvent()?.context.flowForm
);
provide('flow-form-result', formResult.value);
// A direct editor request needs the same data in the header and in the page.
const route = useRoute();
const id = route.name === 'edit' && !useError().value ? route.query.flow : null;
const title = shallowRef('');
provide(editorTitle, title);
let account: { email: string | null } | undefined;
if (typeof id === 'string' && id) {
  const accountRead = useAccount();
  const result = await useWorkspace(id, true, route.query.version);
  const data = result.data.value;
  if (data && 'view' in data) title.value = workspaceTitle(data.view);
  provide(initialWorkspace, { id, result });
  account = (await accountRead).data.value;
}
</script>
<template>
  <SiteHeader :editor-title="title" :initial-account="account" />
  <div
    class="flex min-h-0 min-w-0 flex-1 flex-col bg-surface-outer p-3 has-[[data-mobile-tool]]:p-0"
  >
    <main
      class="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain rounded-[12px] has-[[data-mobile-tool]]:rounded-none bg-[#17171c] px-4 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] [scrollbar-color:rgb(216_223_237_/_30%)_transparent] [scrollbar-gutter:stable] has-[[data-edit-workspace]]:[scrollbar-gutter:auto] has-[[data-edit-workspace]]:p-0 has-[[data-planning-footer]]:p-0 has-[[data-planning-footer]]:overflow-clip has-[[data-planning-footer]]:[scrollbar-gutter:auto] has-[[data-presentation]]:p-0 motion-safe:has-[[data-presentation]]:scroll-smooth has-[[data-presentation]]:[container-type:size] has-[[data-presentation]]:[scrollbar-gutter:auto] [scrollbar-width:thin] sm:px-5 sm:pt-10 sm:pb-[max(40px,env(safe-area-inset-bottom))]"
    >
      <div
        class="relative flex min-w-0 flex-1 flex-col has-[[data-mobile-tool]]:min-h-0"
      >
        <slot />
      </div>
    </main>
  </div>
</template>
