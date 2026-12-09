import { test, expect } from '@playwright/test';

test('the sample video supports playback and seeking through the timeline', async ({
  page
}) => {
  const response = await page.request.get('/edit/osaka_30s_wind.mp4', {
    headers: { Range: 'bytes=0-7' }
  });
  expect(response.status()).toBe(206);
  expect((await response.body()).length).toBe(8);
  await page.goto('/edit');
  const video = page.locator('video');
  await expect
    .poll(() => video.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: '재생', exact: true }).click();
  await page.getByRole('button', { name: '일시 정지' }).click();
  await page.getByRole('slider', { name: '타임라인 재생 위치' }).press('End');
  await expect
    .poll(() => video.evaluate((el) => el.currentTime))
    .toBeGreaterThan(29);
});

test('editor separators resize with the mouse and keyboard', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/edit');
  const handle = page.getByRole('separator', { name: '미디어 너비' });
  await expect(handle).toHaveAttribute('aria-valuenow', '19');
  const start = await handle.boundingBox();
  if (!start) throw new Error('Expected the media separator to be visible');
  await page.mouse.move(start.x + 3, start.y + 20);
  await page.mouse.down();
  await page.mouse.move(start.x + 53, start.y + 20);
  await page.mouse.up();
  await expect
    .poll(async () => Math.round((await handle.boundingBox())!.x - start.x))
    .toBe(50);
  await handle.press('ArrowRight');
  await expect
    .poll(async () => Math.round((await handle.boundingBox())!.x - start.x))
    .toBe(112);
  await handle.dblclick();
  await expect
    .poll(async () => Math.round((await handle.boundingBox())!.x - start.x))
    .toBe(0);
});
