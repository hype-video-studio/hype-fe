import { test, expect } from '@playwright/test';

test('the sample can be played, paused and scrubbed from a keyboard without creating work', async ({
  page
}) => {
  const writes: string[] = [];
  await page.route('**/api/**', (route) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()))
      return route.continue();
    writes.push(new URL(route.request().url()).pathname);
    return route.abort();
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  const sample = page.getByRole('region', { name: '경주 촬영 샘플' });
  const video = sample.locator('video');
  const play = sample.getByRole('button', { name: '경주 샘플 재생' });
  await play.press('Enter');
  await expect
    .poll(() => video.evaluate((v) => v.currentTime))
    .toBeGreaterThan(0.1);
  await sample
    .getByRole('button', { name: '경주 샘플 일시 정지' })
    .press('Space');
  await expect.poll(() => video.evaluate((v) => v.paused)).toBe(true);
  const position = sample.getByRole('slider', { name: '경주 샘플 재생 위치' });
  await position.press('End');
  await expect
    .poll(() => video.evaluate((v) => v.currentTime))
    .toBeGreaterThan(29);
  await expect(position).toHaveAttribute('aria-valuetext', /30초/);
  await expect(position.locator('..')).toHaveCSS('outline-style', 'solid');
  await position.press('Home');
  await expect
    .poll(() => video.evaluate((v) => v.currentTime))
    .toBeLessThan(0.05);
  expect(writes).toEqual([]);
});

test('mobile guests keep their topic when dismissing sign-in without starting a project', async ({
  page
}) => {
  const starts: string[] = [];
  await page.route(/\/api\/(?:start|flows\/local-project)$/, (route) => {
    starts.push(route.request().method());
    return route.abort();
  });
  await page.setExtraHTTPHeaders({ 'X-Hype-Offline': '1' });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const topic = page.getByRole('textbox', { name: '영상 주제' });
  const composer = topic.locator('..');
  const restingBorder = await composer.evaluate(
    (el) => getComputedStyle(el).borderColor
  );
  await topic.click();
  await expect(topic).toBeFocused();
  await expect(topic).toHaveCSS('outline-style', 'none');
  await expect(composer).not.toHaveCSS('border-color', restingBorder);
  const prompt = '경주에서 보낸 하루 15초';
  await topic.fill(prompt);
  await topic.press('Enter');
  const login = page.getByRole('dialog', { name: 'Hype에 로그인' });
  await expect(login).toBeVisible();
  await login.getByRole('button', { name: '닫기' }).click();
  await expect(login).toBeHidden();
  await expect(topic).toHaveValue(prompt);
  await expect(
    page.getByRole('button', { name: '아이디어 발굴하기' })
  ).toBeEnabled();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(topic).toHaveValue('');
  const open = page.getByRole('button', { name: '내 사진·영상으로 시작' });
  const local = page
    .locator('header')
    .getByRole('button', { name: '로컬 작업실 메뉴' })
    .or(page.locator('header').getByRole('link', { name: '작업실 열기' }));
  await expect(local).toHaveCount(0);
  await expect(open).toHaveCount(0);
  await expect(page.getByRole('button', { name: /샘플 편집/ })).toHaveCount(0);
  await page.getByRole('button', { name: /경주.*따라하기/ }).press('Enter');
  await expect(topic).toHaveValue(/경주, 바다에서 월정교까지/);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(375);
  expect(starts).toEqual([]);
});

