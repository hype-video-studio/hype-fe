<script setup lang="ts">
import { shallowRef, watch, onMounted, computed } from 'vue';
import { LoaderCircle } from '@lucide/vue';
import type { Photo } from '#shared/studio';
type PhotoChoice = { id: string; photo: Photo };
const props = defineProps<{
  url: string;
  saving: boolean;
  selectedUrl: string | undefined;
  onChoose: (id: string) => Promise<boolean>;
}>();
const choices = shallowRef<PhotoChoice[] | null>(null);
const error = shallowRef('');
const attemptState = shallowRef(0);
onMounted(() =>
  watch(
    [() => props.url, () => attemptState.value],
    (_, __, cleanup) => {
      const url = props.url;
      choices.value = null;
      error.value = '';
      const controller = new AbortController();
      async function load() {
        try {
          const response = await fetch(url, {
            credentials: 'include',
            cache: 'no-store',
            signal: controller.signal
          });
          if (!response.ok) throw new Error();
          const photos: PhotoChoice[] = await response.json();
          if (!controller.signal.aborted) choices.value = photos;
        } catch {
          if (!controller.signal.aborted) {
            choices.value = [];
            error.value = '사진 후보를 불러오지 못했어요.';
          }
        }
      }
      void load();
      cleanup(() => controller.abort());
    },
    { immediate: true, flush: 'post' }
  )
);
const photoChoices = computed(() =>
  (choices.value ?? []).map(({ id, photo }) => {
    const current = props.selectedUrl === photo.url;
    return { id, photo, current };
  })
);
</script>
<template>
  <output
    v-if="!choices"
    class="mt-2 flex items-center gap-2 text-xs text-(--edit-secondary)"
  >
    <LoaderCircle
      :size="14"
      aria-hidden="true"
      class="motion-safe:animate-spin"
    />
    사진 후보를 찾고 있어요.
  </output>
  <div v-else class="mt-2 space-y-2">
    <p v-if="error" role="alert" class="text-xs text-red-300">
      {{ error }}{{ ' '
      }}<button
        type="button"
        class="cursor-pointer underline underline-offset-2"
        @click="
          () => {
            error = '';
            choices = null;
            attemptState = attemptState + 1;
          }
        "
      >
        다시 시도
      </button>
    </p>
    <p v-if="!choices.length && !error" class="text-xs text-(--edit-secondary)">
      이 장소에 사용할 사진 후보가 없어요.
    </p>
    <p
      v-else-if="
        !error &&
        !photoChoices.some(
          (choice) =>
            !choice.current && !choice.photo.url.startsWith('urn:hype:card:')
        )
      "
      class="text-xs leading-relaxed text-(--edit-secondary)"
    >
      다른 사진을 찾지 못했어요. 내 사진을 올려 이 컷에 사용할 수 있어요.
    </p>
    <ul aria-label="사진 후보" class="grid grid-cols-2 gap-2 lg:grid-cols-3">
      <li
        v-for="{ id, photo, current } in photoChoices"
        :key="id"
        class="min-w-0 overflow-hidden rounded-md border border-(--edit-separator) bg-black/15"
      >
        <button
          type="button"
          :disabled="saving || current"
          class="block w-full text-left focus-visible:outline-(--edit-accent) disabled:opacity-65"
          @click="
            async () => {
              error = '';
              if (!(await onChoose(id)))
                error = '사진을 저장하지 못했어요. 최신 대본을 확인해 주세요.';
            }
          "
        >
          <img
            :src="url + '/' + id"
            alt=""
            loading="lazy"
            class="aspect-video w-full object-cover"
          /><span class="block px-2 py-1 text-xs">{{
            current
              ? '사용 중'
              : photo.url.startsWith('urn:hype:card:')
                ? '글자 카드 사용'
                : '이 사진 사용'
          }}</span></button
        ><a
          v-if="photo.sourceUrl"
          :href="photo.sourceUrl"
          target="_blank"
          rel="noreferrer"
          :title="photo.license"
          class="block truncate px-2 pb-1 text-[10px] text-(--edit-secondary) underline underline-offset-2"
          >{{ photo.credit }}</a
        ><span
          v-else
          class="block truncate px-2 pb-1 text-[10px] text-(--edit-secondary)"
          >{{ photo.license }}</span
        >
      </li>
    </ul>
  </div>
</template>
