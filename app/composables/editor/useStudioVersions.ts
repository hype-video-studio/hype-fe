import { shallowRef, computed, watch } from 'vue';
import { linkedVideo, versionSuffix } from '#shared/editorSnapshot';
import { providerEstimate } from '~/utils/generation/generation-time';
import { type ClipRedo, type StudioView } from '#shared/studio';
export function useStudioVersions(props: {
  url: string;
  view: StudioView;
  initialVersion?: string;
}) {
  const preview = shallowRef<string | null>(
    linkedVideo(props.view, props.initialVersion)
  );
  const redo = shallowRef<{
    choice: 'full' | ClipRedo;
    requestId: string;
  } | null>(null);
  watch(
    () => props.initialVersion,
    (version) => {
      preview.value = linkedVideo(props.view, version);
      redo.value = null;
    }
  );
  const renders = computed(() => props.view.renders);
  const versions = computed(() => renders.value?.versions ?? []);
  const attempt = computed(() => renders.value?.attempt ?? null);
  const published = computed(() => renders.value?.published ?? null);
  const currentPreview = computed(
    () =>
      preview.value ??
      (props.view.status === 'VIDEO_PENDING' ? attempt.value : null) ??
      published.value
  );
  const displayedVersion = computed(() =>
    versions.value.find((version) => version.id === currentPreview.value)
  );
  const viewingAttempt = computed(
    () =>
      currentPreview.value !== null &&
      currentPreview.value === attempt.value &&
      !displayedVersion.value
  );
  const effectiveVersion = computed(
    () => displayedVersion.value?.id ?? published.value
  );
  const versionQuery = computed(() => versionSuffix(effectiveVersion.value));
  const complete = computed(
    () => props.view.status === 'COMPLETE' || published.value !== null
  );
  const timelineEndpoint = computed(() =>
    complete.value && !viewingAttempt.value
      ? props.url + '/timeline' + versionQuery.value
      : null
  );
  const displayDefault = computed(
    () => currentPreview.value === published.value
  );
  const redoPlan = computed(() => renders.value?.plan);
  const requestCount = computed(() =>
    redo.value?.choice === 'full'
      ? redoPlan.value?.fullRequests
      : redo.value?.choice.segments.length
  );
  const redoWork = computed(() =>
    redo.value?.choice === 'full'
      ? redoPlan.value?.fullWork
      : redo.value?.choice.work
  );
  const redoEstimate = computed(() =>
    providerEstimate(requestCount.value, redoPlan.value?.provider)
  );

  function previewVersion(id: string) {
    preview.value = id;
    redo.value = null;
  }

  return {
    renders,
    versions,
    attempt,
    published,
    currentPreview,
    displayedVersion,
    viewingAttempt,
    effectiveVersion,
    versionQuery,
    complete,
    timelineEndpoint,
    displayDefault,
    redo,
    redoPlan,
    requestCount,
    redoWork,
    redoEstimate,
    previewVersion
  };
}
export type StudioVersions = ReturnType<typeof useStudioVersions>;
