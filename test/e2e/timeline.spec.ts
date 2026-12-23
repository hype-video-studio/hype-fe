import { openProjectHome } from './openProjectHome';
import { expect, test, type Page } from '@playwright/test';
import type { StudioView } from '../../shared/studio';
import type { PictureTimelineView } from '../../shared/studio-timeline';
import { EDITOR_FPS } from '../../shared/studio-audio';

async function openTimeline(page: Page, complete: boolean) {
  const id = '00000000-0000-4000-8000-000000000073';
  const cuts = ['불국사', '첨성대', '월정교'].map((place, i) => ({
    title: place,
    place,
    scene: place + ' 전경',
    motion: '천천히',
    photo: null,
    lyric: null,
    continuePrevious: false,
    startSecond: i * 10,
    endSecond: (i + 1) * 10
  }));
  const view: StudioView = {
    prompt: '경주 여행',
    status: complete ? 'COMPLETE' : 'REVIEW',
    localMode: true,
    selection: {
      ideaId: 'idea-1',
      title: '경주',
      hook: '경주 여행',
      audioMode: 'SILENT'
    },
    script: { title: '경주', musicStyle: null, cuts },
    scriptEditable: !complete,
    scriptRevision: 'saved',
    videoPlan: null,
    readyAssets: 0,
    totalAssets: 0,
    uploadedAudio: false,
    errorCode: null
  };
  const arrangement = {
    revision: 0,
    markers: [{ frame: 360, label: '중간' }],
    clips: cuts.map((cut, i) => ({
      id: 'clip-' + i,
      cutIndex: i,
      sourceInFrame: cut.startSecond * EDITOR_FPS,
      sourceOutFrame: cut.endSecond * EDITOR_FPS
    }))
  };
  const timeline: PictureTimelineView = {
    original: arrangement,
    arrangement,
    sourceCuts: cuts.map((cut) => ({
      title: cut.title,
      caption: cut.title,
      startFrame: cut.startSecond * EDITOR_FPS,
      endFrame: cut.endSecond * EDITOR_FPS
    }))
  };
  const writes: string[] = [];
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const data = (json: unknown) => route.fulfill({ json });
    if (path === '/api/auth/me')
      return data({ email: 'fixture@offline.invalid' });
    if (path === '/api/start') return data({ id });
    if (path === '/api/workspace') return data({ view });
    if (path === '/api/recent')
      return data({ items: [], kind: 'ready', hasMore: false });
    if (request.method() !== 'GET') writes.push(path);
    if (path.endsWith('/timeline')) return data(timeline);
    if (path.endsWith('/timeline/media')) return data([]);
    if (path.endsWith('/audio-edit'))
      return data({
        media: [],
        arrangement: { revision: 0, clips: [], keepOriginal: true }
      });
    return route.fulfill({ status: 404 });
  });
  await openProjectHome(page);
  await page.getByRole('textbox', { name: '영상 주제' }).fill(view.prompt);
  await page.getByRole('button', { name: '아이디어 발굴하기' }).click();
  await expect(page.getByRole('region', { name: '영상 편집기' })).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) < 960) {
    await page.getByRole('button', { name: '타임라인', exact: true }).click();
  }
  const lane = page.getByRole('list', {
    name: complete ? '편집 가능한 영상 컷' : '대본 장면 타임라인'
  });
  await expect(lane.getByRole('button').first()).toBeEnabled();
  const ruler = page.getByRole('slider', { name: '타임라인 재생 위치' });
  const playhead = page.locator('[data-timeline-playhead]');
  await expect(playhead).toBeVisible();
  return { lane, ruler, playhead, writes };
}

