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
    guest,
    resume: guest ? undefined : { href: '/edit?flow=saved', title: '저장본' }
  });
  app.provide('flow-form-result', null);
  return renderToString(app);
}

it.each([
  ['https://example.test', false, true],
  ['https://example.test', false, false],
  ['https://example.test', true, false],
  [loopback, false, false]
] as const)(
  'keeps the public example and hides local imports on %s (hint %s, guest %s)',
  async (origin, hint, guest) => {
    const html = await home(origin, hint, guest);
    expect(html).toContain('경주 샘플 재생');
    expect(html).toContain('/edit/gyeongju-credits.txt');
    expect(html).toContain('경주, 바다에서 월정교까지 따라하기');
    expect(html).not.toContain('내 사진·영상으로 시작');
    expect(html).not.toContain('샘플 편집');
    expect(html).not.toContain('이 샘플로 편집 연습');
    expect(html).not.toContain('type="file"');
    expect(html.includes('/edit?flow=saved')).toBe(!guest);
  }
);

it.each([true, false])(
  'keeps the launcher shortcuts and guest gate (guest %s)',
  async (guest) => {
    const html = await home(loopback, true, guest);
    expect(html).toContain('내 사진·영상으로 시작');
    expect(html).toContain('경주 샘플 편집');
    expect(html).toContain('이 샘플로 편집 연습');
    expect(html).toContain('강릉 안목해변, 파도 앞 커피 한 잔 따라하기');
    expect(html).not.toContain('경주, 바다에서 월정교까지 따라하기');
    expect(html.includes('/_local/start')).toBe(guest);
    expect(html.includes('type="file"')).toBe(!guest);
  }
);
