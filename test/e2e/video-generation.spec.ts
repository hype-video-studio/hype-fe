import { openProjectHome } from './openProjectHome';
import { expect, test } from '@playwright/test';
import type { StudioView } from '../../shared/studio';
import type { VideoJob } from '../../app/utils/generation/external-video';
import type { NativeTask } from '../../app/utils/device/wan';

const id = '00000000-0000-4000-8000-000000000042';
const cuts = ['불국사', '첨성대'].map((place, index) => ({
  title: place,
  place,
  scene: place + '의 아침',
  motion: '다가가기',
  photo: {
    url: 'urn:hype:card:' + index,
    sourceUrl: null,
    credit: 'Hype',
    license: '장소 카드'
  },
  lyric: null,
  continuePrevious: false,
  startSecond: index * 15,
  endSecond: (index + 1) * 15
}));
const view: StudioView = {
  prompt: '경주 여행',
  status: 'REVIEW',
  localMode: true,
  canGenerateShots: true,
  selection: {
    ideaId: 'idea-1',
    title: '경주',
    hook: '경주 여행',
    audioMode: 'SILENT'
  },
  scriptRevision: 'saved',
  scriptEditable: true,
  videoPlan: {
    provider: 'local-photo',
    readySegments: 0,
    maximumSeconds: null,
    maximumReferences: null,
    segments: cuts.map(({ startSecond, endSecond }, cutIndex) => ({
      startSecond,
      endSecond,
      renderSeconds: endSecond - startSecond,
      shots: [{ startSecond, endSecond, cutIndex }]
    })),
    newWork: { seconds: 30, estimatedUsd: 0 },
    estimatedTotalUsd: 0
  },
  readyAssets: 0,
  totalAssets: 0,
  uploadedAudio: false,
  errorCode: null,
  script: { title: '경주', musicStyle: null, cuts }
};

