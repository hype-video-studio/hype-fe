import { onScopeDispose, proxyRefs, ref, watch } from 'vue';
import { EDITOR_FPS, TOTAL_FRAMES } from '#shared/studio-audio';
import type {
  YoutubeChannel,
  YoutubeProposal,
  YoutubeResult,
  YoutubeSettings
} from '#shared/youtube';
import type { StudioTimeline } from './useStudioTimeline';

const unknownResult =
  '전송 결과를 확인할 수 없어요. 다시 올리기 전에 YouTube Studio에서 확인해 주세요.';
const uploadErrors: Record<string, string> = {
  LIMIT: 'YouTube 업로드 한도에 도달했어요. 한도가 풀린 뒤 다시 시도해 주세요.',
  METADATA: 'YouTube에서 영상 정보를 거절했어요. 제목과 설명을 확인해 주세요.',
  FORBIDDEN:
    '이 채널에 업로드할 권한이 없어요. YouTube Studio에서 채널 상태를 확인해 주세요.',
  SESSION:
    'YouTube에 연결하지 못해 영상 전송을 시작하지 않았어요. 다시 요청해 주세요.',
  REJECTED:
    'YouTube에서 영상 전송을 거절했어요. 채널 상태와 영상 정보를 확인해 주세요.'
};

