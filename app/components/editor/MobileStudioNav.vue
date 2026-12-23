<script setup lang="ts">
import { computed } from 'vue';
import {
  Film,
  Music2,
  Captions,
  Monitor,
  GalleryHorizontalEnd,
  MessageCircleMore,
  ScrollText
} from '@lucide/vue';
export type MobileTool =
  'viewer' | 'chat' | 'script' | 'timeline' | 'caption' | 'audio' | 'media';
const props = defineProps<{
  current: MobileTool;
  conversation?: boolean;
  captions: boolean;
  audio: boolean;
  dirtyCaption: boolean;
  dirtyMusic: boolean;
  dirtyScript: boolean;
  dirtyPicture: boolean;
}>();
defineEmits<{ open: [tool: MobileTool] }>();
const items = computed(
  () =>
    [
      { key: 'viewer', icon: Monitor, label: '뷰어' },
      {
        key: 'chat',
        icon: MessageCircleMore,
        label: '대화',
        hide: !props.conversation
      },
      {
        key: 'script',
        hide: props.conversation,
        icon: ScrollText,
        label: '대본',
        dirty: props.dirtyScript
      },
      {
        key: 'timeline',
        icon: GalleryHorizontalEnd,
        label: '타임라인',
        dirty:
          props.dirtyPicture ||
          (props.conversation && (props.dirtyCaption || props.dirtyMusic))
      },
      {
        key: 'caption',
        icon: Captions,
        label: '자막',
        hide: !props.captions || props.conversation,
        dirty: props.dirtyCaption
      },
      {
        key: 'audio',
        icon: Music2,
        label: '음악',
        hide: !props.audio || props.conversation,
        dirty: props.dirtyMusic
      },
      { key: 'media', icon: Film, label: '미디어' }
    ] as const
);
</script>
<template>
  <nav
    class="mobile-studio-nav flex w-full shrink-0 border-t border-white/10 bg-[#101013] pb-[env(safe-area-inset-bottom)]"
    aria-label="편집 도구"
  >
    <template v-for="item in items" :key="item.key">
      <button
        v-if="!('hide' in item && item.hide)"
        type="button"
        :data-mobile-nav="item.key"
        :aria-label="item.label"
        :aria-pressed="
          current === item.key || (item.key === 'chat' && current === 'script')
        "
        class="relative grid min-h-14 min-w-0 flex-1 content-center justify-items-center gap-1 border-t-2 border-transparent text-xs font-semibold text-zinc-300 aria-pressed:border-system-blue aria-pressed:bg-[#2c2c2e] aria-pressed:text-white"
        @click="$emit('open', item.key)"
      >
        <component :is="item.icon" :size="18" aria-hidden="true" />
        {{ item.label }}
        <span
          v-if="'dirty' in item && item.dirty"
          class="absolute top-1.5 right-[18%] size-1.5 rounded-full bg-pink-300"
          title="저장할 변경이 있어요"
        />
      </button>
    </template>
  </nav>
</template>
