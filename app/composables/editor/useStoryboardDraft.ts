import { computed, onMounted, shallowRef, watch } from 'vue';
import {
  TOTAL_SECONDS,
  type Script,
  type ScriptDraft,
  type StudioView
} from '#shared/studio';
import { EDITOR_FPS } from '#shared/studio-audio';
import {
  restoreStoryboard,
  recoverScript,
  type ScriptConflict,
  serializeStoryboard,
  storyboardPositions,
  type StoryboardDraft
} from '#shared/storyboard';

export function useStoryboardDraft(props: {
  url: string;
  view: StudioView;
  script: Script | null;
}) {
  const storageKey = computed(() => 'hype-storyboard-draft:' + props.url);
  const revision = computed(() =>
    props.script && props.view.scriptEditable ? props.view.scriptRevision : null
  );
  const conflicts = shallowRef<ScriptConflict[]>([]);
  const recovered = shallowRef(false);
  const pending = shallowRef<StoryboardDraft | null>(null);

  onMounted(() =>
    watch(
      [storageKey, revision],
      ([key, version]) => {
        pending.value = null;
        conflicts.value = [];
        recovered.value = false;
        if (!version || !props.script) return;
        try {
          const raw = sessionStorage.getItem(key);
          if (!raw) return;
          pending.value = restoreStoryboard(props.script, version, raw);
          if (!pending.value) {
            const merge = recoverScript(props.script, version, raw);
            if (merge) {
              pending.value = merge.draft;
              conflicts.value = merge.conflicts;
              recovered.value = true;
            } else sessionStorage.removeItem(key);
          }
        } catch {
          // Explicit saves work even if storage is unavailable or corrupted.
        }
      },
      { immediate: true }
    )
  );

  function update(next: StoryboardDraft | null) {
    pending.value = next;
    recovered.value = false;
    conflicts.value = [];
    if (!props.script || !revision.value) return;
    try {
      const raw = serializeStoryboard(props.script, revision.value, next);
      if (raw) sessionStorage.setItem(storageKey.value, raw);
      else sessionStorage.removeItem(storageKey.value);
    } catch {
      // Keep the in-memory edit when the tab cannot persist it.
    }
  }

  const draft = computed<ScriptDraft | null>({
    get: () => (pending.value?.kind === 'order' ? null : pending.value),
    set: update
  });
  const storyboardDirty = computed(() => pending.value?.kind === 'order');
  const storyboardOrder = computed<number[]>({
    get: () =>
      pending.value?.kind === 'order'
        ? pending.value.order
        : (props.script?.cuts.map((_, index) => index) ?? []),
    set: (order) =>
      update(
        order.some((cut, slot) => cut !== slot)
          ? { kind: 'order', order }
          : null
      )
  });
  const positions = computed(() =>
    storyboardDirty.value && props.script
      ? storyboardPositions(props.script.cuts, storyboardOrder.value)
      : []
  );
  function sourceTime(time: number) {
    const clip = positions.value.findLast((item) => item.start <= time);
    return clip
      ? Math.min(time, TOTAL_SECONDS - 1 / EDITOR_FPS) + clip.offset
      : time;
  }
  function previewTime(seconds: number) {
    const index = props.script?.cuts.findLastIndex(
      (cut) => cut.startSecond <= seconds
    );
    const clip = positions.value.find((item) => item.index === index);
    return seconds - (clip?.offset ?? 0);
  }
  return {
    draft,
    storyboardDirty,
    storyboardOrder,
    sourceTime,
    previewTime,
    conflicts,
    recovered
  };
}
