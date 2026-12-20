import { expect, test } from '@playwright/test';
import type { Selection, StudioView } from '../../shared/studio';
import { IDEA_KINDS } from '../../shared/types/idea';

test('one inline direction follows a plan from comparison to the script request', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000012';
  const view: StudioView = {
    prompt: '경주 월정교 야경',
    localMode: true,
    creation: { openAiScript: true, instrumental: true, vocal: true },
    status: null,
    selection: null,
    script: null,
    scriptRevision: null,
    scriptEditable: false,
    videoPlan: null,
    readyAssets: 0,
    totalAssets: 0,
    uploadedAudio: false,
    errorCode: null
  };
  const choices = ['월정교', '경주 첨성대', '경주 불국사', '경주 석굴암'];
  const ideas = IDEA_KINDS.map((kind, i) => ({
    kind,
    title: ['월정교의 밤', '경주 산책', '돌에 비친 빛'][i],
    hook: '월정교의 불빛을 담아요.',
    itinerary: [...choices.slice(i), ...choices.slice(0, i)],
    treatment: {
      style: '야경',
      transition: '노을부터 밤까지',
      reason: '빛',
      choices,
      photos: {},
      placeholders: true
    }
  }));
  const scripts: { selection: Selection; writer: string | null }[] = [];
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/start') return route.fulfill({ json: { id } });
    if (path === '/api/workspace')
      return route.fulfill({ json: { view, ideas } });
    if (request.method() === 'GET') return route.continue();
    const headers = {
      'Access-Control-Allow-Origin': new URL(page.url()).origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };
    if (request.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers });
    if (path !== '/api/flows/' + id + '/studio/script') return route.abort();
    scripts.push({
      selection: request.postDataJSON(),
      writer: new URL(request.url()).searchParams.get('writer')
    });
    return route.fulfill({
      status: 422,
      headers,
      json: { code: 'TRAVEL_DIRECTION_REQUIRED' }
    });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const field = page.getByRole('textbox', { name: '추가 지시' });
  await expect(field).toBeInViewport({ ratio: 1 });
  await expect(page.locator('main textarea')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '이 기획 수정' })).toHaveCount(
    0
  );
  const note = '첫 장면은 경주 불국사, 마지막은 월정교';
  await field.fill(note);
  await expect(
    page.getByRole('list', { name: '기획안 비교' }).getByRole('listitem').nth(1)
  ).toContainText('경주 불국사 → 경주 첨성대 → 경주 석굴암 → 월정교');
  const compare = page.getByRole('list', { name: '기획안 비교' });
  const choicesUI = compare.getByRole('button', { name: '선택', exact: true });
  await expect(choicesUI).toHaveCount(3);
  await expect(compare).not.toContainText(/\d안 선택/);
  await expect(page.getByRole('group', { name: '배경음악' })).toHaveCount(0);
  await expect(page.locator('main audio')).toHaveCount(0);
  expect(scripts).toHaveLength(0);
  await choicesUI.nth(1).click();
  const submit = page.getByRole('button', { name: '편집기로 이동' });
  await expect(submit).toBeDisabled();
  await expect(page.getByRole('radio', { name: '무음' })).not.toBeChecked();
  await expect(page.getByRole('radio', { name: /대본/ })).toHaveCount(0);
  expect(scripts).toHaveLength(0);
  await page.getByRole('button', { name: '기획안 다시 비교' }).click();
  await expect(field).toHaveValue(note);
  await expect(compare.getByRole('listitem').nth(1)).toContainText(
    '경주 불국사 → 경주 첨성대 → 경주 석굴암 → 월정교'
  );

  await field.fill(note + ', 코드 작성');
  await choicesUI.nth(1).click();
  await page.getByRole('radio', { name: '가사 있는 노래' }).check();
  await submit.click();
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.getByRole('alert').filter({ hasText: '추가 지시에는' })
  ).toBeInViewport({ ratio: 1 });

  await field.fill(note);
  await expect(field).not.toHaveAttribute('aria-invalid');
  await choicesUI.nth(1).click();
  await page.getByRole('radio', { name: '배경음악' }).check();
  await submit.click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(scripts).toMatchObject([
    {
      writer: 'openai',
      selection: {
        kind: 'kind2',
        audioMode: 'VOCAL',
        title: ideas[1].title,
        direction: note + ', 코드 작성',
        itinerary: [choices[2], choices[1], choices[3], choices[0]]
      }
    },
    {
      writer: 'openai',
      selection: {
        kind: 'kind2',
        audioMode: 'INSTRUMENTAL',
        direction: note,
        itinerary: [choices[2], choices[1], choices[3], choices[0]]
      }
    }
  ]);
});

