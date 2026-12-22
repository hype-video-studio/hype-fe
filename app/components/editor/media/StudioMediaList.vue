<script setup lang="ts">
import { Film, Image as ImageIcon, LoaderCircle } from '@lucide/vue';
import { timecode, type Photo } from '#shared/studio';
import type { createMediaCards } from '~/utils/editor/mediaCards';
import StudioClipProgress from '~/components/editor/StudioClipProgress.vue';

defineProps<{
  mediaItems: {
    card: ReturnType<typeof createMediaCards>[number];
    index: number;
    hasRenderedClip: boolean;
    thumbnail: string | null;
    photoOrigin: Photo['origin'];
    canDrag: boolean;
  }[];
  selectedMedia: number;
  preparing: boolean;
  loadingScript: boolean;
  photoStage: string;
  photoSrc: (index: number) => string;
  failedThumbnails: ReadonlySet<string>;
}>();
const emit = defineEmits<{
  select: [index: number, start: number];
  dragMedia: [event: DragEvent, index: number];
  photoError: [index: number];
  thumbnailError: [url: string];
}>();
</script>
<template>
  <ul
    class="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pb-3"
  >
    <template v-if="loadingScript"
      ><li
        v-for="(_, index) in Array.from({ length: 3 })"
        :key="index"
        aria-hidden="true"
        class="space-y-2"
      >
        <div
          class="grid aspect-video place-items-center rounded-md border border-(--edit-separator) bg-black/20"
        >
          <LoaderCircle
            :size="17"
            class="animate-spin text-(--edit-secondary) motion-reduce:animate-none"
          />
        </div>
        <div class="h-2 w-2/3 rounded-sm bg-white/10" /></li
    ></template>
    <li
      v-for="{
        card,
        index,
        hasRenderedClip,
        thumbnail,
        photoOrigin,
        canDrag
      } in mediaItems"
      :key="card.start"
    >
      <button
        type="button"
        :aria-pressed="selectedMedia === index"
        :draggable="canDrag"
        @dragstart="emit('dragMedia', $event, index)"
        @click="emit('select', index, card.start)"
        class="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-(--edit-accent) [&[draggable=true]]:cursor-grab"
      >
        <div
          :class="`relative grid aspect-video place-items-center overflow-hidden rounded-md border ${selectedMedia === index ? 'border-(--edit-accent)' : 'border-(--edit-separator)'}`"
        >
          <img
            v-if="thumbnail && !failedThumbnails.has(thumbnail)"
            alt=""
            draggable="false"
            loading="lazy"
            class="h-full w-full object-contain"
            :src="thumbnail"
            @error="emit('thumbnailError', thumbnail)"
          /><template v-else
            ><img
              v-if="card.cover !== undefined"
              alt=""
              draggable="false"
              class="h-full w-full object-contain"
              :src="photoSrc(card.cover)"
              @error="
                () => {
                  if (card.cover !== undefined) emit('photoError', card.cover);
                }
              "
            /><template v-else
              ><LoaderCircle
                v-if="preparing"
                :size="17"
                :aria-label="photoStage || undefined"
                :aria-hidden="photoStage ? undefined : true"
                class="animate-spin text-(--edit-secondary) motion-reduce:animate-none"
              /><span
                v-else
                class="flex flex-col items-center gap-1 text-[10px] text-(--edit-secondary)"
                ><Film :size="18" aria-hidden="true" />{{
                  card.photoMessage
                }}</span
              ></template
            ></template
          ><StudioClipProgress :progress="card.progress" />
          <div
            class="pointer-events-none absolute inset-x-1 bottom-1 flex min-w-0 items-end gap-1"
          >
            <span
              v-if="photoOrigin"
              :title="photoOrigin === 'AI' ? 'AI 이미지 참조' : '내 사진 참조'"
              class="min-w-0 truncate rounded-sm bg-black/80 px-1 py-0.5 text-[10px] text-white sm:px-1.5"
            >
              <span class="sm:hidden">{{
                photoOrigin === 'AI' ? 'AI' : '내 사진'
              }}</span>
              <span class="hidden sm:inline">{{
                photoOrigin === 'AI' ? 'AI 이미지 참조' : '내 사진 참조'
              }}</span>
            </span>
            <span
              class="ml-auto shrink-0 px-1 text-[10px] text-white text-shadow-md text-shadow-black"
              >{{ timecode(card.end - card.start) }}</span
            >
          </div>
        </div>
        <span class="mt-2 flex items-center gap-2 text-xs"
          ><component
            :is="hasRenderedClip ? Film : ImageIcon"
            :size="13"
            class="shrink-0"
            aria-hidden="true"
          /><span class="truncate" :title="card.title">{{ card.title }}</span
          ><span
            v-if="card.detail"
            class="ml-auto shrink-0 text-[10px] text-(--edit-secondary)"
            >{{ card.detail }}</span
          ></span
        >
      </button>
    </li>
  </ul>
</template>
