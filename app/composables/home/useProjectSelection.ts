import { computed, ref, type Ref } from 'vue';
import { studioPending } from '#shared/studio';
import type { RecentFlow } from '#shared/types/recent';

export function useProjectSelection(
  items: Ref<RecentFlow[]>,
  loading: Ref<boolean>
) {
  const selectionMode = ref(false);
  // Keep the full selection as the user navigates between result pages.
  const selected = ref(new Map<string, RecentFlow>());
  const selectable = computed(
    () =>
      new Map(
        items.value
          .filter(
            (item) =>
              !studioPending(item.status) && item.status !== 'VIDEO_UNCERTAIN'
          )
          .map((item) => [item.id, item])
      )
  );
  const selectableCount = computed(() => selectable.value.size);
  const pageSelected = computed(
    () =>
      selectableCount.value > 0 &&
      Array.from(selectable.value.keys()).every((id) => selected.value.has(id))
  );

  function canSelect(item: RecentFlow) {
    return !loading.value && selectable.value.has(item.id);
  }

  function toggleSelection(item: RecentFlow) {
    if (!canSelect(item)) return;
    if (!selected.value.delete(item.id)) selected.value.set(item.id, item);
  }

  function togglePage() {
    if (loading.value) return;
    const remove = pageSelected.value;
    for (const [id, item] of selectable.value) {
      if (remove) selected.value.delete(id);
      else selected.value.set(id, item);
    }
  }

  function stopSelecting() {
    selected.value.clear();
    selectionMode.value = false;
  }

  return {
    selectionMode,
    selected,
    selectableCount,
    pageSelected,
    canSelect,
    toggleSelection,
    togglePage,
    stopSelecting
  };
}
