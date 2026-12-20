import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import ProjectLibrary from '~/components/home/ProjectLibrary.vue';
import { isTrashPreview } from '#shared/trash';

const project = {
  id: '54d0decd-e252-4628-bddd-cb4de385d003',
  title: '경주 야경',
  status: null,
  coverCutIndex: null
};
const entry = {
  ...project,
  deletedAt: '2026-12-19T05:22:13.123456Z',
  busy: false
};
const revision = 'a'.repeat(64);

afterEach(() => {
  vi.unstubAllGlobals();
});

it('accepts a full trash snapshot including busy projects but never a broken or duplicated preview', () => {
  expect(isTrashPreview({ items: [], revision })).toBe(true);
  expect(isTrashPreview({ items: [{ ...entry, busy: true }], revision })).toBe(
    true
  );
  for (const value of [
    null,
    { items: [entry] },
    { items: [entry], revision: '' },
    { items: [entry, entry], revision },
    { items: [entry, null], revision },
    { items: [{ ...entry, busy: undefined }], revision },
    { items: [{ ...entry, title: null }], revision },
    { items: [{ ...entry, id: 'bad' }], revision },
    { items: [{ ...entry, deletedAt: 'unknown' }], revision }
  ])
    expect(isTrashPreview(value)).toBe(false);
});

it('keeps selection on recent projects and emptying on the trash page with no approval by default', async () => {
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { apiBaseUrl: '' } }));
  const render = (initialTrash: boolean) =>
    renderToString(
      h(ProjectLibrary, {
        initialTrash,
        initial: { kind: 'ready', items: [project], hasMore: false }
      })
    );
  const recent = await render(false);
  expect(recent).toContain('여러 개 선택');
  expect(recent).not.toContain('휴지통 비우기');
  expect(recent).toContain('/flow/' + project.id);
  const trash = await render(true);
  expect(trash).toContain('휴지통 비우기');
  expect(trash).toContain('복원하기');
  expect(trash).not.toContain('여러 개 선택');
  expect(trash).not.toContain('영구 삭제');
});
