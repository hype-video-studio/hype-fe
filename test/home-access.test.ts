import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import NewProject from '~/components/home/NewProject.vue';

vi.mock('vue-router', () => ({ useRouter: () => ({}) }));
afterEach(() => vi.unstubAllGlobals());

const loopback = 'http://127.0.0.1:13046';

async function home(origin: string, launcher: boolean, guest: boolean) {
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { appUrl: origin, apiBaseUrl: origin }
  }));
  vi.stubGlobal('useState', (_name: string, init: () => unknown) => ({
    value: init()
  }));
  vi.stubGlobal('useRequestHeader', (name: string) =>
    name === 'x-hype-offline' && launcher ? '1' : undefined
  );
  vi.stubGlobal('useRequestEvent', () => undefined);
  const app = createSSRApp(NewProject, {
    guest
  });
  app.provide('flow-form-result', null);
  return renderToString(app);
}

it.each([
  ['https://example.test', false, true],
  ['https://example.test', false, false],
  ['https://example.test', true, false],
  [loopback, false, false],
  [loopback, true, true],
  [loopback, true, false]
] as const)(
  'keeps the public example and hides local imports on %s (hint %s, guest %s)',
  async (origin, hint, guest) => {
    const html = await home(origin, hint, guest);
    expect(html).not.toContain('/_local/start');
    expect(html).toContain('경주 샘플 재생');
    expect(html).toContain('/edit/gyeongju-credits.txt');
    expect(html).toContain('경주, 바다에서 월정교까지 따라하기');
    expect(html).not.toContain('내 사진·영상으로 시작');
    expect(html).not.toContain('샘플 편집');
    expect(html).not.toContain('이 샘플로 편집 연습');
    expect(html).not.toContain('type="file"');
    expect(html).not.toContain('이어서 편집');
    expect(html).not.toContain('작성 중이던 주제를 불러왔어요');
    expect(html).not.toContain('여행 영상 · 9:16 · 30초');
    expect(html).toContain('무엇이든 이야기해 보세요');
  }
);
