<script setup lang="ts">
import { computed, onMounted, watch, type ComponentPublicInstance } from 'vue';
import {
  AUDIO_TRACKS,
  EDITOR_FPS,
  audioTrack,
  clipVolume,
  audioMediaUrl,
  matchingClip,
  sourceTime,
  type AudioClip
} from '#shared/studio-audio';

const props = defineProps<{
  url: string;
  voicePreview?: { id: string; url: string } | null;
  clips: AudioClip[];
  getVideo: () => HTMLVideoElement | null;
  getTime: () => number;
  playing: boolean;
  gain: number;
}>();
const players = new Map<string, HTMLAudioElement>();
const mediaPlayers = computed(() => [
  ...new Map(
    props.clips.map((clip) => [playerId(clip), clip.mediaId])
  ).entries()
]);
function playerId(clip: AudioClip) {
  return audioTrack(clip) + ':' + clip.mediaId;
}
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
      const active = new Map<number, AudioClip>();
      function sync() {
        const video = props.getVideo();
        const clock = video?.currentTime ?? props.getTime();
        const running = props.playing && !(video?.paused || video?.seeking);
        const frame = clock * EDITOR_FPS;
        for (const track of AUDIO_TRACKS) {
          const previous = active.get(track);
          const clip = running
            ? matchingClip(props.clips, frame, track)
            : undefined;
          if (previous && previous !== clip)
            players.get(playerId(previous))?.pause();
          if (!clip) {
            active.delete(track);
            continue;
          }
          const audio = players.get(playerId(clip));
          if (audio?.readyState) {
            const gain = props.gain * clipVolume(clip, frame);
            if (clip.muted || props.gain === 0) {
              audio.pause();
            } else {
              const position = sourceTime(clip, clock);
              if (
                !audio.seeking &&
                (clip !== previous ||
                  Math.abs(audio.currentTime - position) > 0.08)
              )
                audio.currentTime = position;
              audio.volume = gain;
              if (audio.paused) void audio.play().catch(() => {});
            }
          }
          active.set(track, clip);
        }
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
    v-for="[id, media] in mediaPlayers"
    :key="id"
    :ref="(element) => register(id, element)"
    :src="
      voicePreview?.id === media ? voicePreview.url : audioMediaUrl(url, media)
    "
    preload="metadata"
    crossorigin="use-credentials"
    hidden
  />
</template>