test('free video is default and only reviewed, explicitly selected shots can reach a model', async ({
  page
}) => {
  const jobId = '00000000-0000-4000-8000-000000000043';
  const offered = cuts.map((cut, index) => ({
    index,
    title: cut.title,
    seconds: 15,
    billableSeconds: 15,
    prompt: 'Keep the lighting stable.',
    upload: false,
    available: true
  }));
  const quote = {
    scriptRevision: 'saved',
    revision: 'immutable',
    unavailable: null,
    cuts: offered,
    models: [
      {
        id: 'OMNI_1080P',
        name: 'Gemini Omni 1.2 Flash · 1080p',
        usdMicrosPerSecond: 104256,
        pricingPage:
          'https://aistudio.google.com/docs/pricing#gemini-omni-1.2-flash'
      },
      {
        id: 'OMNI_720P',
        name: 'Gemini Omni 1.2 Flash · 720p',
        usdMicrosPerSecond: 69504,
        pricingPage:
          'https://aistudio.google.com/docs/pricing#gemini-omni-1.2-flash'
      }
    ]
  };
  const prompt = 'A gentle breeze moves the leaves.';
  const key = 'AQ.offline-test-only';
  const photoRender = Promise.withResolvers<void>();
  const finishPoll = Promise.withResolvers<void>();
  let polls = 0;
  let localPosts = 0;
  await page.route('**/api/flows/' + id + '/studio', async (route) => {
    expect(route.request().method()).toBe('GET');
    polls++;
    await finishPoll.promise;
    return route.fulfill({
      json: {
        ...view,
        status: 'VIDEO_FAILED',
        errorCode: 'LOCAL_COMPOSE_FAILED'
      }
    });
  });
  const googleRender = Promise.withResolvers<void>();
  let latest: VideoJob | null = null;
  const requests: { name: string; key?: string; text: string }[] = [];
  await page.route('**/api/start', (route) => route.fulfill({ json: { id } }));
  await page.route('**/api/workspace?*', (route) =>
    route.fulfill({ json: { view } })
  );
  // Intercept every studio request. A test must never contact a paid API.
  await page.route('**/api/flows/**/studio/**', async (route) => {
    const req = route.request(),
      name = new URL(req.url()).pathname.split('/studio/')[1];
    const data = (json: unknown) => route.fulfill({ json });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204 });
    if (name === 'wan/status') return data({ latest: null });
    if (name === 'wan')
      return data({
        revision: 'saved',
        cuts: offered,
        csrf: 'test',
        latest: null,
        machine: {
          gpu: 'RTX 2080',
          memory: 8192,
          free: 6500,
          ram: 16384,
          available: 8000,
          profiles: ['STAGED'],
          enhancement: true,
          problem: null
        }
      });
    if (name === 'motion')
      return data({ revision: 'saved', cuts: offered, csrf: 'test' });
    if (name === 'audio-edit')
      return data({
        media: [],
        arrangement: { revision: 0, clips: [], keepOriginal: true }
      });
    if (
      name.startsWith('photos/') ||
      name === 'external/jobs/' + jobId + '/photos/1'
    ) {
      expect(req.method()).toBe('GET');
      expect(req.headers()['x-hype-video-key']).toBeUndefined();
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="40"/>'
      });
    }
    if (name === 'video' && req.method() === 'POST') {
      localPosts++;
      await photoRender.promise;
      return route.fulfill({
        status: 202,
        json: {
          ...view,
          status: 'VIDEO_PENDING',
          scriptEditable: false,
          errorCode: 'LOCAL_COMPOSE'
        }
      });
    }
    if (!name.startsWith('external')) return route.abort();
    requests.push({
      name,
      key: req.headers()['x-hype-video-key'],
      text: req.postData() ?? ''
    });
    if (name === 'external') return data({ quote, latest, csrf: 'test' });
    const job = {
      id: jobId,
      phase: 'READY',
      version: 0,
      finished: 0,
      ticket: null,
      error: null,
      model: 'OMNI_720P',
      cuts: [{ ...offered[1], prompt }],
      usdMillis: 1043,
      approval: 'immutable'
    };
    if (name === 'external/jobs') return data(job);
    if (name === 'external/jobs/' + jobId + '/close') {
      expect(req.headers()['x-hype-video-key']).toBeUndefined();
      return data({ ...latest, phase: 'CLOSED', ticket: null });
    }
    if (name === 'external/jobs/' + jobId + '/step') {
      await googleRender.promise;
      return data({
        ...job,
        phase: 'UNKNOWN',
        version: 2,
        error: 'CONFIRM_RECEIPT'
      });
    }
    return route.abort();
  });
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: true });
  const photos = button('영상 생성');
  const effects = button('컷별 AI 효과 설정');
  await expect(photos).toHaveAccessibleDescription(
    /사진을 한 장씩 천천히 확대.*예상 15~40초.*무료/
  );
  await expect(effects).toHaveAccessibleDescription(
    /고른 컷에 입체감이나 동작.*내 PC 무료.*Google Gemini 유료/
  );
  await expect(effects).toHaveAttribute('aria-haspopup', 'dialog');
  await photos.click();
  const review = page.getByRole('dialog', { name: '영상 생성 계획' });
  await expect(review.getByText(/내 PC에서 사진 합성 · 무음/)).toBeVisible();
  await expect(review.getByText('2컷 · 30초 · 세로 FHD')).toBeVisible();
  await expect(review.getByText('예상 소요 시간 약 15~40초')).toBeVisible();
  await expect(
    review.getByRole('button', { name: /대본과 참조 사진 확인/ })
  ).toHaveCount(2);
  await review.getByRole('button', { name: '취소' }).click();
  expect(localPosts).toBe(0);
  await photos.click();
  await review.getByRole('button', { name: '생성 시작' }).click();
  const composing = button('영상 만드는 중');
  await expect(composing).toBeDisabled();
  await expect(page.getByText(/남은 시간 약/)).toBeVisible();
  await expect(review).toBeHidden();
  await expect(composing.locator('svg')).toHaveClass(/animate-spin/);
  const timeline = page.getByRole('list', { name: '대본 장면 타임라인' });
  await expect(timeline.getByText('영상 합성 중')).toHaveCount(cuts.length);
  photoRender.resolve();
  await expect.poll(() => polls).toBe(1);
  await expect(composing.locator('svg')).toHaveClass(/animate-spin/);
  await expect(timeline.getByText('영상 합성 중')).toHaveCount(cuts.length);
  finishPoll.resolve();
  await expect(button('영상 다시 시도')).toBeEnabled();
  await expect(page.getByText(/영상을 합치지 못했어요/)).toBeVisible();
  await expect(page.getByText(/남은 시간 약/)).toHaveCount(0);
  expect(localPosts).toBe(1);
  await expect(timeline.getByText('영상 합성 중')).toHaveCount(0);
  await effects.click();
  await expect(
    page.getByRole('dialog', { name: '컷별 AI 효과 설정' })
  ).toBeVisible();
  await expect(page.getByText(/대본 사진에서 원하는 컷/)).toBeVisible();
  expect(localPosts).toBe(1);
  await expect(button('내 PC · 무료')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/미리보기 준비 예상 3~10초/)).toBeVisible();
  await expect(page.getByText(/2컷 적용 예상/)).toBeVisible();
  await button('전체 해제').click();
  await expect(page.getByText(/컷 적용 예상/)).toHaveCount(0);
  await button('AI 동작 생성').click();
  await expect(page.getByText(/1컷 · AI 후처리 포함/)).toBeVisible();
  const total = page
    .getByRole('dialog', { name: '컷별 AI 효과 설정' })
    .getByText(/예상 소요 시간/);
  const single = await total.innerText();
  await page.getByRole('checkbox', { name: '2번 컷 첨성대' }).check();
  await expect(page.getByText(/2컷 · AI 후처리 포함/)).toBeVisible();
  expect(await total.innerText()).not.toBe(single);
  await page.getByRole('checkbox', { name: /AI 동작 보간/ }).uncheck();
  await expect(page.getByText(/2컷 · 기본 보간 포함/)).toBeVisible();
  expect(requests).toHaveLength(0);
  await button('Google Gemini · 유료').click();
  const next = button('전송 내용과 요금 확인');
  await expect(next).toBeDisabled();
  await expect(
    page.getByRole('radio', { name: 'Gemini Omni 1.2 Flash · 1080p' })
  ).toBeChecked();
  await page
    .getByRole('radio', { name: 'Gemini Omni 1.2 Flash · 720p' })
    .check();
  await page.getByRole('checkbox', { name: '2번 컷 선택' }).check();
  const estimate = page.getByText('예상 소요 시간 약 30초~4분');
  await expect(estimate).toBeVisible();
  await page.getByRole('checkbox', { name: '1번 컷 선택' }).check();
  await expect(page.getByText('예상 소요 시간 약 1~7분')).toBeVisible();
  await page.getByRole('checkbox', { name: '1번 컷 선택' }).uncheck();
  await page.getByText('사진 확인 · 지시문 편집').nth(1).click();
  const edit = page.getByRole('textbox', { name: '2번 컷 지시문' });
  await edit.fill('  ');
  await expect(estimate).toHaveCount(0);
  await expect(next).toBeDisabled();
  await edit.fill(prompt);
  await next.click();
  await expect(estimate).toBeVisible();
  await expect(page.getByText(/계획용 추정치/)).toBeVisible();
  const pay = button(/Google 영상 생성 · 약 \$1\.043/);
  const password = page.getByLabel('Google Gemini API 키');
  const consent = page.getByRole('checkbox', { name: /요금이 발생/ });
  await expect(pay).toBeDisabled();
  await password.fill(key);
  await expect(pay).toBeDisabled();
  await consent.check();
  await expect(pay).toBeEnabled();
  await button('모델·컷 변경').click();
  await next.click();
  await expect(password).toHaveValue('');
  await expect(consent).not.toBeChecked();
  expect(requests.map((r) => r.name)).toEqual(['external']);
  await password.fill(key);
  await consent.check();
  await pay.click();
  const rendering = page
    .getByRole('status')
    .filter({ hasText: '2번 컷 요청 중' });
  await expect(rendering.locator('svg')).toHaveClass(/animate-spin/);
  await expect(page.getByText(/남은 시간 약/)).toBeVisible();
  googleRender.resolve();
  await expect(rendering).toHaveCount(0);
  await expect(page.getByText('접수 내역 확인이 필요해요')).toBeVisible();
  await expect(page.getByText(/남은 시간 약/)).toHaveCount(0);
  expect(requests.map((r) => r.name)).toEqual([
    'external',
    'external/jobs',
    'external/jobs/' + jobId + '/step'
  ]);
  expect(JSON.parse(requests[1].text)).toMatchObject({
    cuts: [1],
    prompts: [prompt],
    model: 'OMNI_720P',
    usdMillis: 1043,
    confirmed: true
  });
  expect(requests.map((r) => r.key)).toEqual([undefined, undefined, key]);
  for (const request of requests) expect(request.text).not.toContain(key);
  await page.keyboard.press('Escape');
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  ).not.toContain(key);

  latest = {
    id: jobId,
    approval: 'legacy',
    version: 3,
    phase: 'POLLING',
    model: 'STANDARD',
    finished: 0,
    ticket: 'offline-legacy-receipt',
    error: null,
    usdMillis: 1260,
    cuts: [offered[1]]
  };
  await effects.click();
  await button('Google Gemini · 유료').click();
  await expect(
    page.getByText('이전 외부 영상 작업', { exact: true })
  ).toBeVisible();
  await expect(password).toHaveCount(0);
  await expect(
    page.getByText('offline-legacy-receipt', { exact: false })
  ).toHaveCount(0);
  await page.getByText('남은 컷 중단 또는 작업 종료').click();
  const close = button('임시 파일 삭제하고 종료');
  await expect(close).toBeDisabled();
  await page.getByRole('checkbox', { name: /중단 후에는/ }).check();
  await close.click();
  await expect(page.getByText('이전 작업을 종료했어요')).toBeVisible();
  expect(requests.slice(3).map((r) => r.name)).toEqual([
    'external',
    'external/jobs/' + jobId + '/close'
  ]);
});

