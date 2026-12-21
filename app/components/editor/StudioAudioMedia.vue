<script setup lang="ts">
import DeviceMusic from '~/components/device/DeviceMusic.vue';
import { Music2, Plus, Upload } from '@lucide/vue';
import { shallowRef, watch } from 'vue';
import type { AudioEditor } from '~/composables/editor/useAudioEditor';
import {
  AUDIO_MEDIA_DRAG,
  EDITOR_FPS,
  audioMediaUrl
} from '#shared/studio-audio';

const props = defineProps<{
  url: string;
  local?: boolean;
  topic: string;
  originalLabel: string | null;
  editor: AudioEditor;
  frame: number;
  playing: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  audition: [];
  placed: [id: string];
  dragging: [active: boolean];
}>();
const listen = shallowRef<string | null>(null);
const player = shallowRef<HTMLAudioElement | null>(null);
const smallButton =
  'inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded border border-(--edit-separator) px-2 text-xs hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-(--edit-accent) disabled:cursor-default disabled:opacity-40';

watch(
  () => props.playing,
  (playing) => {
    if (playing) player.value?.pause();
  }
);
watch(
  () => props.url,
  () => {
    listen.value = null;
  }
);

function startDrag(event: DragEvent, id: string) {
  if (!event.dataTransfer) return;
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(AUDIO_MEDIA_DRAG, id);
  emit('dragging', true);
}

function upload(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  if (input.files?.length) void props.editor.upload(Array.from(input.files));
  input.value = '';
}
function place(id: string) {
  const placed = props.editor.place(id, props.frame);
  if (placed) emit('placed', placed);
}
</script>

<template>
  <div class="min-h-0 flex-1 overflow-auto px-3 pb-3">
    <label
      :class="
        smallButton +
        ' mb-2 w-full justify-center has-focus-visible:outline-2 has-focus-visible:outline-(--edit-accent)'
      "
    >
      <Upload :size="13" aria-hidden="true" />
      {{
        editor.operation === 'upload'
          ? '음악 올리는 중…'
          : '내 음악 올리기 · MP3·WAV'
      }}
      <input
        aria-label="음악 파일 올리기"
        type="file"
        multiple
        class="sr-only"
        accept=".mp3,.wav,audio/mpeg,audio/wav"
        :disabled="!editor.ready || busy"
        @change="upload"
      />
    </label>
    <DeviceMusic
      :local-url="local ? url : undefined"
      :topic="topic"
      :editor="editor"
      :original-label="originalLabel"
      :disabled="busy"
      @pause="
        listen = null;
        emit('audition');
      "
      @placed="emit('placed', $event)"
    />
    <p
      v-if="originalLabel === '원본 배경음악'"
      class="px-1 text-[13px] leading-relaxed break-keep text-(--edit-secondary)"
    >
      원본에 배경음악이 포함돼 있어요.
      {{ editor.draft.keepOriginal ? '원본 소리 켜짐' : '원본 소리 꺼짐' }} ·
      음악 트랙에는 추가한 곡만 표시돼요.
    </p>
    <p
      v-if="editor.ready && editor.media.length === 0"
      class="px-1 text-xs text-(--edit-secondary)"
    >
      올린 곡은 ‘재생 위치에 추가’를 누르면 음악 트랙에 들어가요.
    </p>
    <ul aria-label="음악 미디어" class="space-y-2">
      <li
        v-for="asset in editor.media"
        :key="asset.id"
        class="space-y-1 rounded border border-(--edit-separator) p-2"
      >
        <button
          type="button"
          :draggable="!editor.operation"
          title="미리 듣기"
          :aria-pressed="listen === asset.id"
          class="flex w-full cursor-grab items-center gap-1.5 text-xs focus-visible:outline-(--edit-accent)"
          @click="listen = listen === asset.id ? null : asset.id"
          @dragstart="startDrag($event, asset.id)"
          @dragend="emit('dragging', false)"
        >
          <Music2
            :size="13"
            class="shrink-0 text-(--edit-secondary)"
            aria-hidden="true"
          />
          <span class="min-w-0 flex-1 truncate" :title="asset.name">{{
            asset.name
          }}</span>
          <span class="shrink-0 tabular-nums text-(--edit-secondary)"
            >{{ (asset.durationFrames / EDITOR_FPS).toFixed(1) }}초</span
          >
          <span class="sr-only"> 미리 듣기</span>
        </button>
        <button
          type="button"
          :class="smallButton"
          :disabled="Boolean(editor.operation)"
          @click="place(asset.id)"
        >
          <Plus :size="12" aria-hidden="true" /> 재생 위치에 추가
        </button>
        <audio
          v-if="listen === asset.id"
          :ref="
            (element) => {
              player = element as HTMLAudioElement | null;
            }
          "
          class="h-8 w-full"
          :src="audioMediaUrl(url, asset.id)"
          preload="metadata"
          :aria-label="asset.name + ' 미리 듣기'"
          controls
          crossorigin="use-credentials"
          @play="emit('audition')"
        />
      </li>
    </ul>
  </div>
</template>
