import { openProjectHome } from './openProjectHome';
import { expect, test } from '@playwright/test';
import type { StudioView } from '../../shared/studio';

test('local music shows timing before generation, during the run, and before making another song', async ({
  page,
  baseURL
}) => {
  const id = '00000000-0000-4000-8000-000000000061';
  const ticket = '00000000-0000-4000-8000-000000000062';
  const studio = '/api/flows/' + id + '/studio';
  const music = studio + '/audio-edit/generate';
  const view: StudioView = {
    prompt: '경주 여행',
    status: 'REVIEW',
    localMode: true,
    selection: {
      ideaId: 'idea-1',
      title: '경주',
      hook: '경주 여행',
      audioMode: 'SILENT'
    },
    scriptRevision: 'saved',
    scriptEditable: true,
    videoPlan: null,
    readyAssets: 0,
    totalAssets: 0,
    uploadedAudio: false,
    errorCode: null,
    script: { title: '경주', musicStyle: null, cuts: [] }
  };
  let phase: 'RUNNING' | 'READY' | null = null;
  let writes = 0;
  let previewReads = 0;
  let style = '';
  const status = () => ({
    id: ticket,
    style,
    percussion: true,
    state: phase,
    seconds: phase === 'RUNNING' ? 40 : 231
  });
  await page.route('**/*', (route) => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin !== new URL(baseURL!).origin) return route.abort();
    if (pathname === '/api/auth/me')
      return route.fulfill({ json: { email: 'music@offline.invalid' } });
    if (pathname === '/api/start') return route.fulfill({ json: { id } });
    if (pathname === '/api/workspace') return route.fulfill({ json: { view } });
    if (pathname === '/device-models/available')
      return route.fulfill({ json: { version: 1, sizes: {} } });
    if (pathname === studio + '/audio-edit') {
      expect(request.method()).toBe('GET');
      return route.fulfill({
        json: {
          media: [],
          arrangement: { revision: 0, clips: [], keepOriginal: true }
        }
      });
    }
    if (pathname === music) {
      if (request.method() === 'POST') {
        writes++;
        style = request.postDataJSON().style;
        phase = 'RUNNING';
        return route.fulfill({ status: 202, json: status() });
      }
      expect(request.method()).toBe('GET');
      return route.fulfill({
        json: {
          installed: true,
          availableMiB: 4800,
          requiredMiB: 2304,
          latest: phase ? status() : null,
          csrf: 'test'
        }
      });
    }
    if (pathname === music + '/' + ticket) {
      expect(request.method()).toBe('GET');
      previewReads++;
      return route.fulfill({
        contentType: 'audio/mpeg',
        body: 'Mock MP3 preview'
      });
    }
    return pathname.startsWith('/api/') ? route.abort() : route.fallback();
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.clock.install();
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  await page.getByRole('button', { name: '음악', exact: true }).click();
  await page.getByRole('button', { name: 'AI 음악 만들기' }).click();

  const dialog = page.getByRole('dialog', { name: 'AI 음악 만들기' });
  const estimate = dialog.getByText(/예상 소요 시간/);
  const generate = dialog.getByRole('button', { name: '음악 생성' });
  await expect(generate).toBeEnabled();
  await expect(estimate).toBeVisible();
  const initial = await estimate.innerText();
  expect(initial).toContain('2~3분');
  expect(writes).toBe(0);

  await generate.click();
  await expect(dialog.getByText('40초 경과')).toBeVisible();
  await expect(dialog.getByText(/남은 시간/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: '생성 중단' })).toBeVisible();
  expect(writes).toBe(1);

  phase = 'READY';
  await page.clock.fastForward(5000);
  await expect(dialog.getByLabel('배경음악 미리 듣기')).toBeVisible();
  await expect(dialog.getByRole('button', { name: '다시 생성' })).toBeEnabled();
  await expect(estimate).toBeVisible();
  expect(await estimate.innerText()).not.toBe(initial);
  await expect(dialog.getByText(/최근 음악 생성 시간 3분 51초/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: '생성 중단' })).toHaveCount(
    0
  );
  expect(writes).toBe(1);
  expect(previewReads).toBe(1);
});