test('dragging the playhead pauses the storyboard and keeps clip drops and keyboard ordering available', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const { lane, ruler, playhead, writes } = await openTimeline(page, false);
  const bounds = (await ruler.boundingBox())!;
  await page.getByRole('button', { name: '재생', exact: true }).click();
  await expect(
    page.getByRole('button', { name: '일시 정지', exact: true })
  ).toBeVisible();
  await ruler.click({ position: { x: bounds.width / 3 + 3, y: 12 } });
  await expect(ruler).toHaveValue('10');
  const line = (await playhead.boundingBox())!;
  await page.mouse.move(line.x + line.width / 2, line.y + 57);
  await page.mouse.down();
  await page.mouse.move(bounds.x + (2 * bounds.width) / 3, line.y + 64, {
    steps: 5
  });
  await page.mouse.up();
  await expect(ruler).toHaveValue('20');
  await expect(
    page.getByRole('button', { name: '재생', exact: true })
  ).toBeVisible();
  const first = lane.getByRole('button').first(),
    last = lane.getByRole('button').last();
  const box = (await last.boundingBox())!;
  await first.dragTo(last, { targetPosition: { x: box.width - 14, y: 20 } });
  await expect(first).toContainText('첨성대');
  await expect(last).toContainText('불국사');
  await last.press('Alt+ArrowLeft');
  await expect(last).toContainText('월정교');
  await expect(
    page.getByRole('button', { name: /대본 컷 (앞|뒤)로 이동/ })
  ).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('the zoomed playhead follows the dragged frame and editing does not persist until save', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { lane, ruler, playhead, writes } = await openTimeline(page, true);
  const before = (await ruler.boundingBox())!;
  await ruler.click({ position: { x: before.width / 2 + 4, y: 12 } });
  await expect(ruler).toHaveValue('15');
  await page.getByRole('button', { name: '타임라인 확대' }).click();
  const track = (await ruler.boundingBox())!;
  expect(track.width).toBeGreaterThan(before.width * 1.8);
  const line = (await playhead.boundingBox())!;
  await page.mouse.move(line.x + line.width / 2, line.y + 63);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width / 3 + 3, line.y + 66, {
    steps: 5
  });
  await page.mouse.up();
  await expect(ruler).toHaveValue('10');
  await ruler.press('ArrowRight');
  await expect(ruler).toHaveAttribute('aria-valuetext', '00:00:10:01');
  await page.getByRole('button', { name: '타임라인 축소' }).click();
  const first = lane.getByRole('button').first(),
    last = lane.getByRole('button').last();
  const box = (await last.boundingBox())!;
  await first.dragTo(last, { targetPosition: { x: box.width - 12, y: 16 } });
  await expect(first).toContainText('첨성대');
  await expect(last).toContainText('불국사');
  await page.getByRole('button', { name: '컷 도구', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /선택한 컷 (앞|뒤)로 이동/ })
  ).toHaveCount(0);
  await page.getByRole('button', { name: '영상 편집 실행 취소' }).click();
  await expect(first).toContainText('불국사');
  expect(writes).toEqual([]);
});

test.describe('touch timeline', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('touch scrub and cut reordering work without step buttons', async ({
    page
  }) => {
    const { lane, ruler, playhead, writes } = await openTimeline(page, false);
    const session = await page.context().newCDPSession(page);
    const drag = async (
      from: number,
      to: number,
      y: number,
      cancel = false
    ) => {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: from, y }]
      });
      for (let i = 1; i <= 4; i++) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: from + ((to - from) * i) / 4, y }]
        });
      }
      await session.send('Input.dispatchTouchEvent', {
        type: cancel ? 'touchCancel' : 'touchEnd',
        touchPoints: []
      });
    };
    const track = (await ruler.boundingBox())!,
      line = (await playhead.boundingBox())!;
    await drag(line.x + line.width / 2, track.x + track.width / 3, line.y + 60);
    await expect(ruler).toHaveValue('10');
    const first = lane.getByRole('button').first(),
      last = lane.getByRole('button').last();
    const a = (await first.boundingBox())!,
      b = (await last.boundingBox())!;
    await drag(a.x + a.width / 2, b.x + b.width - 14, a.y + 22, true);
    await expect(first).toContainText('불국사');
    await drag(a.x + a.width / 2, b.x + b.width - 14, a.y + 22);
    await expect(first).toContainText('첨성대');
    await expect(last).toContainText('불국사');
    expect(writes).toEqual([]);
  });
});
