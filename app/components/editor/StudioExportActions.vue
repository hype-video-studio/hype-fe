<script setup lang="ts">
import { ArrowDownToLine, FileText, LoaderCircle } from '@lucide/vue';
import { tool, action } from '~/utils/editor/studioStyles';
import type { StudioVersions } from '~/composables/editor/useStudioVersions';
import type { StudioTimeline } from '~/composables/editor/useStudioTimeline';
const props = defineProps<{
  timeline: StudioTimeline;
  versions: StudioVersions;
  desktop: boolean;
  reviewing?: boolean;
  production?: boolean;
  mobileExports: HTMLDivElement | null;
  url: string;
}>();
const { complete, versionQuery, effectiveVersion, timelineEndpoint } =
  props.versions;
const { audioEditor, pictureTimeline, timelineBusy, exporting, reviewExport } =
  props.timeline;
const { captionTrack, captionChanged } = props.timeline.captions;
</script>
<template>
  <Teleport :to="mobileExports ?? 'body'" :disabled="desktop || !mobileExports">
    <button
      v-if="complete && (timelineEndpoint || audioEditor.modifiedSound)"
      :class="
        desktop
          ? production
            ? action + ' !bg-[#1475db] hover:!bg-[#0865c2]'
            : action
          : tool
      "
      type="button"
      :aria-label="exporting ? '편집 영상 만드는 중' : '영상 다운로드'"
      title="영상 다운로드"
      :disabled="
        reviewing ||
        timelineBusy ||
        !audioEditor.ready ||
        pictureTimeline.loading ||
        Boolean(timelineEndpoint && !pictureTimeline.view) ||
        pictureTimeline.conflict ||
        audioEditor.conflict
      "
      @click="reviewExport"
    >
      <LoaderCircle
        v-if="!desktop && exporting"
        :size="14"
        class="animate-spin motion-reduce:animate-none"
        aria-hidden="true"
      />
      <ArrowDownToLine v-else :size="14" aria-hidden="true" />
      <span v-if="desktop">
        {{
          exporting
            ? '편집 영상 만드는 중…'
            : production
              ? '내보내기'
              : '영상 다운로드'
        }}
      </span>
    </button>
    <a
      v-else-if="complete"
      :class="desktop ? action : tool"
      aria-label="영상 다운로드"
      title="영상 다운로드"
      :href="
        url +
        '/video' +
        (versionQuery ? versionQuery + '&' : '?') +
        'download=true'
      "
    >
      <ArrowDownToLine :size="14" aria-hidden="true" />
      <span v-if="desktop">영상 다운로드</span>
    </a>
    <a
      v-if="
        captionTrack.length &&
        !captionChanged &&
        !audioEditor.dirty &&
        !pictureTimeline.dirty &&
        audioEditor.lastExport &&
        audioEditor.lastExport.audioRevision === audioEditor.draft.revision &&
        audioEditor.lastExport.version === (effectiveVersion ?? null) &&
        audioEditor.lastExport.timelineRevision ===
          pictureTimeline.draft?.revision
      "
      :href="audioEditor.lastExport.caption"
      :class="
        desktop
          ? 'inline-flex min-h-9 items-center gap-1.5 rounded-md border border-(--edit-separator) px-2 text-xs focus-visible:outline-(--edit-accent)'
          : tool
      "
      aria-label="방금 내보낸 영상의 자막"
      title="방금 내보낸 영상의 자막"
    >
      <FileText :size="13" aria-hidden="true" />
      <span v-if="desktop">방금 내보낸 영상의 자막</span>
    </a>
  </Teleport>
</template>
