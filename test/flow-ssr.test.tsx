import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { FlowWorkspace } from '@/features/flow/components/flow-workspace';
import { IDEA_KINDS, type Lyrics } from '@/features/flow/model';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

it('renders previously generated choices in the server HTML', () => {
  const ideas = IDEA_KINDS.map((kind) => ({
    kind,
    topic: `관광 소재 ${kind}`,
    title: `저장된 제목 ${kind}`,
    hook: `저장된 첫 장면 ${kind}`,
    lyrics: {
      title: '바닷길',
      genre: '팝',
      lines: ['바람 따라', '파도 따라', '다시 이곳에서']
    } satisfies Lyrics
  }));
  const html = renderToString(
    <FlowWorkspace
      id="flow-id"
      initial={{
        prompt: '강릉 여행', status: null, selection: null, script: null,
        scriptRevision: null, scriptEditable: false, videoPlan: null,
        readyAssets: 0, totalAssets: 0, uploadedAudio: false, errorCode: null
      }}
      initialIdeas={ideas}
    />
  );
  for (const idea of ideas) {
    expect(html).toContain(idea.topic);
    expect(html).toContain(idea.title);
    expect(html).toContain(idea.hook);
    for (const line of idea.lyrics.lines) expect(html).toContain(line);
  }
  expect(html).not.toContain('아이디어를 준비하고 있어요');
});
