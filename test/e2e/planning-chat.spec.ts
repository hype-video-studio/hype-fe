import { openProjectHome } from './openProjectHome';
import { test, expect, type Locator } from '@playwright/test';
import type { PlanningTurn } from '../../shared/planningThread';

const draft = {
  ideaId: 'idea-2',
  phase: 'REVIEW',
  revision: 'r1',
  index: 0,
  summary: '두 장면을 구성했어요.',
  history: [],
  cuts: ['오프닝', '엔딩'].map((title) => ({
    title,
    prompt: title + ' 연출',
    ready: false
  }))
};
const rendered = {
  ...draft,
  revision: 'r2',
  phase: 'MUSIC',
  index: 2,
  cuts: draft.cuts.map((c) => ({ ...c, ready: true })),
  music: {
    reason: '현장음을 살려요.',
    instrumental: '잔잔한 피아노',
    vocal: '담백한 노래'
  }
};
test('search evidence, follow-up and music stay in the same flow', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000712';
  const prompt = '경주 월정교 여행 영상 만들어 줘';
  const turns: PlanningTurn[] = [];
  let approved = false;
  let secondReady = false;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/start') return route.fulfill({ json: { id } });
    if (url.pathname === '/api/workspace')
      return route.fulfill({
        json: {
          view: { prompt, localMode: false, status: null, selection: null },
          ideas: null
        }
      });
    if (url.pathname.endsWith('/ideas')) {
      const { message, previous } = request.postDataJSON();
      expect(url.searchParams.get('stream')).toBe('true');
      expect(previous).toBe(prompt);
      const steps: PlanningTurn['steps'] = [
        {
          kind: 'place',
          label: '여행 조건 확인',
          details: ['경주', '월정교'],
          sources: []
        },
        {
          kind: 'db',
          label: '관광지 DB · tourism_places · 1곳',
          details: ['월정교'],
          sources: []
        },
        {
          kind: 'web',
          label: '웹 검색',
          details: ['월정교 운영 시간'],
          sources: ['https://example.com/bridge']
        },
        {
          kind: 'web',
          label: '웹 검색',
          details: ['경주 야경 명소'],
          sources: []
        },
        {
          kind: 'summary',
          label: '경주에서 밤 산책을 즐길 세 가지 코스를 골랐어요.',
          details: [],
          sources: []
        }
      ];
      const ideas = ['idea-1', 'idea-2', 'idea-3'].map((id, i) => ({
        id,
        title: (message ? '야경' : '경주') + ' 산책 ' + (i + 1),
        hook: '남천에 비친 월정교의 붉은 기둥을 따라 걸어요.',
        itinerary: ['월정교'],
        keyword: ['반영', '야경', '등불'][i]
      }));
      turns.push({
        message: message || prompt,
        steps,
        ideas,
        elapsedMs: 16432
      });
      return route.fulfill({
        contentType: 'text/event-stream',
        body:
          steps
            .map((step) => 'event:step\ndata:' + JSON.stringify(step) + '\n\n')
            .join('') +
          'event:result\ndata:' +
          JSON.stringify({ turns }) +
          '\n\n'
      });
    }
    if (url.pathname.endsWith('/studio/production')) {
      if (request.method() === 'GET')
        return route.fulfill({
          json: {
            csrf: 'token',
            state: approved
              ? {
                  ...rendered,
                  cuts: draft.cuts.map((cut, index) => ({
                    ...cut,
                    ready: index === 1 && secondReady,
                    stage:
                      index === 1 && secondReady ? 'COMPLETE' : 'POLL_VIDEO'
                  }))
                }
              : null
          }
        });
      expect(request.headers()['x-csrf-token']).toBe('token');
      const body = request.postDataJSON();
      expect(body.ideaId).toBe('idea-2');
      if (body.action === 'start') return route.fulfill({ json: draft });
      if (body.action === 'approve') {
        expect(body).toMatchObject({
          confirmed: true,
          prompts: ['첫 장면은 넓게', '엔딩 연출']
        });
        approved = true;
        return route.fulfill({
          json: { ...draft, revision: 'pay', phase: 'VIDEO' }
        });
      }
      expect(body).toMatchObject({
        action: 'finish',
        mode: 'VOCAL',
        message: '직접 수정한 음악',
        confirmed: true
      });
      return route.fulfill({
        json: {
          ...rendered,
          phase: 'COMPLETE',
          revision: 'r3',
          mode: 'VOCAL',
          direction: body.message,
          scored: true
        }
      });
    }
    if (url.pathname.includes('/studio/production/'))
      return route.fulfill({ status: 204 });
    return route.continue();
  });
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill(prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  await expect(
    page.getByText('경주에서 밤 산책을 즐길 세 가지 코스를 골랐어요.')
  ).toBeVisible();
  const work = page.getByRole('button', { name: '16초 동안 작업함' });
  await work.click();
  await expect(page.getByText('웹 탐색 2회')).not.toBeVisible();
  await work.click();
  await page.getByText('웹 탐색 2회').click();
  await expect(page.getByText('월정교 운영 시간')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'example.com/bridge' })
  ).toHaveAttribute('href', 'https://example.com/bridge');
  await page.getByText('관광지 DB', { exact: false }).click();
  await expect(
    page.getByText('월정교', { exact: true }).first()
  ).toBeAttached();
  const cards = page
    .getByRole('list', { name: '기획안 비교' })
    .getByRole('button');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const badges = cards.locator(':scope > span:first-child');
    await expect(badges).toHaveText(['반영', '야경', '등불']);
    for (const offset of await badges.evaluateAll((nodes) =>
      nodes.map((node) => {
        const badge = node.getBoundingClientRect(),
          card = node.parentElement!.getBoundingClientRect();
        return Math.abs(
          badge.left + badge.width / 2 - card.left - card.width / 2
        );
      })
    ))
      expect(offset).toBeLessThan(1);
    const boxes = await cards.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().toJSON())
    );
    expect(boxes).toHaveLength(3);
    expect(boxes[0].left).toBeGreaterThanOrEqual(0);
    expect(boxes[2].right).toBeLessThanOrEqual(width);
    for (const [i, box] of boxes.entries()) {
      expect(box.top).toBe(boxes[0].top);
      expect(box.height).toBe(boxes[0].height);
      if (i) expect(box.left).toBeGreaterThan(boxes[i - 1].right);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const field = page.getByRole('textbox', { name: '기획안 추가 요청' });
  await field.fill('야경으로 바꿔 줘');
  await field.press('Enter');
  await expect(page.getByRole('list', { name: '기획안 비교' })).toHaveCount(2);
  await expect(page.getByText('경주 산책 1', { exact: true })).toBeAttached();
  const main = page.getByRole('main');
  const history = main.getByRole('region', { name: '대화 내역' });
  await expect(history.locator('footer')).toHaveCount(0);
  const footer = main.locator('footer').filter({ has: field });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 640 });
    await history.evaluate((panel) => (panel.scrollTop = panel.scrollHeight));
    expect(await main.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(
      0
    );
    const panel = (await main.boundingBox())!;
    const bottom = (await footer.boundingBox())!;
    expect(bottom.y + bottom.height).toBeCloseTo(panel.y + panel.height, 0);
    await page.mouse.move(width / 2, bottom.y - 40);
    await page.mouse.wheel(0, 600);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
    );
    expect(await footer.boundingBox()).toEqual(bottom);
    const last = (await cards.last().boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(bottom.y + 1);
    await history.evaluate((panel) => (panel.scrollTop -= 120));
    expect(await footer.boundingBox()).toEqual(bottom);
    const scrolled = (await cards.last().boundingBox())!;
    expect(scrolled.y + scrolled.height).toBeGreaterThan(bottom.y);
    await history.evaluate((panel) => (panel.scrollTop = panel.scrollHeight));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await history.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await field.fill('첫 장면\n다음 장면\n마지막 장면');
  await expect
    .poll(async () => {
      const last = (await cards.last().boundingBox())!;
      return last.y + last.height - (await footer.boundingBox())!.y;
    })
    .toBeLessThanOrEqual(1);
  await field.fill('');
  await page.getByRole('button', { name: /야경 산책 2/ }).click();
  await expect(
    page.getByRole('button', { name: /야경 산책 2/ })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '노래' })).toHaveCount(0);
  await page
    .getByRole('textbox', { name: '컷 1 영상 프롬프트' })
    .fill('첫 장면은 넓게');
  await page.getByRole('button', { name: '승인하고 영상 제작' }).click();
  await expect(page.getByText('영상 생성 중')).toBeVisible();
  await page.getByRole('button', { name: '노래' }).click();
  const direction = page.getByRole('textbox', { name: '음악 제작 프롬프트' });
  await expect(direction).toHaveValue('담백한 노래');
  await direction.fill('직접 수정한 음악');
  secondReady = true;
  await expect(page.getByLabel('컷 2 영상')).toBeVisible();
  await expect(page.getByLabel('컷 1 영상', { exact: true })).toHaveCount(0);
  await expect(direction).toHaveValue('직접 수정한 음악');
  await page.getByRole('button', { name: '음악 생성 및 합성' }).click();
  await expect(page.locator('audio[controls]')).toHaveCount(1);
  await expect(page.locator('video[controls]')).toHaveCount(3);
  await expect(
    page.getByRole('link', { name: '편집 화면으로 이동' })
  ).toBeVisible();
  expect(turns).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('a casual conversation can become a non-travel storyboard and open the editor', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000713';
  const prompt = '안녕, 1분 정도 이야기할 수 있어?';
  const topic = '홈카페 딸기 라테';
  const turns: PlanningTurn[] = [];
  const ideas = ['idea-1', 'idea-2', 'idea-3'].map((id, i) => ({
    id,
    title: topic + ' ' + (i + 1),
    hook: '딸기를 얇게 썰어요.'
  }));
  let editor: object | undefined;
  let stripReads = 0;
  const assistantRequests: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem('hype-prompt:v2', '임시 주제')
  );
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const json = (data: unknown) => route.fulfill({ json: data });
    if (pathname === '/api/start') {
      expect(request.postDataJSON()).toEqual({
        prompt,
        requestId: expect.any(String)
      });
      return json({ id });
    }
    if (pathname === '/api/workspace')
      return json({
        view: editor ?? { prompt, status: null, selection: null, script: null },
        ideas: null
      });
    if (
      pathname.endsWith('/production/final') ||
      pathname.endsWith('/studio/video')
    ) {
      // Keep range responses and allow the editor's credentialed video request.
      const response = await route.fetch({
        url: new URL('/edit/osaka_excerpt.mp4', page.url()).href
      });
      return route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'access-control-allow-origin': new URL(page.url()).origin,
          'access-control-allow-credentials': 'true'
        }
      });
    }
    if (pathname.endsWith('/timeline/filmstrip')) {
      stripReads++;
      return route.fulfill({
        path: 'public/opengraph-image.jpg',
        contentType: 'image/jpeg'
      });
    }
    if (pathname.endsWith('/studio/edit-tools'))
      return json({ csrf: 'test-editor' });
    if (pathname.endsWith('/studio/edit-tools/translate')) {
      expect(request.headers()['x-csrf-token']).toBe('test-editor');
      expect(request.postDataJSON()).toMatchObject({
        target: 'en',
        lines: [{ text: '딸기' }, { text: '우유' }]
      });
      return json({ lines: ['Strawberry', 'Milk'] });
    }
    if (pathname.endsWith('/studio/edit-assistant')) {
      assistantRequests.push(request.method());
      return route.fulfill({ status: 503 });
    }
    if (pathname.endsWith('/studio/timeline/media'))
      return json(
        request.method() === 'POST'
          ? {
              id: 'photo',
              kind: 'PHOTO',
              name: '라테.jpg',
              durationFrames: 720
            }
          : []
      );
    if (pathname.endsWith('/studio/audio-edit'))
      return json({
        media: [{ id: 'song', name: '봄날.mp3', durationFrames: 240 }],
        arrangement: { revision: 0, keepOriginal: true, clips: [] }
      });
    if (pathname.endsWith('/studio/timeline')) {
      const sourceCuts = ['딸기', '우유'].map((title, i) => ({
        title,
        caption: '',
        startFrame: i * 360,
        endFrame: (i + 1) * 360
      }));
      const original = {
        revision: 0,
        markers: [],
        clips: sourceCuts.map((cut, cutIndex) => ({
          id: cut.title,
          cutIndex,
          sourceInFrame: cut.startFrame,
          sourceOutFrame: cut.endFrame
        }))
      };
      return json({ sourceCuts, original, arrangement: original });
    }
    if (pathname.endsWith('/ideas')) {
      const { message, count } = request.postDataJSON();
      expect(count).toBe(turns.length);
      const answer = count
        ? '딸기 라테의 색이 잘 드러나는 구성을 준비할게요.'
        : '물론이죠. 어떤 이야기를 나눠 볼까요?';
      turns.push({
        message: message || prompt,
        answer,
        steps: [],
        ideas: count ? ideas : [],
        elapsedMs: 1000
      });
      return route.fulfill({
        contentType: 'text/event-stream',
        body:
          'event:result\ndata:' +
          JSON.stringify({
            topic: count ? topic : prompt,
            general: !!count,
            turns
          }) +
          '\n\n'
      });
    }
    if (pathname.endsWith('/studio/production')) {
      if (request.method() === 'GET')
        return json({ csrf: 'token', state: null });
      const body = request.postDataJSON();
      expect(body.ideaId).toBe(ideas[0].id);
      if (body.action === 'start')
        return json({ ...draft, ideaId: ideas[0].id });
      if (body.action === 'approve')
        return json({ ...rendered, ideaId: ideas[0].id });
      expect(body.mode).toBe('SILENT');
      const selection = {
        ideaId: ideas[0].id,
        title: ideas[0].title,
        hook: ideas[0].hook,
        audioMode: 'SILENT'
      };
      editor = {
        prompt: topic,
        status: 'COMPLETE',
        production: true,
        selection: { ...selection, general: true },
        script: {
          title: topic,
          musicStyle: null,
          cuts: ['딸기', '우유'].map((place, i) => ({
            place,
            title: place,
            scene: '딸기 라테 만들기',
            motion: 'Zoom',
            photo: null,
            lyric: null,
            continuePrevious: false,
            startSecond: i * 15,
            endSecond: (i + 1) * 15
          }))
        },
        scriptEditable: false,
        scriptRevision: 'v1',
        videoPlan: null,
        readyAssets: 0,
        totalAssets: 0,
        uploadedAudio: false,
        errorCode: null
      };
      return json({
        ...rendered,
        ideaId: ideas[0].id,
        phase: 'COMPLETE',
        revision: 'r3',
        mode: 'SILENT'
      });
    }
    if (pathname.startsWith('/api/flows/')) return json({});
    return route.continue();
  });
  await openProjectHome(page);
  const input = page.getByRole('textbox', { name: '영상 주제' });
  await expect(input).toHaveValue('');
  await expect(
    page.getByText(/작성 중이던 주제|여행 영상 · 9:16 · 30초|이어서 편집/)
  ).toHaveCount(0);
  await input.fill(prompt);
  await input.press('Enter');
  await expect(
    page.getByText('물론이죠. 어떤 이야기를 나눠 볼까요?')
  ).toBeVisible();
  await expect(page.getByRole('list', { name: '기획안 비교' })).toHaveCount(0);
  const chat = page.getByRole('textbox', { name: '기획안 추가 요청' });
  await chat.fill('딸기 라테 만드는 영상 기획해 줘');
  await chat.press('Enter');
  await page.getByRole('button', { name: /홈카페 딸기 라테 1/ }).click();
  await expect(page.getByText(/관광지 DB/)).toHaveCount(0);
  await page.getByRole('button', { name: '승인하고 영상 제작' }).click();
  await page.getByRole('button', { name: '현장음만' }).click();
  await page.getByRole('button', { name: '현장음으로 완성' }).click();
  const original = await page.locator('[data-project-chat]').elementHandle();
  const film = page.locator('[data-final-video]');
  await expect(film).toHaveJSProperty('videoWidth', 360);
  await film.evaluate(
    (node: HTMLVideoElement) =>
      new Promise<void>((resolve) => {
        node.addEventListener('seeked', () => resolve(), { once: true });
        node.currentTime = 2;
      })
  );
  await expect(film).toHaveJSProperty('currentTime', 2);
  // Observe short-lived animation surfaces without depending on a particular refresh rate.
  const effects = await page.evaluateHandle(() => {
    const seen = { film: false, shots: 0 };
    const observer = new MutationObserver(() => {
      seen.film ||= !!document.querySelector('[data-lifted-video]');
      seen.shots = Math.max(
        seen.shots,
        document.querySelectorAll('[data-flying-shot]').length
      );
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return { seen, observer };
  });
  await page.getByRole('link', { name: '편집 화면으로 이동' }).click();
  await expect(page).toHaveURL(new RegExp('/edit\\?flow=' + id));
  await expect(page.locator('[data-edit-workspace]')).toBeVisible();
  const header = page.locator('header #editor-heading');
  await expect(header.getByRole('heading')).toHaveText(topic);
  await expect(header.locator('button, a')).toHaveCount(0);
  await expect(
    page
      .locator('[data-pane="viewer"]')
      .getByRole('button', { name: /자막 설정|글자 영역/ })
  ).toHaveCount(0);
  await expect(page.getByAltText('발표 QR 코드')).toHaveCount(0);
  const preview = page.locator('[data-pane="viewer"]');
  const chatPane = page.locator('[data-pane="script"]');
  await expect(
    chatPane.getByRole('heading', { name: 'AI', exact: true })
  ).toBeVisible();
  const folder = chatPane.getByRole('button', { name: '편집 도구 폴더' });
  const tools = page.getByRole('complementary', { name: '미디어 편집 도구' });
  await expect(folder).toHaveAttribute('aria-expanded', 'false');
  await expect(tools).toBeHidden();
  const previewBox = await preview.boundingBox();
  const chatBox = await chatPane.boundingBox();
  const mediaBox = await page.locator('[data-pane="media"]').boundingBox();
  expect(mediaBox!.x + mediaBox!.width).toBeLessThanOrEqual(chatBox!.x);
  expect(chatBox!.x + chatBox!.width).toBeLessThanOrEqual(previewBox!.x);
  expect(Math.abs(previewBox!.width - chatBox!.width)).toBeLessThan(1);
  expect(previewBox!.height).toEqual(chatBox!.height);
  const scenes = page.getByRole('list', { name: '편집 영상 컷' });
  await expect(
    page.locator('[data-pane="media"]').getByText(topic, { exact: true })
  ).toHaveCount(0);
  const firstScene = scenes.getByRole('listitem').first();
  await expect(firstScene).toContainText('딸기');
  await expect(firstScene).toContainText('0초 – 15초');
  await expect(firstScene.getByText('딸기 라테 만들기')).toBeVisible();
  await expect(page.locator('[data-script-scroll]')).toHaveCount(0);
  const history = page.locator('[data-edit-history] [data-project-chat]');
  await expect(history).toContainText(prompt);
  await expect(history).toContainText('딸기 라테 만드는 영상 기획해 줘');
  await expect(history).toContainText(
    '딸기 라테의 색이 잘 드러나는 구성을 준비할게요.'
  );
  await expect(history).toContainText('홈카페 딸기 라테 1 선택');
  await expect(page.getByRole('group', { name: '편집 요청 예시' })).toHaveCount(
    0
  );
  await expect(page.getByText('어느 장면을 다듬을까요?')).toHaveCount(0);
  await expect(page.locator('[data-edit-chat]')).not.toContainText(
    /음악 원본 듣기|처음부터 보기|편집 시작|과정 보기 [켬끔]/
  );
  await expect(page.locator('[data-preview-screen] video')).toHaveJSProperty(
    'currentTime',
    2
  );
  await expect(page.locator('[data-studio-flight]')).toHaveCount(0);
  expect(
    await effects.evaluate(({ seen, observer }) => {
      observer.disconnect();
      return seen;
    })
  ).toEqual({ film: true, shots: 2 });
  expect(stripReads).toBe(1);
  expect(
    await original!.evaluate((el) => !!el.closest('[data-edit-history]'))
  ).toBe(true);
  await page.goBack();
  await expect(
    page.getByRole('link', { name: '편집 화면으로 이동' })
  ).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goForward();
  await expect(history).toContainText(prompt);
  await expect(page.locator('[data-studio-flight]')).toHaveCount(0);
  expect(
    await original!.evaluate((el) => !!el.closest('[data-edit-history]'))
  ).toBe(true);
  const editInput = page.getByRole('textbox', {
    name: '편집 요청',
    exact: true
  });
  await editInput.fill('입력 유지 확인');
  await folder.click();
  await expect(folder).toHaveAttribute('aria-expanded', 'true');
  const uploadMedia = tools.getByRole('button', { name: '사진·영상 올리기' });
  const checkMediaFolder = async () => {
    await expect(
      tools.getByRole('heading', { name: '내 미디어' })
    ).toBeVisible();
    await expect(uploadMedia).toBeVisible();
    await expect(tools.getByRole('group', { name: '미디어 종류' })).toHaveCount(
      0
    );
    await expect(
      tools.getByRole('button', { name: /^(음악|자막)$/ })
    ).toHaveCount(0);
  };
  await checkMediaFolder();
  await expect(firstScene).toBeVisible();
  await expect(
    page.locator('[data-pane="media"] [aria-label="미디어 종류"]')
  ).toHaveCount(0);
  const headers = await page
    .locator(
      '[data-pane="media"] > header h2, [data-pane="script"] > header h2, [data-pane="viewer"] > div:first-child h2'
    )
    .evaluateAll((nodes) =>
      nodes.map((node) => [
        node.parentElement!.clientHeight,
        getComputedStyle(node).fontSize,
        getComputedStyle(node.parentElement!).borderBottomWidth,
        getComputedStyle(node.parentElement!).backdropFilter
      ])
    );
  await expect(page.locator('[data-pane="media"] > header')).toHaveText(
    '장면 목록'
  );
  expect(headers).toHaveLength(3);
  expect(headers[0]).toEqual([
    48,
    '14px',
    '0px',
    expect.stringContaining('blur(')
  ]);
  expect(headers[1]).toEqual(headers[0]);
  expect(headers[2]).toEqual([48, '14px', '0px', 'none']);
  const checkPreviewBounds = async () => {
    const bounds = await preview.evaluate((pane) => {
      const header = pane.firstElementChild!.getBoundingClientRect();
      const video = pane.querySelector('video')!;
      const rect = video.getBoundingClientRect();
      return {
        gap: rect.top - header.bottom,
        inside: rect.bottom <= pane.getBoundingClientRect().bottom + 0.5,
        fit: getComputedStyle(video).objectFit
      };
    });
    expect(bounds).toEqual({ gap: 0, inside: true, fit: 'contain' });
  };
  await checkPreviewBounds();
  await folder.click();
  await expect(tools).toBeHidden();
  await expect(editInput).toHaveValue('입력 유지 확인');
  await checkPreviewBounds();
  await folder.click();
  await checkMediaFolder();
  await folder.click();
  await expect(firstScene).toBeVisible();
  const timeline = page.locator('[data-pane="timeline"]');
  await expect(
    timeline.getByRole('checkbox', { name: /원본 소리/ })
  ).toHaveCount(0);
  const addTrack = (name: string) =>
    timeline.getByRole('button', { name, exact: true }).click();
  const dragBy = async (target: Locator, pixels: number) => {
    const bounds = (await target.boundingBox())!;
    const x = bounds.x + bounds.width / 2,
      y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + pixels, y, { steps: 6 });
    await page.mouse.up();
  };
  const boundary = timeline.getByRole('separator', {
    name: '1번째 컷 길이 조절'
  });
  await dragBy(boundary, 55);
  await expect(boundary).not.toHaveAttribute('aria-valuenow', '360');
  await addTrack('영상 편집 실행 취소');
  await expect(boundary).toHaveAttribute('aria-valuenow', '360');
  await addTrack('사진·영상 추가');
  const quick = page.getByRole('dialog');
  await expect(quick).toContainText('현재 컷');
  await quick.locator('input[type=file]').setInputFiles({
    name: '라테.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('fixture')
  });
  await expect(
    timeline.getByRole('list', { name: '컷 위 미디어' })
  ).toContainText('라테.jpg');
  await expect(tools).toBeHidden();
  await addTrack('영상 편집 실행 취소');
  await addTrack('자막 추가');
  await quick.getByRole('textbox', { name: '자막 문구' }).fill('오늘의 라테');
  await quick.getByRole('button', { name: '추가', exact: true }).click();
  const cue = timeline.getByRole('button', { name: '오늘의 라테' });
  await expect(cue).toBeVisible();
  const end = cue.locator('[data-edge=end]');
  const oldWidth = (await cue.boundingBox())!.width;
  await dragBy(end, 50);
  await expect
    .poll(async () => (await cue.boundingBox())!.width)
    .toBeGreaterThan(oldWidth + 30);
  await expect(quick).toBeHidden();
  await cue.click();
  await quick.getByRole('textbox').fill('아침의 라테');
  await quick.getByRole('button', { name: '적용' }).click();
  await expect(timeline.getByText('아침의 라테')).toBeVisible();
  await addTrack('음악 추가');
  await quick.getByRole('button', { name: '추가', exact: true }).click();
  await expect(
    timeline.getByRole('slider', { name: '음악 음량' })
  ).toBeVisible();
  const music = timeline.locator('[data-audio-clip]');
  const musicWidth = (await music.boundingBox())!.width;
  await dragBy(music.locator('[data-edge=end]'), -64);
  await expect
    .poll(async () => (await music.boundingBox())!.width)
    .toBeLessThan(musicWidth - 45);
  await addTrack('음악 편집 실행 취소');
  await addTrack('음악 편집 실행 취소');
  await timeline.locator('[data-picture-clip]').first().click();
  await addTrack('영상 편집 실행 취소');
  await addTrack('영상 편집 실행 취소');
  await addTrack('영상 편집 실행 취소');
  await expect(timeline.locator('[data-caption-lane]')).not.toContainText(
    '라테'
  );
  await expect(tools).toBeHidden();
  const send = async (text: string) => {
    await editInput.fill(text);
    await editInput.press('Enter');
  };
  const log = page.getByRole('log', { name: '편집 대화 내역' });
  const steps = page.locator('[data-edit-step]');
  await send('음악 열어 줘');
  await expect(quick).toHaveAccessibleName('음악 추가');
  await expect(tools).toBeHidden();
  await page.keyboard.press('Escape');
  await send('자막 열어 줘');
  await expect(quick.getByRole('textbox')).toBeVisible();
  await quick.locator('input[type=file]').setInputFiles({
    name: 'test.srt',
    mimeType: 'text/plain',
    buffer: Buffer.from('1\n00:00:00,000 --> 00:00:01,000\n파일 자막\n')
  });
  await quick.getByRole('button', { name: '가져오기' }).click();
  await expect(timeline.getByText('파일 자막')).toBeVisible();
  await addTrack('영상 편집 실행 취소');
  await send('“딸기” 장면 재생해 줘');
  await expect(page.locator('[data-preview-screen] video')).toHaveJSProperty(
    'paused',
    false
  );
  await send('일시 정지');
  await send('두 번째 장면 첫 2초에 자막 넣어 줘');
  await expect(log).toContainText('어떤 문구를 넣을까요');
  await send('우유 한 잔');
  await expect(steps).toHaveCount(1);
  const guide = page.locator('[data-edit-guide]');
  await expect(guide).toHaveCount(0);
  await expect(page.locator('[data-guide-toolbar]')).toHaveCount(0);
  await expect(steps.first()).toContainText('15초 – 17초');
  await expect(steps.first()).toContainText('우유 한 잔');
  await send('저장해 줘');
  await expect(log).toContainText('적용하거나 취소');
  await send('적용해 줘');
  await expect(log).toContainText('1개를 편집에 적용');
  await send('되돌려 줘');
  await expect(log).toContainText('편집을 되돌렸어요');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('[data-guide-toolbar]')).toHaveCount(0);
  await send('모든 자막을 영어로 바꿔 줘');
  await expect(steps).toHaveCount(2);
  await expect(steps.first()).toContainText('Strawberry');
  await expect(guide).toHaveAttribute('data-guide-mode', 'scene');
  await expect(guide).toHaveCSS('pointer-events', 'none');
  await expect(guide).toHaveAttribute('data-typing', 'true');
  await expect(editInput).toBeFocused();
  await editInput.press('Escape');
  await expect(guide).toHaveCount(0);
  await page.getByRole('button', { name: '편집 과정 다시 보기' }).click();
  await expect(guide).toBeVisible();
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await expect(guide).toHaveCount(0);
  await expect(steps).toHaveCount(2);
  await send('취소');
  await expect(steps).toHaveCount(0);
  await expect(history).toContainText(prompt);
  const screen = preview.locator('[data-preview-screen]');
  const position = screen.getByRole('slider', { name: '미리보기 재생 위치' });
  await position.press('Home');
  await screen.getByRole('button', { name: '다음 프레임' }).click();
  await expect(position).toHaveValue('1');
  await screen.getByRole('button', { name: '이전 프레임' }).click();
  await expect(position).toHaveValue('0');
  await screen.getByRole('button', { name: '재생', exact: true }).click();
  await expect(screen.getByRole('button', { name: '일시 정지' })).toBeVisible();
  await expect(screen.locator('.controls')).toHaveCSS('opacity', '0');
  await screen.hover();
  await expect(screen.locator('.controls')).toHaveCSS('opacity', '1');
  await screen.click();
  await expect(
    screen.getByRole('button', { name: '재생', exact: true })
  ).toBeVisible();
  await position.press('Home');
  await position.press('ArrowRight');
  await expect(position).toHaveValue('1');
  const mute = screen.getByRole('button', { name: '음소거' });
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  await screen.getByRole('button', { name: '전체 화면' }).click();
  await screen.getByRole('button', { name: '전체 화면 종료' }).click();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator('[data-mobile-nav="viewer"]').click();
  await expect(position).toBeVisible();
  await checkPreviewBounds();
  await expect(
    screen.getByRole('button', { name: '전체 화면' })
  ).toBeInViewport({ ratio: 1 });
  await page.locator('[data-mobile-nav="timeline"]').click();
  await expect(preview).toBeVisible();
  await expect(preview).toBeInViewport();
  await addTrack('자막 추가');
  await expect(quick.getByRole('textbox')).toBeVisible();
  await quick.getByRole('button', { name: '취소' }).click();
  await page.locator('[data-mobile-nav="chat"]').click();
  await folder.click();
  await checkMediaFolder();
  await folder.click();
  await expect(editInput).toBeVisible();
  await send('음악 열어 줘');
  await expect(quick).toHaveAccessibleName('음악 추가');
  await expect(quick.getByRole('checkbox', { name: /원본 소리/ })).toHaveCount(
    0
  );
  await expect(page.locator('[data-mobile-nav=timeline]')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await page.keyboard.press('Escape');
  await page.locator('[data-mobile-nav=chat]').click();
  await page.setViewportSize({ width: 960, height: 660 });
  await folder.click();
  await expect(tools).toBeVisible();
  await expect(preview).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => (await tools.boundingBox())?.width ?? 0)
    .toBeGreaterThan(215);
  await expect(
    screen.getByRole('button', { name: '전체 화면' })
  ).toBeInViewport({ ratio: 1 });
  await expect(firstScene).toBeVisible();
  await uploadMedia.press('Escape');
  await expect(folder).toHaveAttribute('aria-expanded', 'false');
  expect(assistantRequests).toEqual([]);
  expect(turns).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('resumes the approved project and retries only the interrupted second cut', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000714';
  const ideas = ['idea-1', 'idea-2', 'idea-3'].map((id, i) => ({
    id,
    title: '해변 산책 ' + i,
    hook: '해변의 파도'
  }));
  let reads = 0;
  const production = {
    ...draft,
    phase: 'VIDEO',
    index: 1,
    error: 'UNCERTAIN',
    cuts: [{ ...draft.cuts[0], ready: true }, draft.cuts[1]]
  };
  const actions: string[] = [];
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (json: unknown) => route.fulfill({ json });
    if (path === '/api/start') return json({ id });
    if (path === '/api/workspace')
      return json({
        view: {
          production: true,
          status: 'REVIEW',
          prompt: '강릉',
          selection: { ideaId: ideas[1].id }
        },
        ideas,
        production
      });
    if (path.endsWith('/studio/production')) {
      if (request.method() === 'GET') {
        reads++;
        return json({ csrf: 'token', state: production });
      }
      expect(request.headers()['x-csrf-token']).toBe('token');
      const body = request.postDataJSON();
      actions.push(body.action);
      expect(body).toMatchObject({
        revision: 'r1',
        confirmed: true,
        message: '파도가 밀려온다'
      });
      return json(rendered);
    }
    if (path.includes('/production/')) return route.fulfill({ status: 204 });
    return route.continue();
  });
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill('강릉');
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  await expect(page.getByRole('alert')).toContainText('중복 과금');
  expect(reads).toBe(0);
  expect(actions).toEqual([]);
  await expect(page.locator('video')).toHaveCount(1);
  await page.getByRole('alert').getByRole('textbox').fill('파도가 밀려온다');
  await page
    .getByRole('button', { name: '추가 비용 가능성을 확인하고 재요청' })
    .click();
  await expect(page.locator('video')).toHaveCount(2);
  expect(actions).toEqual(['retry']);
  expect(reads).toBe(1);
});

