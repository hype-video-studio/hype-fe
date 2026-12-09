<script setup lang="ts">
import { computed } from 'vue';

import type { RecentResult } from '#shared/types/recent';
import { studioEditorHref, studioUrl, type StudioView } from '#shared/studio';
import DeleteHypeButton from '~/components/home/DeleteHypeButton.vue';
import HypeCardLogo from '~/components/home/HypeCardLogo.vue';
const statusLabels: Record<NonNullable<StudioView['status']>, string> = {
  SCRIPT_PENDING: '대본 준비 중',
  SCRIPT_FAILED: '대본 다시 시도',
  REVIEW: '대본 검토',
  VIDEO_PENDING: '영상 생성 중',
  VIDEO_FAILED: '영상 다시 시도',
  VIDEO_UNCERTAIN: '영상 확인 필요',
  COMPLETE: '영상 완성'
};
function recentHref(page: number) {
  return (page === 1 ? '/' : `/?recentPage=${page}`) + '#recent-hype-title';
}
const {
  public: { apiBaseUrl: apiUrl }
} = useRuntimeConfig();
const props = defineProps<{ page: number; recent: RecentResult }>();
const message = computed(() =>
  props.recent.kind === 'login'
    ? '로그인하면 최근 작업을 볼 수 있어요.'
    : props.recent.kind === 'error'
      ? '최근 작업을 불러오지 못했어요.'
      : props.page > 1
        ? '이 페이지에는 작업이 없어요.'
        : '아직 제작한 Hype가 없습니다.'
);
</script>
<template>
  <template v-if="recent.kind !== 'ready' || recent.items.length === 0"
    ><div
      class="relative isolate flex h-[360px] w-80 max-w-full items-center justify-center overflow-hidden rounded-2xl bg-black p-6"
    >
      <HypeCardLogo />
      <p
        class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 via-black/30 to-transparent px-4 pt-6 pb-4 text-sm font-medium text-white"
      >
        {{ message }}
      </p>
    </div>
    <NuxtLink
      v-if="recent.kind === 'ready' && page > 1"
      :href="recentHref(1)"
      class="mt-4 inline-block text-sm text-white/75 underline"
      >최근 작업으로 돌아가기</NuxtLink
    ></template
  ><template v-else
    ><ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      <li v-for="flow in recent.items" :key="flow.id" class="relative min-w-0">
        <NuxtLink
          :href="
            flow.status
              ? studioEditorHref(flow.id)
              : `/flow/${encodeURIComponent(flow.id)}`
          "
          :prefetch="false"
          class="group relative isolate flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-black p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6] sm:p-6"
          ><HypeCardLogo /><span
            v-if="flow.coverCutIndex !== null"
            aria-hidden="true"
            class="absolute inset-0 bg-cover bg-center motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105"
            :style="{
              backgroundImage: `url(&quot;${studioUrl(flow.id, apiUrl)}/photos/${flow.coverCutIndex}&quot;)`
            }"
          />
          <div
            class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/95 via-black/75 to-transparent px-3 pt-8 pb-3 text-white sm:px-4"
          >
            <span class="block text-xs text-white/80">{{
              flow.status ? statusLabels[flow.status] : '소재 선택'
            }}</span><span
              class="mt-1 line-clamp-2 text-sm font-semibold break-keep wrap-anywhere"
              :title="flow.title"
              >{{ flow.title }}</span
            >
          </div></NuxtLink
        ><DeleteHypeButton
          :id="flow.id"
          :title="flow.title"
          :generating="
            flow.status === 'SCRIPT_PENDING' || flow.status === 'VIDEO_PENDING'
          "
        />
      </li>
    </ul>
    <nav
      v-if="page > 1 || recent.hasMore"
      aria-label="최근 제작 목록 페이지"
      class="mt-4 flex gap-4 text-sm text-white/75"
    >
      <NuxtLink
        v-if="page > 1"
        :href="recentHref(page - 1)"
        class="underline underline-offset-4"
        >더 최근 작업</NuxtLink
      ><NuxtLink
        v-if="recent.hasMore"
        :href="recentHref(page + 1)"
        class="underline underline-offset-4"
        >이전 작업</NuxtLink
      >
    </nav></template
  >
</template>
