import { computed, watch, shallowRef, onBeforeUnmount, type Ref } from 'vue';
import { EDITOR_FPS as fps } from '#shared/studio-audio';
import {
  frameAtTime,
  pictureAt,
  type picturePositions
} from '#shared/studio-timeline';
import { TOTAL_SECONDS } from '#shared/studio';

interface Options {
  enabled: Ref<boolean>;
  video: Ref<HTMLVideoElement | null>;
  time: Ref<number>;
  playing: Ref<boolean>;
  gain: Ref<number>;
  positions: () => ReturnType<typeof picturePositions>;
  loop: () => { start: number; end: number } | null;
  stop: () => void;
}

// Picture edits map the output clock to source frames. The original soundtrack
// and added music keep the output clock, matching the exported audio mix.
export function useMappedPlayback({
  enabled,
  video,
  time,
  playing,
  gain,
  positions,
  loop,
  stop
}: Options) {
  const original = shallowRef<HTMLAudioElement>();
  const driver = computed(() => enabled.value && playing.value);
  let raf = 0;
  function syncOriginal() {
    const audio = original.value;
    if (!audio) return;
    audio.volume = gain.value;
    if (!driver.value || !gain.value) {
      audio.pause();
      return;
    }
    if (
      audio.readyState &&
      !audio.seeking &&
      Math.abs(audio.currentTime - time.value) > 0.09
    )
      audio.currentTime = time.value;
    if (audio.paused && !audio.ended && audio.readyState >= 1)
      void audio.play().catch(() => {});
  }
  watch([original, driver, gain], syncOriginal, { flush: 'post' });
  watch(
    driver,
    (running, _old, cleanup) => {
      if (!running) return;
      let last = performance.now(),
        priorOffset: number | undefined;
      const update = (now: number) => {
        const player = video.value;
        if (!driver.value || !player) return;
        let next = time.value + Math.max(0, now - last) / 1000;
        last = now;
        const repeat = loop();
        if (repeat && next >= repeat.end)
          next =
            repeat.start + ((next - repeat.end) % (repeat.end - repeat.start));
        const duration =
          (positions().at(-1)?.endFrame ?? TOTAL_SECONDS * fps) / fps;
        if (next >= duration) {
          time.value = duration;
          stop();
          return;
        }
        time.value = next;
        const frame = frameAtTime(next);
        const position = pictureAt(positions(), frame);
        if (position) {
          const offset = position.sourceFrame - frame;
          const target = (position.sourceFrame + 0.25) / fps;
          const jump = priorOffset !== undefined && priorOffset !== offset;
          if (
            player.readyState >= 1 &&
            (jump ||
              (!player.seeking &&
                Math.abs(player.currentTime - target) > 2.5 / fps))
          )
            player.currentTime = target;
          priorOffset = offset;
          if (player.paused && !player.ended)
            void player.play().catch(() => {});
        }
        syncOriginal();
        raf = requestAnimationFrame(update);
      };
      update(last);
      cleanup(() => {
        cancelAnimationFrame(raf);
        original.value?.pause();
      });
    },
    { flush: 'post' }
  );
  onBeforeUnmount(() => {
    cancelAnimationFrame(raf);
    original.value?.pause();
  });
  return { original, syncOriginal };
}
