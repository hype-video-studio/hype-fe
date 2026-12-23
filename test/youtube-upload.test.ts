import { effectScope, reactive, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useYoutubeUpload } from '~/composables/editor/useYoutubeUpload';
import type { StudioTimeline } from '~/composables/editor/useStudioTimeline';

const studio = 'https://api.example.com/api/flows/demo/studio';
const channel = { channel: '채널', csrf: 'token' };
const proposal = {
  proposalId: 'one',
  channel: '채널',
  title: '쇼츠',
  description: '#여행',
  reason: '여행 영상이에요.'
};
function setup() {
  const request = vi.fn<typeof fetch>();
  const feedback = vi.fn<(text: string, user?: boolean, id?: string) => void>();
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('window', { location: { href: 'https://example.com/edit' } });
  const timeline = {
    pictureTimeline: reactive({
      draft: { canvas: 'PORTRAIT', revision: 3 },
      dirty: false
    }),
    audioEditor: reactive({ draft: { revision: 2 }, ready: true }),
    effectiveVersion: ref('version'),
    timelineBusy: ref(false),
    captions: { captionChanged: ref(false) },
    saveTimeline: vi.fn<() => Promise<void>>(async () => {
      timeline.pictureTimeline.dirty = false;
      timeline.pictureTimeline.draft = { canvas: 'PORTRAIT', revision: 4 };
    })
  };
  const scope = effectScope();
  const upload = scope.run(() =>
    useYoutubeUpload(studio, timeline as unknown as StudioTimeline, feedback)
  )!;
  return { request, feedback, timeline, upload, scope };
}
afterEach(() => vi.unstubAllGlobals());

describe('YouTube Shorts in the edit chat', () => {
  it('saves current edits and only uploads after explicit approval, once', async () => {
    const { request, feedback, timeline, upload, scope } = setup();
    timeline.pictureTimeline.dirty = true;
    request
      .mockResolvedValueOnce(Response.json(channel))
      .mockResolvedValueOnce(Response.json(proposal))
      .mockResolvedValueOnce(Response.json({ videoId: 'short' }));
    await upload.prepare('영상');
    expect(timeline.saveTimeline).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(2);
    expect(String(request.mock.calls[0]![0])).toBe(
      'https://api.example.com/api/youtube/channel'
    );
    expect(request.mock.calls[1]![0]).toBe(studio + '/youtube/proposal');
    expect(JSON.parse(String(request.mock.calls[1]![1]?.body))).toMatchObject({
      revision: 2,
      timelineRevision: 4,
      pictureVersion: 'version'
    });
    upload.proposal!.title = '내 제목';
    await Promise.all([upload.approve(), upload.approve()]);
    expect(request).toHaveBeenCalledTimes(3);
    const [url, post] = request.mock.calls[2]!;
    expect(url).toBe(studio + '/youtube/upload');
    expect(post?.headers).toMatchObject({ 'X-CSRF-TOKEN': 'token' });
    expect(JSON.parse(String(post?.body))).toMatchObject({
      approved: true,
      proposalId: 'one',
      title: '내 제목',
      privacyStatus: 'private'
    });
    expect(feedback).toHaveBeenLastCalledWith(
      expect.any(String),
      false,
      'short'
    );
    scope.stop();
  });

  it('needs a channel before requesting a proposal and rejects landscape videos', async () => {
    const { request, upload, timeline, scope } = setup();
    request.mockResolvedValueOnce(
      Response.json({ channel: null, csrf: 'token' })
    );
    await upload.prepare('영상');
    expect(upload.needsConnection).toBe(true);
    upload.cancel();
    timeline.pictureTimeline.draft.canvas = 'LANDSCAPE';
    await upload.prepare('영상');
    await upload.approve();
    expect(request).toHaveBeenCalledTimes(1);
    scope.stop();
  });

  it('invalidates approval when the timeline changes after revising metadata', async () => {
    const { request, upload, timeline, scope } = setup();
    for (const id of ['one', 'two']) {
      request
        .mockResolvedValueOnce(Response.json(channel))
        .mockResolvedValueOnce(Response.json({ ...proposal, proposalId: id }));
    }
    await upload.prepare('영상');
    await upload.prepare('영상', '제목을 짧게');
    expect(upload.proposal?.proposalId).toBe('two');
    expect(
      JSON.parse(String(request.mock.calls[3]![1]?.body)).instruction
    ).toContain('제목을 짧게');
    timeline.audioEditor.draft = { revision: 3 };
    expect(upload.proposal).toBeNull();
    await upload.approve();
    expect(request).toHaveBeenCalledTimes(4);
    scope.stop();
  });

  it('recovers a lost upload result by querying the approved proposal without resending', async () => {
    const { request, upload, feedback, scope } = setup();
    request
      .mockResolvedValueOnce(Response.json(channel))
      .mockResolvedValueOnce(Response.json(proposal))
      .mockRejectedValueOnce(new TypeError('disconnected'))
      .mockResolvedValueOnce(
        Response.json({ stage: 'COMPLETE', videoId: 'done' })
      );
    await upload.prepare('강남');
    await upload.approve();
    expect(String(request.mock.calls[3]![0])).toBe(
      'https://api.example.com/api/youtube/uploads/one'
    );
    expect(request).toHaveBeenCalledTimes(4);
    expect(feedback).toHaveBeenLastCalledWith(
      expect.any(String),
      false,
      'done'
    );
    scope.stop();
  });

  it('explains quota failures without suggesting a duplicate upload', async () => {
    const { request, upload, feedback, scope } = setup();
    request
      .mockResolvedValueOnce(Response.json(channel))
      .mockResolvedValueOnce(Response.json(proposal))
      .mockResolvedValueOnce(Response.json({ code: 'LIMIT' }, { status: 502 }));
    await upload.prepare('강남');
    await upload.approve();
    expect(feedback).toHaveBeenLastCalledWith(expect.stringContaining('한도'));
    expect(upload.checkStudio).toBe(false);
    scope.stop();
  });
});
