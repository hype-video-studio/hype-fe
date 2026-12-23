<script setup lang="ts">
import { Music2, Upload, X } from '@lucide/vue';
import { type StudioView } from '#shared/studio';
import { tool } from '~/utils/editor/studioStyles';
import type { AudioEditor } from '~/composables/editor/useAudioEditor';
defineProps<{
  audioEditor: AudioEditor;
  audioRecoverable: boolean;
  view: StudioView;
  url: string;
  uploading: boolean;
  generatedMusic: boolean;
  disabled: boolean;
  label: string;
}>();
const emit = defineEmits<{ change: [file: File | null]; mute: [] }>();
</script>
<template>
  <div
    v-if="!audioEditor.available || audioRecoverable || view.uploadedAudio"
    class="mt-2 flex min-h-8 flex-wrap items-center gap-2 text-xs text-(--edit-secondary)"
  >
    <Music2 :size="14" aria-hidden="true" /><span>{{ label }}</span
    ><span
      v-if="audioEditor.draft.clips.length"
      class="text-system-blue-contrast"
      >추가 음악 {{ audioEditor.audibleClipCount }}개 재생</span
    ><audio
      v-if="view.uploadedAudio"
      controls
      aria-label="업로드한 MP3 미리 듣기"
      crossorigin="use-credentials"
      :src="url + '/audio'"
      preload="metadata"
      class="h-7 min-w-28 max-w-56 flex-1"
    /><template v-if="audioRecoverable"
      ><label
        class="ml-auto inline-flex min-h-8 cursor-pointer items-center gap-1.5 px-2 has-focus-visible:outline-2 has-focus-visible:outline-system-blue"
        ><Upload :size="14" aria-hidden="true" />{{
          uploading
            ? '음원 처리 중'
            : view.uploadedAudio
              ? 'MP3 바꾸기'
              : 'MP3 올리기'
        }}<input
          type="file"
          accept=".mp3,audio/mpeg"
          class="sr-only"
          :disabled="disabled"
          @change="
            (event) => {
              const file = (event.currentTarget as HTMLInputElement).files?.[0];
              if (file) emit('change', file);
              (event.currentTarget as HTMLInputElement).value = '';
            }
          " /></label
      ><button
        v-if="view.uploadedAudio"
        type="button"
        aria-label="업로드한 MP3 제거"
        @click="emit('change', null)"
        :disabled="disabled"
        :class="tool"
      >
        <X :size="15" /></button
      ><button
        v-if="view.videoRevision && (generatedMusic || view.uploadedAudio)"
        type="button"
        @click="emit('mute')"
        :disabled="disabled"
        class="min-h-8 cursor-pointer px-2 text-system-blue-contrast disabled:opacity-45"
      >
        무음으로 전환
      </button></template
    >
  </div>
</template>
