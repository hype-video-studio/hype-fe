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
  await page.route('**/api/start', (route) => {
    starts.push(route.request().method());
    return route.abort();
  });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const topic = page.getByRole('textbox', { name: '영상 주제' });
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
  await open.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(375);
  expect(starts).toEqual([]);
});