for (const { name, width, height, phase, terminal } of [
  {
    name: 'desktop',
    width: 1366,
    height: 768,
    phase: 'COMPLETE',
    terminal: 'AI 영상 완성 · 결과 보기'
  },
  {
    name: 'mobile',
    width: 390,
    height: 844,
    phase: 'CANCELLED',
    terminal: 'AI 동작 · 상태 보기'
  }
]) {
  test(`background Wan status recovers without resubmitting on ${name}`, async ({
    page
  }) => {
    const job: NativeTask = {
      id: '00000000-0000-4000-8000-000000000044',
      requestId: '00000000-0000-4000-8000-000000000045',
      profile: 'COMPACT',
      phase: 'DENOISE',
      finished: 0,
      cuts: [0],
      started: Date.now(),
      active: true
    };
    const calls: string[] = [];
    let reads = 0;
    await page.route('**/api/start', (route) =>
      route.fulfill({ json: { id } })
    );
    await page.route('**/api/workspace?*', (route) =>
      route.fulfill({ json: { view } })
    );
    await page.route('**/api/flows/**/studio/**', (route) => {
      const request = route.request();
      const name = new URL(request.url()).pathname.split('/studio/')[1];
      if (name === 'wan' || name.startsWith('wan/')) {
        calls.push(request.method() + ' ' + name);
        if (request.method() !== 'GET' || name !== 'wan/status')
          return route.abort();
        reads++;
        if (reads === 2) return route.fulfill({ status: 503 });
        return route.fulfill({
          json: {
            latest:
              reads === 1
                ? job
                : {
                    ...job,
                    phase,
                    active: false,
                    finished: phase === 'COMPLETE' ? 1 : 0
                  }
          }
        });
      }
      if (name === 'audio-edit')
        return route.fulfill({
          json: {
            media: [],
            arrangement: { revision: 0, clips: [], keepOriginal: true }
          }
        });
      if (name.startsWith('photos/'))
        return route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="40"/>'
        });
      return route.abort();
    });
    await page.setViewportSize({ width, height });
    await page.clock.install();
    await openProjectHome(page);
    await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
    await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
    const spinner = page.locator('svg[class*="animate-spin"]');
    const active = page.getByRole('button', {
      name: 'AI 동작 · 움직임 생성 중 (0/1)',
      exact: true
    });
    await expect(active.filter({ has: spinner })).toBeVisible();
    await expect(
      page.getByRole('dialog', { name: '컷별 AI 효과 설정' })
    ).toHaveCount(0);

    await page.clock.fastForward(3000);
    const reconnecting = page.getByRole('button', {
      name: 'AI 동작 · 상태 다시 확인 중',
      exact: true
    });
    await expect(reconnecting.filter({ has: spinner })).toBeVisible();

    await page.clock.fastForward(6000);
    const result = page.getByRole('button', { name: terminal, exact: true });
    await expect(result.first()).toBeVisible();
    await expect(result.filter({ has: spinner })).toHaveCount(0);
    await expect(reconnecting).toHaveCount(0);

    await page.clock.fastForward(30000);
    expect(calls).toEqual(Array(3).fill('GET wan/status'));
  });
}

