import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { expect, it, vi } from 'vitest';
import FlowWorkspace from '~/components/flow/FlowWorkspace.vue';
import type { Lyrics } from '#shared/types/idea';

const initial = {
  prompt: '강릉 여행',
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

it('renders saved titles and hooks without legacy topic or lyrics', async () => {
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { apiBaseUrl: 'http://localhost:8080' }
  }));
  const ideas = ['idea-1', 'idea-2', 'idea-3'].map((id) => ({
    id,
    topic: `관광 소재 ${id}`,
    title: `저장된 제목 ${id}`,
    hook: `저장된 첫 장면 ${id}`,
    lyrics: {
      title: '바닷길',
      genre: '팝',
      lines: ['바람 따라', '파도 따라', '다시 이곳에서']
    } satisfies Lyrics
  }));
  const html = await renderToString(
    h(FlowWorkspace, {
      id: 'flow-id',
      initial,
      initialIdeas: ideas
    })
  );
  expect(html).not.toContain('소재와 가사 보기');
  for (const idea of ideas) {
    expect(html).not.toContain(idea.topic);
    expect(html).toContain(idea.title);
    expect(html).toContain(idea.hook);
    for (const line of idea.lyrics.lines) expect(html).not.toContain(line);
  }
  expect(html).not.toContain('아이디어를 준비하고 있어요');
});

it('restores the full conversation on refresh even when the latest ideas are also saved', async () => {
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { apiBaseUrl: 'http://localhost:8080' }
  }));
  const ideas = [{ id: 'idea-1', title: '바다 산책', hook: '파도를 따라' }];
  const html = await renderToString(
    h(FlowWorkspace, {
      id: 'flow-id',
      initial,
      initialIdeas: ideas,
      thread: {
        topic: initial.prompt,
        turns: [
          {
            message: '어디로 갈까?',
            answer: '강릉은 어때요?',
            steps: [],
            ideas: [],
            elapsedMs: 0
          },
          {
            message: '바다 위주로 해 줘',
            answer: '해변을 골랐어요.',
            steps: [],
            ideas,
            elapsedMs: 0
          }
        ]
      }
    })
  );
  expect(html).toMatch(
    /어디로 갈까.*강릉은 어때요.*바다 위주로 해 줘.*해변을 골랐어요.*바다 산책/s
  );
  expect(html).not.toContain('강릉 여행');
});