test('the classic carousel keeps a draft, navigates with a keyboard, and closes the player without creating work', async ({
  page
}) => {
  const starts: string[] = [];
  await page.route('**/api/start', (route) => {
    starts.push(route.request().method());
    return route.abort();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const input = page.getByRole('textbox', { name: '영상 주제' });
  await expect(
    page.getByRole('heading', { name: '어떤 영상을 만들고 싶나요?' })
  ).toBeVisible();
  await input.fill('원래 쓰던 여행');
  await page.getByRole('button', { name: '다음 예시' }).press('Enter');
  await expect(page.getByRole('button', { name: '이전 예시' })).toBeEnabled();
  await page.getByRole('button', { name: /강릉.*따라하기/ }).press('Enter');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(/강릉 안목해변/);
  await page.getByRole('button', { name: '이전 주제로 되돌리기' }).click();
  await expect(input).toHaveValue('원래 쓰던 여행');
  const play = page.getByRole('button', {
    name: '경주 샘플 재생',
    exact: true
  });
  await play.press('Enter');
  await expect(
    page.getByRole('button', { name: '경주 샘플 일시 정지' })
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(play).toBeFocused();
  await expect
    .poll(() =>
      page
        .locator('main video')
        .first()
        .evaluate((v) => (v as HTMLVideoElement).paused)
    )
    .toBe(true);
  expect(starts).toEqual([]);
});

test('presentation header shows the QR code without project tools', async ({
  page
}) => {
  await page.goto('/발표', { waitUntil: 'domcontentloaded' });
  const stack = page
    .getByRole('heading', { name: '개발 환경', exact: true })
    .locator('..');
  await stack.scrollIntoViewIfNeeded();
  for (const name of ['Pinia', 'MyBatis']) {
    const tool = stack.getByText(name, { exact: true });
    await expect(tool).toBeVisible();
    await expect
      .poll(() =>
        tool
          .locator('img')
          .evaluate((image: HTMLImageElement) => image.naturalWidth)
      )
      .toBeGreaterThan(0);
  }
  const qr = page.locator('header').getByAltText('발표 QR 코드');
  await expect(qr).toBeVisible();
  await expect
    .poll(() => qr.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator('#editor-heading')).toBeHidden();
});

test('presentation shows the YouTube Shorts review after the export example', async ({
  page
}) => {
  await page.goto('/발표', { waitUntil: 'networkidle' });
  const services = page
    .getByRole('heading', { name: '시스템 구조', exact: true })
    .locator('..');
  await expect(services.getByText('YouTube', { exact: true })).toBeVisible();
  await expect(
    services.getByText('쇼츠 업로드', { exact: true })
  ).toBeVisible();
  const demo = page.getByRole('tablist', { name: '영상 제작 화면' });
  const upload = demo.getByRole('tab', { name: /YouTube/ });
  await demo.getByRole('tab', { name: /내보내기/ }).click();
  await page.keyboard.press('ArrowRight');
  await expect(upload).toHaveAttribute('aria-selected', 'true');
  const panel = page.getByRole('tabpanel', { name: /YouTube/ });
  await expect(panel).toHaveAccessibleDescription(/공개 범위.*업로드를 승인/);
  await expect
    .poll(() =>
      panel
        .getByRole('img', { name: /YouTube 쇼츠/ })
        .evaluate((img: HTMLImageElement) => img.naturalWidth)
    )
    .toBeGreaterThan(0);
  await upload.press('ArrowRight');
  await expect(demo.getByRole('tab', { name: /홈/ })).toBeFocused();
});

test('loads account on leaving presentation and refreshes once per library change', async ({
  page
}) => {
  let accounts = 0;
  const pages: number[] = [];
  const id = '00000000-0000-4000-8000-000000000723';
  let title = '기존 작업';
  await page.route('**/api/account', (route) => {
    accounts++;
    return route.fulfill({ json: 'viewer@example.org' });
  });
  await page.route('**/api/recent**', (route) => {
    const number = Number(
      new URL(route.request().url()).searchParams.get('page')
    );
    pages.push(number);
    return route.fulfill({
      json: {
        kind: 'ready',
        items: [
          { id, status: 'COMPLETE', title: number === 1 ? title : '이전 영상' }
        ],
        hasMore: number === 1
      }
    });
  });
  await page.route('**/studio/video/thumbnail', (route) =>
    route.fulfill({ status: 404 })
  );
  await page.route('**/api/flows/' + id + '/name', (route) => {
    title = route.request().postDataJSON().name;
    return route.fulfill({ status: 204 });
  });
  const response = await page.goto('/발표', { waitUntil: 'networkidle' });
  expect(await response!.text()).not.toContain('/api/account');
  expect(accounts).toBe(0);
  await page.getByRole('link', { name: 'Hype 홈' }).click();
  await expect(
    page.getByRole('button', { name: 'viewer@example.org 계정 메뉴' })
  ).toBeVisible();
  await page.getByRole('textbox', { name: '영상 주제' }).fill('작성 중인 주제');
  await page.getByRole('button', { name: '기존 작업 작업 관리' }).click();
  await page.getByRole('button', { name: '이름 변경' }).click();
  await page.getByLabel('작업 이름', { exact: true }).fill('변경된 작업');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('link', { name: '변경된 작업' })).toBeVisible();
  await page.getByRole('link', { name: '이전 작업' }).click();
  await expect(page.getByRole('link', { name: '이전 영상' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '영상 주제' })).toHaveValue(
    '작성 중인 주제'
  );
  expect(pages).toEqual([1, 1, 2]);
  expect(accounts).toBe(1);
});