test('the original provider flow keeps the plan, cancellation, revision and one explicit approval', async ({
  page
}) => {
  const original: StudioView = {
    ...view,
    localMode: false,
    canGenerateShots: false,
    videoRevision: 'plan-1',
    videoPlan: {
      provider: 'agnes-video-2.5-flash',
      maximumSeconds: 15,
      maximumReferences: 5,
      readySegments: 1,
      segmentStatuses: ['READY', 'WAITING'],
      segments: cuts.map(({ startSecond, endSecond }, cutIndex) => ({
        startSecond,
        endSecond,
        renderSeconds: 15,
        shots: [{ cutIndex, startSecond, endSecond }]
      })),
      estimatedTotalUsd: 1.25
    }
  };
  const writes: unknown[] = [];
  const answer = Promise.withResolvers<void>();
  await page.route('**/api/start', (route) => route.fulfill({ json: { id } }));
  await page.route('**/api/workspace?*', (route) =>
    route.fulfill({ json: { view: original } })
  );
  await page.route('**/api/flows/**/studio/**', async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() === 'POST') {
      expect(path).toBe('/api/flows/' + id + '/studio/video');
      writes.push(req.postDataJSON());
      await answer.promise;
      return route.fulfill({
        json: { ...original, status: 'VIDEO_FAILED', errorCode: 'VIDEO_FAILED' }
      });
    }
    if (path.endsWith('/audio-edit'))
      return route.fulfill({
        json: {
          media: [],
          arrangement: { revision: 0, clips: [], keepOriginal: true }
        }
      });
    if (path.includes('/photos/'))
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="40"/>'
      });
    return route.abort();
  });
  await page.clock.install();
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill(original.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const open = page.getByRole('button', { name: '영상 생성', exact: true });
  await expect(open).toBeEnabled();
  await open.click();
  const dialog = page.getByRole('dialog', { name: '영상 생성 계획' });
  await expect(dialog.getByText('새 영상 요청 1건 · 15초')).toBeVisible();
  await expect(dialog.getByText('예상 소요 시간 약 3~11분')).toBeVisible();
  await expect(dialog.getByText(/이번 요청 예상 정가 \$1\.25/)).toBeVisible();
  await dialog.getByRole('button', { name: '취소' }).click();
  expect(writes).toEqual([]);
  await open.click();
  await dialog.getByRole('button', { name: '생성 시작' }).click();
  await expect(page.getByText(/남은 시간 약/)).toBeVisible();
  await page.clock.fastForward(12 * 60 * 1000);
  await expect(page.getByText(/예상보다 오래 걸리고 있어요/)).toBeVisible();
  expect(writes).toEqual([{ confirmed: true, revision: 'plan-1' }]);
  answer.resolve();
  await expect(
    page.getByRole('button', { name: '영상 다시 시도' })
  ).toBeVisible();
  await expect(page.getByText(/예상보다 오래 걸리고 있어요/)).toHaveCount(0);
  expect(writes).toHaveLength(1);
});

