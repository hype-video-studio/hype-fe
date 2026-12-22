<script setup lang="ts">
import { shallowRef, computed } from 'vue';
import { Captions, FileText, Film, LoaderCircle, Monitor } from '@lucide/vue';
import { type StudioView } from '#shared/studio';
import StoryboardPreview from './StoryboardPreview.vue';
import StudioAudioPlayback from './StudioAudioPlayback.vue';
import LiveVisual from './LiveVisual.vue';
import CompositionGuides from './CompositionGuides.vue';
import { pictureOpacity, type CaptionStyle } from '#shared/studio-timeline';
import type { AudioEditor } from '~/composables/editor/useAudioEditor';
import type { PictureTimeline } from '~/composables/editor/usePictureTimeline';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import type { StudioPlayback } from '~/composables/editor/useStudioPlayback';
import type { StudioVisuals } from '~/composables/editor/useStudioVisuals';
import type { StudioPhotos } from '~/composables/editor/useStudioPhotos';
import PlaybackControls from './PlaybackControls.vue';
import { tool } from '~/utils/editor/studioStyles';
const props = defineProps<{
  playback: StudioPlayback;
  photos: StudioPhotos;
  versions: StudioVersions;
  visuals: StudioVisuals;
  audioEditor: Pick<AudioEditor, 'draft' | 'voicePreview'>;
  pictureTimeline: PictureTimeline;
  url: string;
  view: StudioView;
  desktop: boolean;
  active: number;
  previewPhoto: number;
  storyboardTime: number;
  preparing: boolean;
  captionTools: boolean;
  reviewing?: boolean;
  caption?: string;
  captionStyle?: CaptionStyle;
  hasCaptions: boolean;
}>();
const emit = defineEmits<{
  openCaptions: [];
  downloadCaptions: [];
  returnToChat: [];
}>();
const before = defineModel<boolean>('before', { required: true });
const captionVisible = defineModel<boolean>('captionVisible', {
  required: true
});
const guides = defineModel<boolean>('guides', { required: true });
const { cuts, photoStage, hasPhoto, photoSrc, markPhotoFailed } = props.photos;
const { layers, visualEndpoint } = props.visuals;
const { complete, versionQuery } = props.versions;
const {
  time,
  playing,
  volume,
  getTime,
  getVideo,
  audioFrame,
  previewScript,
  canPreview,
  pictureUrl,
  needsPictureRender,
  serverPreview,
  canvas,
  recordedSound,
  mappedLive,
  syncOriginal,
  currentPicture,
  seekingPicture,
  renderedPicture,
  preparingPicture,
  pictureError,
  previewSeconds,
  inspectPicture,
  pictureSeekReady,
  metadataLoaded,
  refreshTime,
  stepFrames,
  togglePlayback
} = props.playback;
const crop = computed(() =>
  canvas.value === 'LANDSCAPE'
    ? 'aspect-video w-[min(100cqw,177.77cqh)]'
    : canvas.value === 'SQUARE'
      ? 'aspect-square w-[min(100cqw,100cqh)]'
      : 'aspect-[9/16] w-[min(100cqw,56.25cqh)]'
);
const captionCss = computed(() => {
  const style = props.captionStyle;
  const size = style?.size ?? 30;
  const max = canvas.value === 'PORTRAIT' ? 1280 : 720;
  const w = canvas.value === 'LANDSCAPE' ? 1280 : 720;
  return {
    '--letters': Math.max(
      1,
      Math.min(28, Array.from(props.caption ?? '').length)
    ),
    color: style?.color,
    top:
      style?.position === 'TOP'
        ? '12%'
        : style?.position === 'CENTER'
          ? '50%'
          : '79%',
    fontSize:
      'max(9px,min(' + (size * 100) / w + 'cqw,' + (size * 100) / max + 'cqh))',
    fontWeight: style?.font === 'BOLD' ? 800 : 500,
    fontFamily:
      style?.font === 'SERIF'
        ? 'Georgia, "Noto Serif CJK KR", serif'
        : undefined,
    backgroundColor: style?.box === false ? 'transparent' : 'rgb(0 0 0 / 72%)',
    textShadow: style?.box === false ? '0 1px 3px #000,0 0 2px #000' : undefined
  };
});
const quickLook = computed(() => {
  const look = currentPicture.value?.clip.look;
  if (!look || !serverPreview.value) return undefined;
  return (
    'brightness(' +
    (100 + (look.brightness ?? 0)) +
    '%) contrast(' +
    (look.contrast ?? 100) +
    '%) saturate(' +
    (look.saturation ?? 100) +
    '%)'
  );
});
const current = computed(() => cuts.value[props.active]);
const viewer = shallowRef<HTMLDivElement | null>(null);
</script>
<template>
  <div class="flex h-11 shrink-0 items-center gap-2 px-4">
    <template v-if="reviewing">
      <span
        v-if="desktop"
        class="mr-auto min-w-0 truncate text-xs font-medium text-system-blue-contrast"
        >적용 전 미리보기</span
      >
      <div
        class="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-black/30 p-0.5 text-xs"
        role="group"
        aria-label="변경 비교"
      >
        <button
          v-for="option in [
            { value: true, label: '변경 전' },
            { value: false, label: '변경 후' }
          ]"
          :key="option.label"
          :aria-pressed="option.value === before"
          type="button"
          class="min-h-7 cursor-pointer rounded-md px-2.5 text-zinc-300 hover:text-white aria-pressed:bg-white/15 aria-pressed:text-white"
          @click="before = option.value"
        >
          {{ option.label }}
        </button>
      </div>
      <button
        v-if="!desktop"
        type="button"
        class="ml-auto shrink-0 rounded-md bg-system-blue px-3 text-xs font-semibold text-zinc-950"
        @click="emit('returnToChat')"
      >
        대화로 돌아가기
      </button>
    </template>
    <h2
      v-else
      class="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold"
    >
      <Monitor :size="15" class="shrink-0" />
      <span class="shrink-0 whitespace-nowrap">{{
        view.production ? '미리보기' : '뷰어'
      }}</span><span
        v-if="view.production && desktop"
        class="font-normal text-(--edit-secondary)"
        >9:16</span
      >
      <span
        v-if="!desktop && cuts[complete ? active : previewPhoto]?.place"
        class="ml-auto min-w-0 truncate font-normal text-(--edit-secondary)"
        >{{ cuts[complete ? active : previewPhoto].place }}</span
      >
    </h2>
    <button
      v-if="captionTools && desktop && !reviewing"
      type="button"
      class="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-system-blue/10 px-2 text-[13px] font-medium text-system-blue-contrast hover:bg-system-blue/20"
      @click="emit('openCaptions')"
    >
      <Captions :size="15" aria-hidden="true" />자막 설정
    </button>
    <button
      v-if="pictureTimeline.view && !reviewing"
      type="button"
      title="제목·장소명·자막의 예상 위치를 표시해요. 영상 파일에는 들어가지 않아요."
      :aria-pressed="guides"
      @click="guides = !guides"
      class="inline-flex min-h-9 shrink-0 items-center rounded-md px-2 text-xs text-slate-200 hover:bg-white/10 aria-pressed:bg-system-blue/15 aria-pressed:text-system-blue-contrast"
    >
      글자 영역
    </button>
    <button
      v-if="complete && needsPictureRender && !reviewing"
      type="button"
      class="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-system-blue-contrast hover:bg-white/10"
      @click="inspectPicture"
      title="원본 효과와 전환을 반영해 영상을 렌더링합니다"
    >
      {{ preparingPicture ? '기다리기 취소' : '정밀 미리보기' }}
    </button>
    <span
      v-else-if="renderedPicture && !reviewing"
      class="text-xs text-system-blue-contrast"
      role="status"
      >정밀 미리보기 준비됨</span
    >
  </div>
  <div
    ref="viewer"
    data-preview-screen
    class="relative grid min-h-40 flex-1 place-items-center overflow-hidden bg-black [container-type:size]"
  >
    <video
      v-if="complete"
      :ref="playback.video"
      :src="pictureUrl"
      :poster="hasPhoto(active) ? photoSrc(active) : undefined"
      aria-label="완성된 홍보 영상"
      playsinline
      preload="metadata"
      crossorigin="use-credentials"
      @loadedmetadata="metadataLoaded"
      @loadeddata="pictureSeekReady"
      @timeupdate="refreshTime"
      @seeking="seekingPicture = true"
      @seeked="pictureSeekReady"
      @emptied="seekingPicture = false"
      @error="seekingPicture = false"
      @play="!mappedLive && (playing = true)"
      @pause="!mappedLive && (playing = false)"
      @ended="playback.playbackEnded"
      :style="{
        filter: quickLook,
        opacity: needsPictureRender ? pictureOpacity(currentPicture) : 1
      }"
      class="absolute inset-0 size-full object-contain"
    >
      <track
        v-if="!pictureTimeline.view"
        kind="captions"
        label="한국어"
        srclang="ko"
        :src="url + '/captions' + versionQuery"
      /></video
    ><template v-else
      ><StoryboardPreview
        v-if="previewScript && hasPhoto(previewPhoto)"
        :cut="cuts[previewPhoto]"
        :source="photoSrc(previewPhoto)"
        :clock="time"
        :time="storyboardTime"
        :running="playing"
        :volume="audioEditor.draft.keepOriginal ? volume : 0"
        :audio="view.uploadedAudio ? url + '/audio' : null"
        @failure="markPhotoFailed(previewPhoto)" />
      <template v-else-if="hasPhoto(previewPhoto)"
        ><img
          class="absolute inset-0 size-full object-contain"
          :src="photoSrc(previewPhoto)"
          :alt="
            cuts[previewPhoto].place +
            (cuts[previewPhoto].photo?.origin === 'AI'
              ? ' AI 생성 이미지'
              : ' 참조 사진')
          "
          @error="markPhotoFailed(previewPhoto)"
        /><span
          v-if="previewPhoto !== active"
          class="absolute bottom-2 left-2 rounded-sm bg-black/80 px-2 py-1 text-xs text-white"
          >컷 {{ previewPhoto + 1 }} · {{ cuts[previewPhoto].place }}</span
        ></template
      ><template v-else
        ><LoaderCircle
          v-if="preparing"
          :size="26"
          :aria-label="photoStage || undefined"
          :aria-hidden="photoStage ? undefined : true"
          class="animate-spin text-(--edit-secondary) motion-reduce:animate-none" /><template
          v-else
          ><p v-if="current" class="text-sm text-(--edit-secondary)">
            {{
              current.photo
                ? '실제 사진을 불러오지 못했어요'
                : view.localMode
                  ? '참조 이미지가 아직 없어요'
                  : '사용 가능한 실제 사진을 찾지 못했어요'
            }}
          </p>
          <Film
            v-else
            :size="30"
            aria-hidden="true"
            class="text-(--edit-secondary)" /></template></template
    ></template>
    <audio
      v-if="mappedLive && !recordedSound && audioEditor.draft.keepOriginal"
      :ref="playback.clockAudio"
      crossorigin="use-credentials"
      preload="metadata"
      :src="pictureUrl"
      @loadedmetadata="syncOriginal"
    />
    <div
      v-if="needsPictureRender && visualEndpoint && layers.length"
      class="pointer-events-none absolute top-1/2 left-1/2 aspect-[9/16] w-[min(100cqw,56.25cqh)] -translate-x-1/2 -translate-y-1/2 overflow-hidden"
    >
      <LiveVisual
        v-for="{ layer, asset } in layers"
        :key="layer.id"
        :layer="layer"
        :asset="asset"
        :playing="playing"
        :url="visualEndpoint"
        :frame="audioFrame"
        @fail="
          pictureError =
            '미디어를 표시하지 못했어요. 정밀 미리보기에서 확인해 주세요.'
        "
      />
    </div>
    <div
      v-if="preparingPicture || (complete && seekingPicture && !playing)"
      role="status"
      class="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center justify-center gap-2 rounded-lg bg-black/80 px-3 py-2 text-xs whitespace-nowrap"
    >
      <LoaderCircle
        :size="16"
        aria-hidden="true"
        class="animate-spin motion-reduce:animate-none"
      />
      {{
        preparingPicture
          ? '정밀 미리보기 준비 중 · ' + previewSeconds + '초'
          : '영상 프레임 맞추는 중'
      }}
    </div>
    <button
      v-if="serverPreview && !pictureError && !seekingPicture"
      type="button"
      class="absolute top-3 left-1/2 -translate-x-1/2 rounded-lg border border-system-blue/30 bg-slate-950/90 px-3 py-2 text-xs whitespace-nowrap text-system-blue-contrast hover:bg-slate-900"
      @click="preparingPicture ? inspectPicture() : togglePlayback()"
    >
      {{ preparingPicture ? '기다리기 취소' : '효과 반영해 미리 재생' }}
    </button>
    <p
      v-if="pictureError"
      role="alert"
      class="absolute inset-x-4 bottom-3 rounded bg-black/80 px-3 py-2 text-xs text-red-300"
    >
      {{ pictureError }}
    </p>
    <div
      v-if="
        captionVisible &&
        caption &&
        (playing || !seekingPicture) &&
        !preparingPicture
      "
      class="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden"
      :class="crop"
      data-viewer-caption
    >
      <p
        :key="caption"
        :style="captionCss"
        class="absolute top-[79%] left-1/2 w-max max-w-[90%] -translate-x-1/2 -translate-y-1/2 rounded bg-black/85 px-[0.35em] py-[0.2em] text-center text-[clamp(9px,min(4.17cqw,2.34cqh),14px)] leading-tight wrap-break-word whitespace-pre-line text-white"
      >
        {{ caption }}
      </p>
    </div>
    <CompositionGuides v-if="guides && complete" />
    <StudioAudioPlayback
      v-if="audioEditor.draft.clips.length"
      :url="url"
      :clips="audioEditor.draft.clips"
      :voice-preview="audioEditor.voicePreview"
      :get-video="getVideo"
      :get-time="getTime"
      :playing="playing"
      :gain="volume / 100"
    />
  </div>
  <PlaybackControls
    :time="time"
    :playing="playing"
    :volume="volume"
    :can-preview="canPreview"
    :preparing-picture="preparingPicture"
    @step="stepFrames"
    @toggle="togglePlayback"
    @volume="volume = $event"
    @fullscreen="() => void viewer?.requestFullscreen?.().catch(() => {})"
  >
    <button
      v-if="captionTools"
      type="button"
      :class="tool"
      aria-label="자막 미리보기"
      :title="
        captionVisible ? '미리보기에서 자막 숨기기' : '미리보기에서 자막 보기'
      "
      :disabled="!hasCaptions && !previewScript"
      :aria-pressed="captionVisible"
      @click="captionVisible = !captionVisible"
    >
      <Captions :size="15" aria-hidden="true" />
    </button>
    <button
      v-if="pictureTimeline.view"
      type="button"
      :class="tool"
      aria-label="편집 자막 다운로드"
      title="자막 파일 다운로드"
      :disabled="!hasCaptions"
      @click="emit('downloadCaptions')"
    >
      <FileText :size="14" aria-hidden="true" />
    </button>
  </PlaybackControls>
</template>