export function useYoutubeUpload(
  studio: string,
  timeline: StudioTimeline,
  feedback: (message: string, user?: boolean, videoId?: string) => void
) {
  const {
    pictureTimeline: picture,
    audioEditor: audio,
    effectiveVersion,
    captions
  } = timeline;
  const youtubeUrl = (path: string) =>
    new URL('/api/youtube/' + path, new URL(studio, window.location.href));
  const status = ref('');
  const needsConnection = ref(false);
  const connecting = ref(false);
  const checkStudio = ref(false);
  const proposal = ref<YoutubeProposal | null>(null);
  const defaults: YoutubeSettings = {
    privacyStatus: 'private',
    madeForKids: false,
    containsSyntheticMedia: true
  };
  const settings = ref({ ...defaults });
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let csrf = '';
  let popupTimer: number | undefined;
  function cancel() {
    clearInterval(popupTimer);
    needsConnection.value = false;
    connecting.value = false;
    checkStudio.value = false;
    proposal.value = null;
  }
  onScopeDispose(() => {
    lifetime.abort();
    cancel();
  });
  watch(
    [
      () => picture.draft,
      () => audio.draft,
      effectiveVersion,
      captions.captionChanged
    ],
    () => {
      if (!proposal.value) return;
      cancel();
      feedback(
        '영상이 바뀌어 업로드 제안을 닫았어요. 현재 영상으로 다시 요청해 주세요.'
      );
    },
    { flush: 'sync' }
  );

  async function post<T>(
    action: 'proposal' | 'upload',
    body: object
  ): Promise<T> {
    const response = await fetch(studio + '/youtube/' + action, {
      method: 'POST',
      credentials: 'include',
      signal,
      headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf },
      body: JSON.stringify(body)
    });
    if (response.status === 403) {
      proposal.value = null;
      needsConnection.value = true;
      throw Error('YouTube 채널을 다시 연결해 주세요.');
    }
    if (response.status === 409) {
      cancel();
      throw Error(
        '영상이나 업로드 제안이 변경됐어요. 최신 편집을 확인하고 다시 요청해 주세요.'
      );
    }
    if (response.status === 400)
      throw Error('영상 비율과 길이, 제목과 설명을 확인해 주세요.');
    if (response.status === 401) throw Error('로그인 후 다시 요청해 주세요.');
    if (response.status === 422)
      throw Error('영상 렌더링에 실패했어요. 편집 내용을 확인해 주세요.');
    if (!response.ok) {
      if (action === 'proposal')
        throw Error(
          proposal.value
            ? 'AI가 수정 요청을 처리하지 못했어요. 기존 초안은 유지했어요.'
            : '업로드 제안을 만들지 못했어요. 잠시 후 다시 요청해 주세요.'
        );
      const error = await response.json().catch(() => null);
      throw Error(uploadErrors[error?.code] ?? unknownResult);
    }
    return response.json();
  }

  async function prepare(title: string, change = '') {
    if (status.value) return;
    checkStudio.value = false;
    const source = picture.draft;
    if (
      !source ||
      !audio.ready ||
      timeline.timelineBusy.value ||
      captions.captionChanged.value ||
      picture.conflict ||
      audio.conflict
    )
      return feedback('타임라인과 오디오를 확인한 다음 다시 요청해 주세요.');
    if (
      source.canvas === 'LANDSCAPE' ||
      (source.durationFrames ?? TOTAL_FRAMES) > 180 * EDITOR_FPS
    )
      return feedback(
        '쇼츠는 3분 이내의 세로 또는 정사각형 영상으로 업로드할 수 있어요. 화면 비율과 길이를 조정해 주세요.'
      );
    const previous = proposal.value;
    status.value = 'YouTube 채널을 확인하고 있어요.';
    try {
      const response = await fetch(youtubeUrl('channel'), {
        credentials: 'include',
        cache: 'no-store',
        signal
      });
      if (!response.ok)
        throw Error('로그인 상태를 확인하고 다시 요청해 주세요.');
      const channel: YoutubeChannel = await response.json();
      csrf = channel.csrf;
      needsConnection.value = !channel.channel;
      if (!channel.channel) {
        proposal.value = null;
        return feedback(
          '먼저 YouTube 채널을 연결해 주세요. 승인 전에는 업로드하지 않아요.'
        );
      }
      if (signal.aborted) return;
      clearInterval(popupTimer);
      if (source !== picture.draft || captions.captionChanged.value)
        return feedback(
          '편집 내용이 바뀌었어요. 현재 영상으로 다시 요청해 주세요.'
        );
      if (picture.dirty || audio.dirty) {
        status.value = '현재 편집 내용을 저장하고 있어요.';
        await timeline.saveTimeline();
      }
      const draft = picture.draft;
      const mix = audio.draft;
      if (
        !draft ||
        !audio.ready ||
        picture.dirty ||
        audio.dirty ||
        captions.captionChanged.value ||
        signal.aborted
      )
        throw Error(
          picture.error ||
            audio.error ||
            '편집 내용을 저장한 다음 다시 요청해 주세요.'
        );
      status.value = '쇼츠 제목과 설명을 준비하고 있어요.';
      const result = await post<YoutubeProposal>('proposal', {
        title: title.slice(0, 300),
        revision: mix.revision,
        timelineRevision: draft.revision,
        pictureVersion: effectiveVersion.value ?? null,
        burnCaptions: true,
        instruction:
          previous && change
            ? '기존 제목: ' +
              previous.title +
              '\n기존 설명: ' +
              previous.description.slice(0, 1400) +
              '\n수정 요청: ' +
              change
            : undefined
      });
      if (
        draft !== picture.draft ||
        mix !== audio.draft ||
        captions.captionChanged.value ||
        signal.aborted
      )
        return feedback(
          '편집 내용이 바뀌었어요. 현재 영상으로 다시 요청해 주세요.'
        );
      if (!previous) settings.value = { ...defaults };
      proposal.value = result;
      feedback(result.reason);
    } catch (error) {
      if (!signal.aborted)
        feedback(
          error instanceof TypeError
            ? 'YouTube 연결을 확인하고 다시 요청해 주세요.'
            : (error as Error).message
        );
    } finally {
      status.value = '';
    }
  }
  function connect(title: string) {
    if (connecting.value) return;
    const popup = window.open(
      youtubeUrl('connect'),
      'hype-youtube',
      'popup,width=540,height=720'
    );
    if (!popup) return feedback('팝업을 허용한 뒤 채널을 다시 연결해 주세요.');
    clearInterval(popupTimer);
    connecting.value = true;
    popupTimer = window.setInterval(() => {
      if (!popup.closed) return;
      clearInterval(popupTimer);
      connecting.value = false;
      void prepare(title);
    }, 700);
  }
  async function progress(id: string) {
    try {
      const response = await fetch(
        youtubeUrl('uploads/' + encodeURIComponent(id)),
        {
          credentials: 'include',
          cache: 'no-store',
          signal
        }
      );
      if (response.ok)
        return (await response.json()) as { stage: string; videoId?: string };
    } catch {
      // A progress request must not interrupt the original upload.
    }
  }

  function completed(videoId: string) {
    feedback(
      'YouTube에 업로드했어요. 영상 처리가 끝나면 시청할 수 있어요.',
      false,
      videoId
    );
  }

  async function approve() {
    const current = proposal.value;
    if (
      !current ||
      status.value ||
      timeline.timelineBusy.value ||
      picture.dirty ||
      audio.dirty ||
      !audio.ready ||
      captions.captionChanged.value
    )
      return;
    proposal.value = null;
    status.value = '최종 영상을 렌더링하고 있어요.';
    let monitoring = true;
    let timer: ReturnType<typeof setTimeout>;
    async function monitor(id: string) {
      const result = await progress(id);
      if (!monitoring || signal.aborted) return;
      if (result?.stage === 'TRANSFERRING')
        status.value = 'YouTube로 영상을 전송하고 있어요.';
      if (result?.stage === 'CHECKING')
        status.value = 'YouTube에서 전송 결과를 확인하고 있어요.';
      timer = setTimeout(monitor, 1800, id);
    }
    timer = setTimeout(monitor, 1800, current.proposalId);
    try {
      const result = await post<YoutubeResult>('upload', {
        proposalId: current.proposalId,
        approved: true,
        title: current.title.trim(),
        description: current.description,
        ...settings.value
      });
      completed(result.videoId);
    } catch (error) {
      if (!signal.aborted) {
        const message =
          error instanceof TypeError || error instanceof SyntaxError
            ? unknownResult
            : (error as Error).message;
        if (message === unknownResult) {
          monitoring = false;
          clearTimeout(timer);
          status.value = '업로드 결과를 확인하고 있어요.';
          const last = await progress(current.proposalId);
          if (signal.aborted) return;
          if (last?.stage === 'COMPLETE' && last.videoId)
            return completed(last.videoId);
          checkStudio.value = true;
        }
        feedback(message);
      }
    } finally {
      monitoring = false;
      clearTimeout(timer);
      status.value = '';
    }
  }
  return proxyRefs({
    status,
    needsConnection,
    connecting,
    checkStudio,
    proposal,
    settings,
    prepare,
    connect,
    approve,
    cancel
  });
}