test('local music stays editable and the plan counts one score before any work', async ({
  page
}) => {
  const scored: StudioView = {
    ...view,
    selection: { ...view.selection!, audioMode: 'INSTRUMENTAL' },
    script: { ...view.script!, musicStyle: '해 질 무렵' },
    videoPlan: {
      ...view.videoPlan!,
      newAudio: { provider: 'ace-step-local', estimatedUsd: 0 }
    }
  };
  const writes: string[] = [];
  await page.route('**/api/start', (route) => route.fulfill({ json: { id } }));
  await page.route('**/api/workspace?*', (route) =>
    route.fulfill({ json: { view: scored } })
  );
  await page.route('**/api/flows/**', (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() !== 'GET') {
      writes.push(path);
      return route.abort();
    }
    if (path.includes('/photos/'))
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="40"/>'
      });
    if (path.endsWith('/wan/status'))
      return route.fulfill({ json: { latest: null } });
    if (path.endsWith('/audio-edit'))
      return route.fulfill({
        json: {
          media: [],
          arrangement: { revision: 0, clips: [], keepOriginal: true }
        }
      });
    return route.abort();
  });
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const generate = page.getByRole('button', { name: '영상 생성', exact: true });
  await expect(generate).toHaveAccessibleDescription(/예상 2~4분/);
  await generate.click();
  const plan = page.getByRole('dialog', { name: '영상 생성 계획' });
  await expect(
    plan.getByText(/내 PC에서 사진 합성 · AI 배경음악/)
  ).toBeVisible();
  await expect(plan.getByText('예상 소요 시간 약 2~4분')).toBeVisible();
  await plan.getByRole('button', { name: '취소' }).click();
  await page.getByRole('button', { name: '제목·음악 수정' }).click();
  const style = page.getByRole('combobox', { name: '음악 스타일' });
  await expect(style).toHaveValue('해 질 무렵');
  await style.selectOption('기와 너머');
  await expect(generate).toBeDisabled();
  await style.press('Escape');
  expect(writes).toEqual([]);
});

