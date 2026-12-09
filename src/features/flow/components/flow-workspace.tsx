'use client';

import {
  ArrowLeft,
  AudioLines,
  LoaderCircle,
  Music2,
  VolumeX
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChatComposer } from './chat-composer';
import { IdeaChooser } from './idea-chooser';
import { StudioEditor } from './studio-editor';
import { apiUrl } from '@/lib/api-url';
import type { Idea } from '../model';
import {
  studioEditorHref,
  studioUrl,
  type AudioMode,
  type Script,
  type Selection,
  type StudioView
} from '../studio';

const primary =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0091ff] px-5 text-sm font-semibold text-zinc-950 hover:bg-[#269fff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0091ff] disabled:cursor-default disabled:opacity-45';

const audioOptions = [
  { mode: 'SILENT', label: '무음', Icon: VolumeX },
  { mode: 'INSTRUMENTAL', label: '배경음악', Icon: Music2 },
  { mode: 'VOCAL', label: '가사 있는 노래', Icon: AudioLines }
] as const;

export function FlowWorkspace({
  id,
  initial,
  initialIdeas = null,
  editing = false
}: {
  id: string;
  initial: StudioView;
  initialIdeas?: Idea[] | null;
  editing?: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [idea, setIdea] = useState<Idea | null>(null);
  const [audio, setAudio] = useState<AudioMode | null>(
    initial.selection?.audioMode ?? null
  );
  const [ideas, setIdeas] = useState<Idea[] | null>(initialIdeas);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const waiting =
    view.status === 'SCRIPT_PENDING' || view.status === 'VIDEO_PENDING';
  const editorReady = Boolean(view.selection);
  const url = studioUrl(id);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (editing || editorReady || initialIdeas) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = await fetch(
          `${apiUrl}/api/flows/${encodeURIComponent(id)}/ideas`,
          {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
            signal: controller.signal
          }
        );
        if (controller.signal.aborted) return;
        if (response.status === 202) {
          timer = setTimeout(load, 2000);
          return;
        }
        if (!response.ok) throw new Error();
        const { ideas } = await response.json();
        if (!controller.signal.aborted) {
          setIdeas(ideas);
        }
      } catch {
        if (!controller.signal.aborted)
          setError('아이디어를 불러오지 못했습니다.');
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, editing, editorReady, initialIdeas, attempt]);

  useEffect(() => {
    if (editorReady && !editing) router.replace(studioEditorHref(id));
  }, [editorReady, editing, id, router]);

  useEffect(() => {
    if (!waiting || !editing) return;
    const controller = new AbortController();
    let timer: number;

    async function refresh() {
      try {
        const response = await fetch(url, {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal
        });
        if (response.status === 401) {
          setError('로그인한 뒤 이 페이지를 다시 열어 주세요.');
          return;
        }
        if (response.status === 404) {
          if (!controller.signal.aborted) router.replace('/#recent-hype-title');
          return;
        }
        if (!response.ok) throw new Error();
        const current: StudioView = await response.json();
        if (controller.signal.aborted) return;
        setError('');
        setView(current);
        if (
          current.status !== 'SCRIPT_PENDING' &&
          current.status !== 'VIDEO_PENDING'
        )
          return;
      } catch {
        if (controller.signal.aborted) return;
        setError('진행 상태를 연결하는 중이에요.');
      }
      timer = window.setTimeout(refresh, 2500);
    }

    timer = window.setTimeout(refresh, 1100);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [editing, router, url, waiting]);

  async function request(
    action: 'script' | 'video',
    body: Selection | { confirmed: true; revision: string | null }
  ) {
    if (pending || uploading || saving || recovering) return;
    setPending(true);
    setError('');
    try {
      const response = await fetch(url + '/' + action, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (response.status === 401) {
        setError('로그인한 뒤 다시 시도해 주세요.');
      } else if (response.status === 429 && action === 'script') {
        setError('오늘의 대본 생성 한도에 도달했어요. 내일 다시 시도해 주세요.');
      } else if (response.status === 503) {
        setError(
          action === 'script'
            ? '대본 생성 서비스가 아직 연결되지 않았어요.'
            : '영상 또는 음악 생성 서비스에 연결할 수 없어요. 편집 화면에서 MP3를 넣을 수 있어요.'
        );
      } else if (response.status === 409 && action === 'video') {
        const latest = await fetch(url, { credentials: 'include', cache: 'no-store' });
        if (latest.ok) setView(await latest.json());
        setError('최신 대본, 사진, 음원과 영상 요청 계획을 확인한 뒤 다시 시도해 주세요.');
      } else if (!response.ok) {
        throw new Error();
      } else {
        setView(await response.json());
      }
    } catch {
      setError('요청을 완료하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setPending(false);
    }
  }

  async function saveScript(script: Script, revision: string | null) {
    setSaving(true);
    setError('');
    try {
      const response = await fetch(url + '/script', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revision,
          title: script.title,
          musicStyle: script.musicStyle,
          cuts: script.cuts.map(({ title, place, scene, motion, lyric, continuePrevious }) => ({
            title, place, scene, motion, lyric, continuePrevious
          }))
        })
      });
      if (response.status === 409) {
        return '다른 곳에서 대본이나 생성 상태가 바뀌었어요. 수정 내용을 복사한 뒤 새로고침해 주세요.';
      }
      if (response.status === 422) return '장소와 장면 설명, 영상 생성 지시가 같은 장소를 가리키는지 확인해 주세요.';
      if (response.status === 401) return '로그인한 뒤 다시 시도해 주세요.';
      if (!response.ok) throw new Error();
      setView(await response.json());
      return null;
    } catch {
      return '대본을 저장하지 못했어요. 다시 시도해 주세요.';
    } finally {
      setSaving(false);
    }
  }

  async function updateAudio(file: File | null) {
    if (uploading || pending || saving || recovering) return;
    if (
      file &&
      (!file.name.toLowerCase().endsWith('.mp3') || file.size > 20_000_000)
    ) {
      setError('20MB 이하 MP3 파일을 선택해 주세요.');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const response = await fetch(url + '/audio', {
        credentials: 'include',
        ...(file
          ? {
              method: 'PUT',
              headers: { 'Content-Type': 'audio/mpeg' },
              body: file
            }
          : { method: 'DELETE' })
      });
      if (!response.ok) throw new Error();
      setView(await response.json());
    } catch {
      setError(
        file
          ? 'MP3를 불러오지 못했어요. 파일을 확인해 주세요.'
          : 'MP3를 제거하지 못했어요.'
      );
    } finally {
      setUploading(false);
    }
  }

  async function recover(action: 'audio/silent' | 'video/recover') {
    if (uploading || pending || saving || recovering) return;
    const changeAudio = action === 'audio/silent';
    const setBusy = changeAudio ? setUploading : setRecovering;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(url + '/' + action, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changeAudio ? {} : {
          providerConfirmedMissing: true,
          revision: view.videoRevision
        })
      });
      if (!response.ok) throw new Error();
      setView(await response.json());
    } catch {
      setError(changeAudio ? '무음 설정을 저장하지 못했어요.' : '접수 상태를 갱신하지 못했어요. 다시 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  async function choosePhoto(index: number, choiceId: string, revision: string) {
    if (saving || uploading || pending || recovering) return false;
    setSaving(true);
    try {
      const response = await fetch(url + '/photos/' + index + '/choices/' + encodeURIComponent(choiceId), {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision })
      });
      if (!response.ok) return false;
      setView(await response.json());
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(index: number, file: File, revision: string) {
    if (saving || uploading || pending || recovering) return '다른 요청이 진행 중이에요.';
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 12_000_000 || file.size === 0) {
      return '12MB 이하의 JPEG 또는 PNG 이미지를 선택해 주세요.';
    }
    setSaving(true);
    setError('');
    try {
      const result = await fetch(url + '/photos/' + index + '/upload?revision=' + encodeURIComponent(revision), {
        method: 'PUT', credentials: 'include', headers: { 'Content-Type': file.type }, body: file
      });
      if (result.status === 409) return '편집 상태가 바뀌었어요. 페이지를 새로고침한 뒤 다시 올려 주세요.';
      if (result.status === 413) return '12MB 이하의 이미지를 선택해 주세요.';
      if (result.status === 422) return '다른 컷에서 사용하지 않은 이미지인지, 가로와 세로가 각각 240픽셀 이상인지 확인해 주세요.';
      if (!result.ok) throw new Error();
      setView(await result.json());
      return null;
    } catch {
      return '이미지를 올리지 못했어요. 다시 시도해 주세요.';
    } finally {
      setSaving(false);
    }
  }

  async function retryPhotos() {
    if (saving || uploading || pending || recovering || !view.scriptRevision) return;
    setSaving(true);
    setError('');
    try {
      const result = await fetch(url + '/photos/retry', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: view.scriptRevision })
      });
      if (!result.ok) throw new Error();
      setView(await result.json());
    } catch {
      setError('누락된 이미지를 다시 준비하지 못했어요. 최신 대본을 확인해 주세요.');
    } finally {
      setSaving(false);
    }
  }

  async function changeVideoVersion(action: 'redo' | 'publish', version: string, clipIndex?: number, requests?: number) {
    if (uploading || pending || saving || recovering) return false;
    setPending(true);
    setError('');
    try {
      const reply = await fetch(url + '/video/versions' + (action === 'publish' ? '/' + version + '/publish' : ''), {
        method: action === 'redo' ? 'POST' : 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: action === 'redo' ? JSON.stringify({
          requestId: version,
          published: view.renders?.published ?? null,
          previousAttempt: view.renders?.attempt ?? null,
          provider: view.renders?.plan?.provider,
          clipIndex,
          requests
        }) : undefined
      });
      if (reply.ok) {
        setView(await reply.json());
        return true;
      }
      if (reply.status === 409) {
        const latest = await fetch(url, { credentials: 'include', cache: 'no-store' });
        if (latest.ok) setView(await latest.json());
        setError('다른 탭에서 변경된 내용이 있어요. 최신 버전과 생성 범위를 확인해 주세요.');
      } else {
        setError(reply.status === 422
          ? '이 버전의 사진이나 클립을 재사용할 수 없어요. 생성 범위를 다시 확인해 주세요.'
          : reply.status === 503
            ? '영상 생성 서비스에 연결할 수 없어요.'
            : '영상 버전을 변경하지 못했어요.');
      }
    } catch {
      setError('영상 요청을 확인하지 못했어요. 편집 화면을 새로고침해 접수 상태를 확인해 주세요.');
    } finally {
      setPending(false);
    }
    return false;
  }

  if (view.selection) {
    if (!editing) return <output>편집 화면을 여는 중이에요.</output>;
    const selection = view.selection;
    return (
      <StudioEditor
        url={url}
        view={view}
        script={view.script}
        selection={selection}
        generating={pending}
        error={error}
        onGenerate={() => request('video', { confirmed: true, revision: view.videoRevision ?? view.scriptRevision })}
        onRetryScript={() => request('script', selection)}
        saving={saving}
        onSave={saveScript}
        uploading={uploading}
        onAudioChange={updateAudio}
        recovering={recovering}
        onMute={() => recover('audio/silent')}
        onRecover={() => recover('video/recover')}
        onChoosePhoto={choosePhoto}
        onUploadPhoto={uploadPhoto}
        onRetryPhotos={retryPhotos}
        onRedo={(id, clipIndex, requests) => changeVideoVersion('redo', id, clipIndex, requests)}
        onPublishVersion={(id) => changeVideoVersion('publish', id)}
      />
    );
  }

  return (
    <div className="dark flex flex-1 flex-col">
      {idea ? (
        <section className="mx-auto w-full max-w-xl pt-5 sm:pt-10">
          <button
            type="button"
            disabled={pending || waiting}
            className="mb-7 inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-white/65 hover:text-white disabled:opacity-40"
            onClick={() => {
              setIdea(null);
              setAudio(null);
              setError('');
            }}
          >
            <ArrowLeft size={16} />
            소재 다시 선택
          </button>
          <p className="mb-2 text-sm text-white/65">{idea.title}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            영상에 어떤 음악을 넣을까요?
          </h1>
          <fieldset
            aria-label="영상 음악"
            disabled={pending || waiting}
            className="mt-6 grid gap-2 sm:grid-cols-3 sm:gap-3"
          >
            {audioOptions.map(({ mode, label, Icon }) => (
              <label
                key={mode}
                className="flex min-h-14 cursor-pointer sm:min-h-20 items-center gap-2 rounded-xl border border-white/10 bg-[#1c1c1e] px-3 text-sm font-medium text-white/75 has-checked:border-[#0091ff] has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-[#0091ff] sm:px-4"
              >
                <input
                  className="sr-only"
                  name="audio"
                  type="radio"
                  checked={audio === mode}
                  onChange={() => setAudio(mode)}
                />
                <Icon size={17} aria-hidden />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              className={primary}
              disabled={audio === null || pending || waiting}
              onClick={() => {
                if (audio !== null)
                  void request('script', { kind: idea.kind, title: idea.title, hook: idea.hook, audioMode: audio });
              }}
            >
              {(pending || waiting) && (
                <LoaderCircle
                  aria-hidden
                  className="size-4 animate-spin motion-reduce:animate-none"
                />
              )}
              {pending ? '편집기 여는 중' : '편집기로 이동'}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
          )}
        </section>
      ) : error ? (
        <div role="alert" className="py-10 text-center">
          <p>{error}</p>
          <button type="button" className="mt-3 rounded-lg bg-white/10 px-4 py-2" onClick={() => {
            setError('');
            setAttempt((value) => value + 1);
          }}>다시 시도</button>
        </div>
      ) : (
        <IdeaChooser
          prompt={view.prompt}
          ideas={ideas}
          picked={null}
          onPick={setIdea}
        />
      )}
      <div className="mx-auto mt-auto w-full max-w-3xl pt-6">
        <ChatComposer busy={pending || waiting || !ideas} />
      </div>
    </div>
  );
}
