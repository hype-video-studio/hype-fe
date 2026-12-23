import { createPinia } from 'pinia';
import { createSSRApp, h, shallowRef } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createMemoryHistory, createRouter } from 'vue-router';
import { expect, it, vi } from 'vitest';
import { useStudioPhotos } from '~/composables/editor/useStudioPhotos';
import { useStudioVersions } from '~/composables/editor/useStudioVersions';
import FlowWorkspace from '~/components/flow/FlowWorkspace.vue';
import type { StudioView } from '#shared/studio';

const draft = {
  prompt: '경주 관광',
  status: 'VIDEO_PENDING',
  selection: {
    ideaId: 'idea-1',
    title: '경주 관광',
    hook: '',
    audioMode: 'SILENT'
  },
  script: {
    title: '경주 관광',
    musicStyle: null,
    cuts: [
      { startSecond: 0, endSecond: 12 },
      { startSecond: 12, endSecond: 20 },
      { startSecond: 20, endSecond: 30 }
    ].map((range, index) => ({
      ...range,
      title: `${index + 1}번 컷`,
      place: '경주',
      scene: '풍경',
      motion: '고정',
      lyric: null,
      photo: null,
      continuePrevious: false
    }))
  },
  scriptRevision: 'draft',
  scriptEditable: false,
  videoPlan: {
    segments: [
      {
        startSecond: 0,
        endSecond: 15,
        renderSeconds: 15,
        shots: [
          { cutIndex: 0, startSecond: 0, endSecond: 12 },
          { cutIndex: 1, startSecond: 12, endSecond: 15 }
        ]
      },
      {
        startSecond: 15,
        endSecond: 20,
        renderSeconds: 5,
        shots: [{ cutIndex: 1, startSecond: 15, endSecond: 20 }]
      },
      {
        startSecond: 20,
        endSecond: 30,
        renderSeconds: 10,
        shots: [{ cutIndex: 2, startSecond: 20, endSecond: 30 }]
      }
    ],
    segmentStatuses: ['READY', 'SUBMITTED', 'WAITING'],
    segmentProgress: [100, 45, null],
    readySegments: 1,
    maximumSeconds: 15,
    maximumReferences: 5
  },
  readyAssets: 1,
  totalAssets: 3,
  uploadedAudio: false,
  errorCode: null
} satisfies StudioView;

async function renderWorkspace(view: StudioView) {
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { apiBaseUrl: 'http://localhost:8080' }
  }));
  const app = createSSRApp(() =>
    h(FlowWorkspace, { id: 'flow-id', initial: view, editing: true })
  );
  app.use(createPinia());
  app.use(createRouter({ history: createMemoryHistory(), routes: [] }));
  return renderToString(app);
}

async function timelineCuts(view: StudioView) {
  const html = await renderWorkspace(view);
  const timeline = html.match(
    /aria-label="대본 장면 타임라인"[^>]*>(.*?)<\/ol>/s
  )?.[1];
  return timeline?.split('</li>').filter((item) => item.includes('<li'));
}

it('acknowledges a saved video job before the provider submits its first clip', async () => {
  const html = await renderWorkspace({
    ...draft,
    videoPlan: {
      ...draft.videoPlan,
      segmentStatuses: ['WAITING', 'WAITING', 'WAITING'],
      segmentProgress: [null, null, null],
      readySegments: 0
    },
    readyAssets: 0
  });
  expect(html).toContain(
    '생성 요청을 접수했어요. 영상 모델에 전달할 차례를 기다리고 있어요.'
  );
});

it('renders a spinner on each unfinished timeline cut while its video requests are pending', async () => {
  const cuts = await timelineCuts(draft);
  expect(cuts).toHaveLength(3);
  expect(cuts?.[0]).toContain('생성 완료');
  expect(cuts?.[0]).not.toContain('animate-spin');
  expect(cuts?.[1]).toContain('생성 중 · 45%');
  expect(cuts?.[1]).toContain('animate-spin');
  expect(cuts?.[2]).toContain('전달 대기');
  expect(cuts?.[2]).toContain('animate-spin');
});

