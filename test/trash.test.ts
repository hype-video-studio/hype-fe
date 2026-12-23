import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import ProjectLibrary from '~/components/home/ProjectLibrary.vue';
import type { RecentResult } from '#shared/types/recent';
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

function renderLibrary(
  initial: RecentResult,
  initialTrash: boolean,
  initialPage = 1
) {
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { apiBaseUrl: '' } }));
  const app = createSSRApp(ProjectLibrary, {
    initial,
    initialTrash,
    initialPage
  });
  app.component('NuxtLink', {
    props: ['href'],
    setup(props, { slots }) {
      return () => h('a', { href: props.href }, slots.default?.());
    }
  });
  return renderToString(app);
}

it('keeps selection on recent projects and emptying on the trash page with no approval by default', async () => {
  const initial: RecentResult = {
    kind: 'ready',
    items: [{ ...project, status: 'COMPLETE' }],
    hasMore: false
  };
  const recent = await renderLibrary(initial, false);
  expect(recent).not.toContain('소재 선택');
  expect(recent).not.toContain('<time');
  expect(recent).toContain('title="경주 야경"');
  expect(recent).toContain('여러 개 선택');
  expect(recent).not.toContain('휴지통 비우기');
  expect(recent).toContain('/edit?flow=' + project.id);
  expect(recent).toContain(
    '/api/flows/' + project.id + '/studio/video/thumbnail'
  );
  expect(recent).toContain('aria-label="경주 야경 작업 관리"');
  expect(recent).not.toContain('aria-label="경주 야경 휴지통으로 이동"');
  const trash = await renderLibrary(initial, true);
  expect(trash).toContain('휴지통 비우기');
  expect(trash).toContain('복원하기');
  expect(trash).toContain('<time');
  expect(trash).not.toContain('여러 개 선택');
  expect(trash).not.toContain('영구 삭제');
});

it('shows only completed videos in recent cards', async () => {
  const html = await renderLibrary(
    {
      kind: 'ready',
      items: [
        project,
        { ...project, title: '미완성', status: 'VIDEO_FAILED' },
        { ...project, title: '생성중', status: 'VIDEO_PENDING' },
        {
          ...project,
          id: '12345678-e252-4628-bddd-cb4de385d003',
          status: 'COMPLETE'
        }
      ],
      hasMore: false
    },
    false
  );
  expect(html).not.toContain(project.id);
  expect(html).toContain('12345678-e252-4628-bddd-cb4de385d003');
  expect(html).not.toMatch(
    /미완성|생성중|영상 생성 중|영상 완성|>#54d0<|>#1234<|<time/
  );
});

it('shows the signed-out placeholder and skips project actions', async () => {
  const html = await renderLibrary({ kind: 'login' }, false);
  expect(html).toContain('최근 제작한 Hype');
  expect(html).toContain('로그인하면 최근 작업을 볼 수 있어요.');
  expect(html).not.toContain('작업 검색');
  expect(html).not.toContain('여러 개 선택');
});

it('uses shareable page links and keeps trash pagination in the trash', async () => {
  const initial: RecentResult = {
    kind: 'ready',
    items: [{ ...project, status: 'COMPLETE' }],
    hasMore: true
  };
  const first = await renderLibrary(initial, false);
  expect(first).toContain('href="/?recentPage=2#recent-hype-title"');
  const second = await renderLibrary(initial, false, 2);
  expect(second).toContain('href="/#recent-hype-title"');
  expect(second).toContain('href="/?recentPage=3#recent-hype-title"');
  const trash = await renderLibrary(initial, true, 2);
  expect(trash).toContain('href="/?trash=1#recent-hype-title"');
  expect(trash).toContain(
    'href="/?recentPage=3&amp;trash=1#recent-hype-title"'
  );
});
