import { test, expect } from '@playwright/test';
import type { PlanningTurn } from '../../shared/planningThread';

test('search evidence, follow-up and music stay in the same flow', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000712';
  const prompt = '경주 월정교 여행 영상 만들어 줘';
  const turns: PlanningTurn[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/recent')
      return route.fulfill({
        json: { kind: 'ready', items: [], hasMore: false }
      });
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
    if (url.pathname.endsWith('/studio/script')) {
      expect(request.postDataJSON()).toMatchObject({
        ideaId: 'idea-2',
        title: '야경 산책 2',
        audioMode: 'SILENT',
        direction: '첫 장면은 넓게'
      });
      return route.fulfill({ status: 503, json: {} });
    }
    return route.continue();
  });
  await page.goto('/발표', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Hype 홈' }).click();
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
  const go = page.getByRole('button', { name: '편집기로 이동' });
  await expect(go).toBeDisabled();
  await page.getByRole('radio', { name: '무음' }).check();
  await page.getByRole('textbox', { name: '추가 지시' }).fill('첫 장면은 넓게');
  await go.click();
  await expect(page.getByRole('alert')).toContainText('대본 생성 서비스');
  await page.getByRole('button', { name: '소재 다시 선택' }).click();
  await expect(field).toBeVisible();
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
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem('hype-prompt:v2', '임시 주제')
  );
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const json = (data: unknown) => route.fulfill({ json: data });
    if (pathname === '/api/recent')
      return json({ kind: 'ready', items: [], hasMore: false });
    if (pathname === '/api/start') {
      expect(request.postDataJSON()).toEqual({ prompt });
      return json({ id });
    }
    if (pathname === '/api/workspace')
      return json({
        view: editor ?? { prompt, status: null, selection: null, script: null },
        ideas: null
      });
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
    if (pathname.endsWith('/studio/script')) {
      const selection = request.postDataJSON();
      expect(selection.ideaId).toBe(ideas[0].id);
      expect(selection).not.toHaveProperty('kind');
      expect(selection.title).toBe(ideas[0].title);
      editor = {
        prompt: topic,
        status: 'REVIEW',
        selection: { ...selection, general: true },
        script: {
          title: topic,
          musicStyle: null,
          cuts: ['딸기', '우유', '유리잔'].map((place, i) => ({
            place,
            title: place,
            scene: '딸기 라테 만들기',
            motion: 'Zoom',
            photo: null,
            lyric: null,
            continuePrevious: false,
            startSecond: i * 10,
            endSecond: (i + 1) * 10
          }))
        },
        scriptEditable: true,
        scriptRevision: 'v1',
        videoPlan: null,
        readyAssets: 0,
        totalAssets: 0,
        uploadedAudio: false,
        errorCode: null
      };
      return json(editor);
    }
    if (pathname.startsWith('/api/flows/')) return json({});
    return route.continue();
  });
  await page.goto('/발표', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Hype 홈' }).click();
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
  await page.getByRole('radio', { name: '무음' }).check();
  await page.getByRole('button', { name: '편집기로 이동' }).click();
  await expect(page).toHaveURL(new RegExp('/edit\\?flow=' + id));
  await expect(page.locator('[data-edit-workspace]')).toBeVisible();
  expect(errors).toEqual([]);
});
