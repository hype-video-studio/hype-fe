import { ref } from 'vue';
import { expect, it } from 'vitest';
import { useProjectSelection } from '~/composables/home/useProjectSelection';
import type { RecentFlow } from '#shared/types/recent';

function project(
  id: string,
  status: RecentFlow['status'] = 'REVIEW'
): RecentFlow {
  return { id, title: id, status, coverCutIndex: null };
}

it('toggles only the current page and retains selections from previous pages', () => {
  const page = ref([project('a'), project('b')]);
  const state = useProjectSelection(page, ref(false));
  state.selectionMode.value = true;
  state.toggleSelection(page.value[0]);
  expect(state.pageSelected.value).toBe(false);
  page.value = [project('c'), project('d', 'COMPLETE')];
  state.togglePage();
  expect([...state.selected.value.keys()]).toEqual(['a', 'c', 'd']);
  expect(state.pageSelected.value).toBe(true);
  state.togglePage();
  expect([...state.selected.value.keys()]).toEqual(['a']);
  state.stopSelecting();
  expect(state.selected.value.size).toBe(0);
  expect(state.selectionMode.value).toBe(false);
});

it('excludes pending or uncertain projects from individual and bulk actions', () => {
  const page = ref([
    project('a', 'VIDEO_PENDING'),
    project('b', 'SCRIPT_PENDING'),
    project('c', 'VIDEO_UNCERTAIN')
  ]);
  const state = useProjectSelection(page, ref(false));
  page.value.forEach(state.toggleSelection);
  state.togglePage();
  expect(state.selected.value.size).toBe(0);
  expect(state.selectableCount.value).toBe(0);
  expect(state.pageSelected.value).toBe(false);
  page.value.push(project('d', null));
  state.togglePage();
  expect([...state.selected.value.keys()]).toEqual(['d']);
  expect(state.pageSelected.value).toBe(true);
});

it('does not change the selection while a page is loading', () => {
  const page = ref([project('a')]);
  const loading = ref(true);
  const state = useProjectSelection(page, loading);
  state.toggleSelection(page.value[0]);
  state.togglePage();
  expect(state.selected.value.size).toBe(0);
  expect(state.canSelect(page.value[0])).toBe(false);
  loading.value = false;
  expect(state.canSelect(page.value[0])).toBe(true);
});
