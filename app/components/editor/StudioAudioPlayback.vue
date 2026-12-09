<script setup lang="ts">
import { computed, onMounted, watch, type ComponentPublicInstance } from 'vue';
import {
  EDITOR_FPS,
  audioMediaUrl,
  matchingClip,
  sourceTime,
  type AudioClip
} from '#shared/studio-audio';

const props = defineProps<{
  url: string;
  clips: AudioClip[];
  getVideo: () => HTMLVideoElement | null;
  getTime: () => number;
  playing: boolean;
  gain: number;
}>();
const players = new Map<string, HTMLAudioElement>();
const mediaIds = computed(() => [
  ...new Set(props.clips.map((clip) => clip.mediaId))
]);
function register(
  id: string,
  element: Element | ComponentPublicInstance | null
) {
  if (element instanceof HTMLAudioElement) players.set(id, element);
  else {
    players.get(id)?.pause();
    players.delete(id);
  }
}

onMounted(() => {
  watch(
    [() => props.url, () => props.clips, () => props.playing, () => props.gain],
    (_current, _previous, onCleanup) => {
      let pending = 0;
      let active: AudioClip | undefined;
      function sync() {
        const video = props.getVideo();
        const clock = video?.currentTime ?? props.getTime();
        const running = props.playing && !(video?.paused || video?.seeking);
        const clip = running
          ? matchingClip(props.clips, clock * EDITOR_FPS)
          : undefined;
        if (active && active !== clip) players.get(active.mediaId)?.pause();
        if (clip && props.gain > 0 && !clip.muted && clip.volume > 0) {
          const audio = players.get(clip.mediaId);
          if (audio?.readyState) {
            const position = sourceTime(clip, clock);
            if (
              !audio.seeking &&
              (clip !== active || Math.abs(audio.currentTime - position) > 0.08)
            )
              audio.currentTime = position;
            audio.volume = (props.gain * clip.volume) / 100;
            if (audio.paused) void audio.play().catch(() => {});
          }
        } else if (clip) players.get(clip.mediaId)?.pause();
        active = clip;
        if (props.playing) pending = requestAnimationFrame(sync);
      }
      sync();
      onCleanup(() => {
        cancelAnimationFrame(pending);
        for (const audio of players.values()) audio.pause();
      });
    },
    { immediate: true, flush: 'post' }
  );
});
</script>

<template>
  <audio
    v-for="id in mediaIds"
    :key="id"
    :ref="(element) => register(id, element)"
    :src="audioMediaUrl(url, id)"
    preload="metadata"
    crossorigin="use-credentials"
    hidden
  />
</template>