test('a saved reply can recover a single pitch and then show two alternatives', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000715';
  const prompt = '역삼역 SSAFY';
  const first = {
    message: prompt,
    answer: '교육과 일상을 함께 담을게요.',
    steps: [],
    ideas: [],
    elapsedMs: 30
  };
  const cards = ['교육', '일상'].map((keyword, i) => ({
    keyword,
    id: 'pitch-' + i,
    title: keyword + ' 소개',
    hook: '첫 장면'
  }));
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (json: unknown) => route.fulfill({ json });
    if (path === '/api/start') return json({ id });
    if (path === '/api/workspace')
      return json({
        view: { prompt, status: null, selection: null },
        thread: {
          topic: prompt,
          turns: [first],
          pending: { brief: prompt, general: true }
        }
      });
    if (path.endsWith('/ideas')) {
      const { count, message } = route.request().postDataJSON();
      const turns: PlanningTurn[] = [
        {
          ...first,
          ideas: cards.slice(0, 1),
          steps: [
            {
              kind: 'web',
              label: '웹 검색',
              details: ['SSAFY 교육 과정'],
              sources: ['https://www.ssafy.com/']
            }
          ]
        }
      ];
      if (count === 0) expect(message).toBe(prompt);
      else
        turns.push({
          ...first,
          message,
          answer: '다른 방향도 있어요.',
          ideas: cards
        });
      return route.fulfill({
        contentType: 'text/event-stream',
        body:
          'event:result\ndata:' +
          JSON.stringify({ topic: prompt, turns }) +
          '\n\n'
      });
    }
    return route.continue();
  });
  await openProjectHome(page);
  const input = page.getByRole('textbox', { name: '영상 주제' });
  await input.fill(prompt);
  await input.press('Enter');
  await page.getByRole('button', { name: '기획안 다시 만들기' }).click();
  await expect(page.getByText('· 출처 1개')).toBeVisible();
  await page.getByText('웹 검색').click();
  await expect(page.getByText('SSAFY 교육 과정')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'www.ssafy.com/' })
  ).toBeVisible();
  const lists = page.getByRole('list', { name: '기획안 비교' });
  await expect(lists.first().getByRole('button')).toHaveCount(1);
  await expect(page.getByText(first.answer)).toHaveCount(1);
  const chat = page.getByRole('textbox', { name: '기획안 추가 요청' });
  await chat.fill('다른 방향도 보여줘');
  await chat.press('Enter');
  await expect(lists).toHaveCount(2);
  for (const index of [0, 1]) {
    const list = lists.nth(index);
    await expect(list.getByRole('button')).toHaveCount(index + 1);
    expect(
      await list.evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length
      )
    ).toBe(index + 1);
  }
});

test('daily video limit leaves storyboard editing available', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000715';
  const ideas = ['idea-1', 'idea-2', 'idea-3'].map((id, i) => ({
    id,
    title: '해변 산책 ' + i,
    hook: '해변의 파도'
  }));
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/start') return route.fulfill({ json: { id } });
    if (path === '/api/workspace')
      return route.fulfill({
        json: {
          view: {
            production: true,
            status: 'REVIEW',
            prompt: '강릉',
            selection: { ideaId: draft.ideaId }
          },
          ideas,
          production: draft
        }
      });
    if (path === '/api/flows/video-quota')
      return route.fulfill({ json: { used: true, pending: null } });
    return route.continue();
  });
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill('강릉');
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  await expect(page.getByText(/한국 시간 자정/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: '승인하고 영상 제작' })
  ).toBeDisabled();
  await expect(page.getByRole('button', { name: '수정 저장' })).toBeEnabled();
});