test('previewing a new effect version keeps the published edit and updates only the preview URL', async ({
  page
}) => {
  const first = '00000000-0000-4000-8000-000000000091';
  const effect = '00000000-0000-4000-8000-000000000092';
  const completed: StudioView = {
    ...view,
    status: 'COMPLETE',
    scriptEditable: false,
    videoPlan: null,
    canCopyStoryboard: true,
    generationRevision: 'published-revision',
    renders: {
      published: first,
      attempt: null,
      plan: null,
      replacedSegments: [],
      versions: [first, effect].map((id, i) => ({
        id,
        legacy: i === 0,
        segments: [],
        replacedSegments: []
      }))
    }
  };
  const mutations: string[] = [];
  const timelines: string[] = [];
  let workspaceReads = 0;
  await page.route('**/api/start', (route) => route.fulfill({ json: { id } }));
  await page.route('**/api/workspace?*', (route) => {
    workspaceReads++;
    return route.fulfill({ json: { view: completed } });
  });
  await page.route('**/api/flows/**', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() !== 'GET') {
      mutations.push(url.pathname);
      return route.abort();
    }
    if (url.pathname.endsWith('/timeline'))
      timelines.push(url.searchParams.get('version') ?? '');
    if (url.pathname.endsWith('/wan/status'))
      return route.fulfill({ json: { latest: null } });
    if (url.pathname.endsWith('/audio-edit'))
      return route.fulfill({
        json: {
          media: [],
          arrangement: { revision: 0, clips: [], keepOriginal: true }
        }
      });
    return route.fulfill({ status: 404 });
  });
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const versions = page.getByRole('combobox', { name: '영상 버전' });
  await expect(versions).toHaveValue(first);
  const copy = page.getByRole('button', { name: '대본 사본 만들기' });
  await expect(copy).toBeVisible();
  const initialReads = workspaceReads;
  await versions.selectOption(effect);
  await expect(copy).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp('flow=' + id + '&version=' + effect));
  await expect(versions).toHaveValue(effect);
  await expect(versions.locator('option').first()).toHaveText('버전 1 · 기본');
  await expect(
    page.getByRole('button', { name: '이 버전을 기본으로' })
  ).toBeVisible();
  await expect.poll(() => timelines.includes(effect)).toBe(true);
  await versions.selectOption(first);
  await expect(versions).toHaveValue(first);
  await expect(
    page.getByRole('button', { name: '이 버전을 기본으로' })
  ).toHaveCount(0);
  await expect(copy).toBeVisible();
  await expect.poll(() => timelines).toEqual([first, effect, first]);
  expect(workspaceReads).toBe(initialReads);
  expect(mutations).toEqual([]);
});
