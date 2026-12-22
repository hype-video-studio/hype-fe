import {
  nextTick,
  type Ref,
  onBeforeUnmount,
  shallowRef,
  computed,
  watch
} from 'vue';
import { type Script, type StudioView } from '#shared/studio';
import { useMappedPlayback } from '~/composables/editor/useMappedPlayback';
import { usePicturePreview } from '~/composables/editor/usePicturePreview';
import { EDITOR_FPS as fps, TOTAL_FRAMES } from '#shared/studio-audio';
import {
  playbackOffset,
  usesServerPreview,
  frameAtTime,
  mediaSeekTime,
  pictureAt
} from '#shared/studio-timeline';
import type { AudioEditor } from '~/composables/editor/useAudioEditor';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
export function useStudioPlayback(
  props: { url: string; script: Script | null; view: StudioView },
  versions: StudioVersions,
  pictureTimeline: Pick<
    PictureTimeline,
    'draft' | 'positions' | 'reordered' | 'needsRender'
  >,
  audioEditor: Pick<AudioEditor, 'draft'>,
  previewTime: (seconds: number) => number,
  pointerScrub: Ref<boolean>
) {
  const { complete, versionQuery } = versions;
  const video = shallowRef<HTMLVideoElement | null>(null);
  const time = shallowRef(0);
  const playing = shallowRef(false);
  const joinLoop = shallowRef<{
    frame: number | null;
    start: number;
    end: number;
  } | null>(null);
  const durationFrames = computed(
    () => pictureTimeline.draft?.durationFrames ?? TOTAL_FRAMES
  );
  const durationSeconds = computed(() => durationFrames.value / fps);
  const canvas = computed(() => pictureTimeline.draft?.canvas ?? 'PORTRAIT');
  const audioFrame = computed(() => frameAtTime(time.value));
  const getVideo = () => (mappedLive.value ? null : video.value);
  const getTime = () => time.value;
  let previewFrame = 0;
  onBeforeUnmount(() => cancelAnimationFrame(previewFrame));
  const volume = shallowRef(100);
  const previewScript = computed(() =>
    Boolean(
      !complete.value && props.view.localMode && props.script?.cuts.length
    )
  );
  const canPreview = computed(
    () =>
      complete.value ||
      previewScript.value ||
      audioEditor.draft.clips.length > 0
  );
  watch(canPreview, (available) => {
    if (!available) stopPlayback();
  });
  const {
    rendered: renderedPicture,
    preparing: preparingPicture,
    error: pictureError,
    signature: pictureSignature,
    prepare: preparePicture,
    elapsed: previewSeconds,
    cancel: cancelPreview
  } = usePicturePreview(
    () => props.url,
    () => versionQuery.value,
    pictureTimeline
  );
  const pictureUrl = computed(
    () => renderedPicture.value ?? props.url + '/video' + versionQuery.value
  );
  const needsPictureRender = computed(
    () => pictureTimeline.needsRender && !renderedPicture.value
  );
  const serverPreview = computed(
    () => needsPictureRender.value && usesServerPreview(pictureTimeline.draft)
  );
  const recordedSound = computed(
    () => props.script?.cuts.some((c) => c.sourceSound) ?? false
  );
  const mappedLive = computed(
    () => needsPictureRender.value && pictureTimeline.reordered
  );
  const { original: clockAudio, syncOriginal } = useMappedPlayback({
    enabled: mappedLive,
    video,
    time,
    playing,
    gain: computed(() =>
      audioEditor.draft.keepOriginal ? volume.value / 100 : 0
    ),
    positions: () => pictureTimeline.positions,
    loop: () => joinLoop.value,
    stop: stopPlayback
  });
  const seekingPicture = shallowRef(false);
  const currentPicture = computed(() =>
    pictureAt(pictureTimeline.positions, audioFrame.value)
  );
  watch(
    [
      video,
      volume,
      () => audioEditor.draft.keepOriginal,
      mappedLive,
      recordedSound
    ],
    ([player, percent, keepOriginal]) => {
      if (!player) return;
      player.volume = percent / 100;
      player.muted =
        (mappedLive.value && !recordedSound.value) ||
        !keepOriginal ||
        percent === 0;
    },
    { flush: 'post' }
  );
  function seek(seconds: number) {
    const next = Math.min(durationSeconds.value, Math.max(0, seconds));
    time.value = next;
    const player = video.value;
    if (!player?.readyState) return;
    const mapped = mappedLive.value
      ? pictureAt(pictureTimeline.positions, frameAtTime(next))
      : null;
    const target = mapped
      ? (mapped.sourceFrame + 0.5) / fps
      : mediaSeekTime(next);
    if (player.currentTime !== target) {
      seekingPicture.value = true;
      player.currentTime = target;
    }
  }
  function stepFrames(frames: number) {
    stopPlayback();
    seek((audioFrame.value + frames) / fps);
  }
  function pictureSeekReady(event: Event) {
    const player = event.currentTarget as HTMLVideoElement;
    if (player.seeking || player.readyState < 2) return;
    seekingPicture.value = false;
    if (event.type === 'seeked') refreshTime(event);
  }
  function seekSource(seconds: number) {
    const frame = Math.min(TOTAL_FRAMES - 1, Math.round(seconds * fps));
    const entry = pictureTimeline.positions.find(
      ({ clip }) => clip.sourceInFrame <= frame && frame < clip.sourceOutFrame
    );
    seek(
      entry
        ? (entry.startFrame + playbackOffset(entry.clip, frame)) / fps
        : previewTime(seconds)
    );
  }
  function refreshTime(event: Event) {
    const player = event.currentTarget as HTMLVideoElement;
    if (
      pointerScrub.value ||
      mappedLive.value ||
      player.currentSrc !== pictureUrl.value ||
      player.seeking ||
      (!player.paused && typeof player.requestVideoFrameCallback === 'function')
    )
      return;
    time.value = player.currentTime;
  }
  watch(
    [playing, video, joinLoop, mappedLive],
    ([running, player, range, mapped], _previous, onCleanup) => {
      if (mapped || !running || !player) return;
      const media = player;
      function repeat(at: number) {
        if (range && at >= range.end - 0.5 / fps && !media.seeking)
          seek(range.start);
      }
      if (typeof media.requestVideoFrameCallback === 'function') {
        let pending = 0;
        function check(_now: number, metadata: VideoFrameCallbackMetadata) {
          if (
            !playing.value ||
            joinLoop.value !== range ||
            media !== video.value
          )
            return;
          if (
            !media.seeking &&
            !mappedLive.value &&
            media.currentSrc === pictureUrl.value
          )
            time.value = frameAtTime(metadata.mediaTime) / fps;
          repeat(metadata.mediaTime);
          pending = media.requestVideoFrameCallback(check);
        }
        pending = media.requestVideoFrameCallback(check);
        onCleanup(() => media.cancelVideoFrameCallback(pending));
      } else if (range) {
        const check = () => repeat(media.currentTime);
        media.addEventListener('timeupdate', check);
        onCleanup(() => media.removeEventListener('timeupdate', check));
      }
    }
  );

  function metadataLoaded() {
    seek(time.value);
  }
  let playIntent = 0;
  function stopPlayback() {
    playIntent++;
    joinLoop.value = null;
    video.value?.pause();
    cancelAnimationFrame(previewFrame);
    previewFrame = 0;
    playing.value = false;
  }
  function togglePlayback() {
    if (playing.value) stopPlayback();
    else startPlayback();
  }
  function loopScene(first: number, last: number) {
    stopPlayback();
    joinLoop.value = { frame: null, start: first / fps, end: last / fps };
    seek(first / fps);
    startPlayback();
  }
  function playbackEnded() {
    if (mappedLive.value) return;
    // The final native frame arrives before the video's exclusive end time.
    if (joinLoop.value) {
      seek(joinLoop.value.start);
      startPlayback();
    } else playing.value = false;
  }
  function reviewJoin(frame: number) {
    const stop = joinLoop.value?.frame === frame;
    stopPlayback();
    if (stop) return;
    const start = Math.max(0, frame - fps / 2) / fps;
    const end = Math.min(durationFrames.value, frame + fps / 2) / fps;
    joinLoop.value = { frame, start, end };
    seek(start);
    startPlayback();
  }
  async function inspectPicture() {
    stopPlayback();
    if (preparingPicture.value) {
      cancelPreview();
      return;
    }
    const source = await preparePicture();
    if (!source) return;
    await nextTick();
    if (video.value && pictureUrl.value === source) video.value.load();
  }
  async function startPlayback() {
    const intent = ++playIntent;
    if (serverPreview.value) {
      const source = await preparePicture();
      if (!source || intent !== playIntent) return;
      await nextTick();
      if (!video.value || pictureUrl.value !== source || intent !== playIntent)
        return;
      video.value.load();
    }
    const player = video.value;
    if (time.value >= durationSeconds.value) seek(0);
    if (player) {
      if (mappedLive.value) playing.value = true;
      else void player.play().catch(() => (playing.value = false));
      return;
    }
    playing.value = true;
    let last = performance.now();
    function advance(now: number) {
      const next = Math.min(
        durationSeconds.value,
        time.value + (now - last) / 1000
      );
      time.value = next;
      last = now;
      if (next === durationSeconds.value) stopPlayback();
      else previewFrame = requestAnimationFrame(advance);
    }
    previewFrame = requestAnimationFrame(advance);
  }
  watch(video, (player) => {
    if (player && previewFrame) {
      cancelAnimationFrame(previewFrame);
      previewFrame = 0;
      playing.value = false;
    }
  });

  return {
    video,
    time,
    playing,
    volume,
    getTime,
    getVideo,
    joinLoop,
    reviewJoin,
    loopScene,
    playbackEnded,
    audioFrame,
    previewScript,
    canPreview,
    pictureUrl,
    needsPictureRender,
    serverPreview,
    canvas,
    durationFrames,
    durationSeconds,
    recordedSound,
    mappedLive,
    clockAudio,
    syncOriginal,
    currentPicture,
    seekingPicture,
    renderedPicture,
    preparePicture,
    preparingPicture,
    pictureError,
    pictureSignature,
    previewSeconds,
    inspectPicture,
    pictureSeekReady,
    metadataLoaded,
    refreshTime,
    seek,
    seekSource,
    stepFrames,
    stopPlayback,
    togglePlayback
  };
}
export type StudioPlayback = ReturnType<typeof useStudioPlayback>;