it('shows photo composition on each cut without inventing a provider progress plan', async () => {
  const view = { ...draft, localMode: true, videoPlan: null };
  const cuts = await timelineCuts(view);
  expect(cuts).toHaveLength(3);
  for (const cut of cuts ?? []) {
    expect(cut).toContain('영상 합성 중');
    expect(cut).toContain('animate-spin');
  }
  const failed = await timelineCuts({ ...view, status: 'VIDEO_FAILED' });
  expect(failed).toHaveLength(3);
  for (const cut of failed ?? []) {
    expect(cut).not.toContain('영상 합성 중');
    expect(cut).not.toContain('animate-spin');
  }
});

it('marks only the cuts affected by a clip regeneration', async () => {
  const cuts = await timelineCuts({
    ...draft,
    renders: {
      published: 'original',
      attempt: 'redone',
      replacedSegments: [1],
      versions: [],
      plan: null
    }
  });
  expect(cuts).toHaveLength(3);
  expect(cuts?.[0]).toContain('기존 클립 유지');
  expect(cuts?.[0]).not.toContain('animate-spin');
  expect(cuts?.[1]).toContain('생성 중 · 45%');
  expect(cuts?.[1]).toContain('animate-spin');
  expect(cuts?.[2]).toContain('기존 클립 유지');
  expect(cuts?.[2]).not.toContain('animate-spin');
});

it('does not restart a fake elapsed clock after reopening a pending render', async () => {
  const original = await renderWorkspace(draft);
  expect(original).toContain('남은 구간 예상 시간');
  expect(original).not.toContain('0초 경과');
  const local = await renderWorkspace({
    ...draft,
    localMode: true,
    videoPlan: null,
    errorCode: 'LOCAL_COMPOSE'
  });
  expect(local).toContain('전체 합성 예상 시간');
  expect(local).not.toContain('0초 경과');
  const queued = await renderWorkspace({ ...draft, errorCode: 'QUEUE_FULL' });
  expect(queued).not.toContain('남은 구간 예상 시간');
});

it('keeps the published media available while a pending version locks timeline edits', () => {
  const view: StudioView = {
    ...draft,
    renders: {
      published: 'published',
      attempt: 'pending',
      replacedSegments: [],
      plan: null,
      versions: [
        {
          id: 'published',
          legacy: false,
          segments: draft.videoPlan.segments,
          replacedSegments: []
        }
      ]
    }
  };
  const state = useStudioVersions({ url: '/studio', view });
  expect(state.viewingAttempt.value).toBe(true);
  expect(state.effectiveVersion.value).toBe('published');
  expect(state.timelineEndpoint.value).toBeNull();
  state.redo.value = { choice: 'full', requestId: 'retry' };
  state.previewVersion('published');
  expect(state.redo.value).toBeNull();
  expect(state.timelineEndpoint.value).toBe(
    '/studio/timeline?version=published'
  );
});

it('counts missing photos, broken references and readable cards separately', () => {
  const script: NonNullable<StudioView['script']> = structuredClone(
    draft.script
  );
  const photo = {
    url: 'urn:hype:card:1',
    sourceUrl: null,
    credit: 'Hype',
    license: '장면 카드'
  };
  script.cuts[0]!.photo = photo;
  script.cuts[1]!.photo = { ...photo, url: 'photo.jpg' };
  const state = useStudioPhotos(
    { url: '/studio', script, view: { ...draft, script } },
    shallowRef(false)
  );
  state.markPhotoFailed(1);
  expect(state.readyCards.value).toBe(1);
  expect(state.unassignedPhotos.value).toBe(1);
  expect(state.unreadablePhotos.value).toBe(1);
  expect(state.missing.value).toBe(2);
  state.resetPhotoFailures();
  expect(state.missing.value).toBe(1);
  expect(state.hasPhoto(1)).toBe(true);
});