test('five recommendations append to the original three, keep notes, and send the eighth selection to the API', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000913';
  const prompt = '경주 월정교 야경';
  const choices = ['월정교', '경주 첨성대', '경주 불국사', '경주 석굴암'];
  const hook = '남천에 비친 월정교의 붉은 기둥에서 시선을 들어 올려요.';
  const card = (i: number) => ({
    kind: IDEA_KINDS[i % 3],
    topic: ['물에 비친 야경', '돌담길 산책', '다리 위에서'][i % 3],
    title: [
      '물결에 담긴 월정교',
      '돌담 끝에 만난 불빛',
      '남천을 건너는 밤',
      '달빛 아래 경주',
      '처마 끝의 저녁',
      '물 위를 걷는 빛',
      '천 년의 돌과 나무',
      '마지막 불이 켜질 때'
    ][i],
    hook: i === 0 ? hook : '다리 위에서 강물로 시선을 옮겨요. ' + (i + 1),
    itinerary: choices,
    treatment: {
      style: '잠깐 멈춘 풍경',
      transition: '기둥 사이를 지날 때마다 다음 풍경으로 이어져요.',
      reason: '물과 돌의 대비를 살려요.',
      choices,
      photos: { 월정교: 2603509 },
      placeholders: false
    }
  });
  let ideas = [card(0), card(1), card(2)];
  let attempts = 0;
  const scripts: Selection[] = [];
  const view: StudioView = {
    prompt,
    localMode: true,
    creation: { openAiScript: true, instrumental: true, vocal: false },
    status: null,
    selection: null,
    script: null,
    scriptRevision: null,
    scriptEditable: false,
    videoPlan: null,
    readyAssets: 0,
    totalAssets: 0,
    uploadedAudio: false,
    errorCode: null
  };
  let release!: () => void;
  const first = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/api/start') return route.fulfill({ json: { id } });
    if (url.pathname === '/api/workspace')
      return route.fulfill({ json: { view, ideas } });
    if (url.pathname === '/api/flows/place-photos/2603509')
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#2b607d"/></svg>'
      });
    if (req.method() === 'GET') return route.continue();
    if (
      url.pathname === '/api/flows/' + id + '/ideas' &&
      url.searchParams.get('more') === 'true'
    ) {
      expect(req.postDataJSON()).toEqual({
        knownCount: ideas.length,
        previous: prompt
      });
      attempts++;
      if (attempts === 1) {
        await first;
        return route.fulfill({ status: 502, json: {} });
      }
      ideas = [...ideas, card(ideas.length)];
      return route.fulfill({ json: { ideas } });
    }
    if (url.pathname === '/api/flows/' + id + '/studio/script') {
      expect(url.searchParams.get('writer')).toBe('openai');
      scripts.push(req.postDataJSON());
      return route.fulfill({ status: 503, json: {} });
    }
    return route.abort();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: '영상 주제' }).fill(prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const list = page.getByRole('list', { name: '기획안 비교' });
  const choose = list.getByRole('button', { name: '선택', exact: true });
  const more = list.getByRole('button', { name: '다른 주제 추천' });
  const field = page.getByRole('textbox', { name: '추가 지시' });
  const note = '첫 장면은 천천히 줌인';
  await expect(choose).toHaveCount(3);
  const boxes = () =>
    list.getByRole('listitem').evaluateAll((items) =>
      items.map((item) => {
        const { x, width, height } = item.getBoundingClientRect();
        return { x, y: (item as HTMLElement).offsetTop, width, height };
      })
    );
  const checkShape = async (count: number, width: number) => {
    const items = await boxes();
    for (const box of items) {
      expect(box.width).toBeCloseTo(width, 1);
      expect(box.height).toBeCloseTo((box.width * 8) / 5, 1);
    }
    expect(items).toHaveLength(count);
    for (const [i, item] of items.entries()) {
      expect(item.y).toBe(items[0].y);
      if (i) expect(item.x).toBeGreaterThan(items[i - 1].x);
    }
  };
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await checkShape(4, 264);
  const details = page
    .locator('details')
    .filter({ hasText: '사진과 기획 의도, 문구 예시 비교' });
  await details.locator('summary').click();
  const firstPlan = details.getByRole('article').first();
  await expect(firstPlan).toContainText(hook);
  await expect(firstPlan).toContainText(card(0).treatment.transition);
  await details.locator('summary').click();
  await page.setViewportSize({ width: 1920, height: 1080 });
  const wide = await boxes();
  expect(wide[0].width).toBeGreaterThan(264);
  expect(wide[0].width).toBeLessThanOrEqual(300);
  await checkShape(4, wide[0].width);
  await page.setViewportSize({ width: 375, height: 812 });
  await checkShape(4, 264);
  await more.scrollIntoViewIfNeeded();
  await expect(more).toBeInViewport({ ratio: 0.95 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await field.fill(note);
  await more.click();
  await expect(more).toBeDisabled();
  await more.evaluate((el) => (el as HTMLButtonElement).click());
  release();
  await expect(page.getByRole('alert')).toContainText(
    '새 추천을 받지 못했어요'
  );
  await expect(choose).toHaveCount(3);
  await expect(field).toHaveValue(note);
  expect(attempts).toBe(1);
  for (let count = 4; count <= 8; count++) {
    await more.click();
    await expect(choose).toHaveCount(count);
    await expect(choose.last()).toBeFocused();
    await checkShape(Math.min(count + 1, 8), 264);
    await expect(choose.last()).toBeInViewport({ ratio: 0.95 });
    if (count < 8) await expect(more).toBeInViewport({ ratio: 0.95 });
    await expect(list.getByRole('listitem').nth(count - 1)).toContainText(
      card(count - 1).title
    );
    await expect(field).toHaveValue(note);
  }
  expect(attempts).toBe(6);
  await expect(more).toHaveCount(0);
  await expect(list.getByRole('listitem')).toHaveCount(8);
  const prev = page.getByRole('button', { name: '이전 기획안 보기' });
  const next = page.getByRole('button', { name: '다음 기획안 보기' });
  await prev.click();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(choose.last()).toBeInViewport({ ratio: 0.95 });
  await choose.last().click();
  const summary = page.getByRole('complementary', { name: '선택한 기획안' });
  await expect(summary).toContainText(card(7).title);
  await expect(summary).toContainText(note);
  await expect(summary.getByRole('listitem')).toHaveCount(4);
  await expect(summary.getByRole('img')).toHaveAttribute('alt', '월정교');
  await expect(page.getByText('대본 작성 방식')).toHaveCount(0);
  await expect(page.getByText(/기본 대본/)).toHaveCount(0);
  await page.getByRole('radio', { name: '무음' }).check();
  await page.getByRole('button', { name: '편집기로 이동' }).click();
  await expect(page.getByRole('alert')).toContainText(
    '대본이나 음악을 준비할 수 없어요'
  );
  expect(scripts).toMatchObject([
    { kind: 'kind2', title: card(7).title, hook: card(7).hook, direction: note }
  ]);
  await page.getByRole('button', { name: '기획안 다시 비교' }).click();
  await expect(choose).toHaveCount(8);
  await expect(choose.last()).toBeFocused();
  await expect(field).toHaveValue(note);
  await expect(more).toHaveCount(0);
  expect(scripts).toHaveLength(1);
});

test('a failed first recommendation retries the saved topic without creating a second project', async ({
  page
}) => {
  const id = '00000000-0000-4000-8000-000000000917';
  const prompt = '경주 월정교 야경';
  let starts = 0;
  let attempts = 0;
  const ideas = IDEA_KINDS.map((kind, i) => ({
    kind,
    title: ['물에 비친 월정교', '다리 위에서', '처마 너머의 저녁'][i],
    hook: '월정교의 야경 ' + (i + 1),
    itinerary: ['월정교']
  }));
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/api/start') {
      starts++;
      return route.fulfill({ json: { id } });
    }
    if (path === '/api/workspace')
      return route.fulfill({
        json: {
          view: {
            prompt,
            localMode: true,
            status: null,
            selection: null,
            script: null
          },
          ideas: null
        }
      });
    if (req.method() === 'GET') return route.continue();
    if (path !== '/api/flows/' + id + '/ideas') return route.abort();
    attempts++;
    if (attempts === 1)
      return route.fulfill({
        status: 502,
        json: { detail: 'upstream details must stay hidden' }
      });
    return route.fulfill({ json: { ideas } });
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: '영상 주제' }).fill(prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  const failure = page.getByRole('alert');
  await expect(failure).toContainText('주제는 저장됐어요');
  await expect(failure).not.toContainText('upstream');
  expect(attempts).toBe(1);
  await page.getByRole('button', { name: '다시 시도', exact: true }).click();
  await expect(
    page
      .getByRole('list', { name: '기획안 비교' })
      .getByRole('button', { name: '선택', exact: true })
  ).toHaveCount(3);
  await expect(failure).toHaveCount(0);
  expect(starts).toBe(1);
  expect(attempts).toBe(2);
});
