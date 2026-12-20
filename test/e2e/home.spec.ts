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

test('a mobile draft survives reload and unsupported lengths require an explicit change', async ({
  page
}) => {
  const starts: string[] = [];
  await page.route(/\/api\/(?:start|flows\/local-project)$/, (route) => {
    starts.push(route.request().method());
    return route.abort();
  });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const topic = page.getByRole('textbox', { name: '영상 주제' });
  const composer = topic.locator('..');
  const restingShadow = await composer.evaluate(
    (el) => getComputedStyle(el).boxShadow
  );
  await topic.click();
  await expect(topic).toBeFocused();
  await expect(topic).toHaveCSS('outline-style', 'none');
  await expect(composer).not.toHaveCSS('box-shadow', restingShadow);
  const prompt = '경주에서 보낸 하루 15초';
  await topic.fill(prompt);
  await topic.press('Enter');
  await expect(
    page.getByRole('button', { name: '아이디어 발굴하기' })
  ).toBeDisabled();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(topic).toHaveValue(prompt);
  await page.getByRole('button', { name: '30초로 변경' }).press('Enter');
  await expect(topic).toHaveValue(prompt.replace('15초', '30초'));
  await expect(topic).toBeFocused();
  await expect(
    page.getByRole('button', { name: '아이디어 발굴하기' })
  ).toBeEnabled();
  const open = page.getByRole('button', { name: '내 사진·영상으로 시작' });
  const local = page
    .locator('header')
    .getByRole('button', { name: '로컬 작업실 메뉴' })
    .or(page.locator('header').getByRole('link', { name: '작업실 열기' }));
  if (await local.isVisible()) {
    await open.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
  } else {
    await expect(open).toHaveCount(0);
    await expect(page.getByRole('button', { name: /샘플 편집/ })).toHaveCount(
      0
    );
    await page.getByRole('button', { name: /경주.*따라하기/ }).press('Enter');
    await expect(topic).toHaveValue(/경주, 바다에서 월정교까지/);
  }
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
