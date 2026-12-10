import {
  computed,
  onMounted,
  proxyRefs,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter
} from 'vue';
import {
  AUDIO_TRACKS,
  TOTAL_FRAMES,
  canPlace,
  type Arrangement,
  type AudioClip,
  type AudioMedia,
  type AudioTrack,
  type AudioView
} from '#shared/studio-audio';

const empty: Arrangement = { revision: 0, keepOriginal: true, clips: [] };

async function getAudioView(
  endpoint: string,
  signal: AbortSignal
): Promise<AudioView | null> {
  const response = await fetch(endpoint, {
    credentials: 'include',
    cache: 'no-store',
    signal
  });
  if (response.status === 404) return null;
  if (!response.ok) throw Error('음악 보관함을 불러오지 못했어요.');
  return response.json();
}

export function useAudioEditor(url: MaybeRefOrGetter<string>) {
  const endpoint = computed(() => toValue(url) + '/audio-edit');
  const draft = shallowRef(empty);
  const saved = shallowRef<Arrangement | null>(null);
  const previous = shallowRef<Arrangement | null>(null);
  const nextEdit = shallowRef<Arrangement | null>(null);
  const media = shallowRef<AudioMedia[]>([]);
  const available = shallowRef(false);
  const operation = shallowRef<'upload' | 'save' | 'export' | null>(null);
  const conflict = shallowRef(false);
  const error = shallowRef('');
  const lastExport = shallowRef<{
    caption: string;
    version: string | null;
  } | null>(null);
  const dirty = computed(
    () => saved.value !== null && draft.value !== saved.value
  );
  const reloadCount = shallowRef(0);
  let project: AbortSignal;

  onMounted(() => {
    watch(
      [endpoint, reloadCount],
      ([current], prior, onCleanup) => {
        const request = new AbortController();
        project = request.signal;
        onCleanup(() => request.abort());

        if (current !== prior?.[0]) {
          draft.value = empty;
          saved.value = null;
          previous.value = null;
          nextEdit.value = null;
          media.value = [];
          available.value = false;
          operation.value = null;
          error.value = '';
          conflict.value = false;
          lastExport.value = null;
        }

        void getAudioView(current, request.signal).then(
          (data) => {
            if (request.signal.aborted) return;
            available.value = data !== null;
            saved.value = data?.arrangement ?? null;
            draft.value = data?.arrangement ?? empty;
            media.value = data?.media ?? [];
            previous.value = null;
            nextEdit.value = null;
            error.value = '';
            conflict.value = false;
          },
          () => {
            if (request.signal.aborted) return;
            available.value = true;
            error.value = '음악 보관함을 불러오지 못했어요.';
          }
        );
      },
      { immediate: true }
    );
  });

  function edit(changes: Pick<Arrangement, 'clips' | 'keepOriginal'>) {
    if (
      operation.value ||
      !saved.value ||
      (changes.clips === draft.value.clips &&
        changes.keepOriginal === draft.value.keepOriginal)
    )
      return;
    previous.value = draft.value;
    nextEdit.value = null;
    draft.value = { ...draft.value, ...changes };
    error.value = '';
  }

  function upsert(clip: AudioClip) {
    if (operation.value || !saved.value) return false;
    const asset = media.value.find((item) => item.id === clip.mediaId);
    const others = draft.value.clips.filter(
      (existing) => existing.id !== clip.id
    );
    if (
      !asset ||
      others.length >= 12 ||
      !canPlace(clip, others, asset.durationFrames)
    ) {
      error.value =
        '같은 트랙의 다른 음악과 겹치거나 영상·음원 길이를 벗어나는 위치에는 놓을 수 없어요.';
      return false;
    }
    edit({
      keepOriginal: draft.value.keepOriginal,
      clips: [...others, clip].sort((a, b) => a.startFrame - b.startFrame)
    });
    return true;
  }

  function place(id: string, frame: number, track: AudioTrack = 0) {
    const asset = media.value.find((item) => item.id === id);
    if (!asset || operation.value) return null;
    const clip = {
      id: crypto.randomUUID(),
      mediaId: id,
      startFrame: frame,
      sourceInFrame: 0,
      durationFrames: Math.min(asset.durationFrames, TOTAL_FRAMES - frame),
      track,
      volume: 70,
      muted: false
    };
    if (!canPlace(clip, draft.value.clips, asset.durationFrames)) {
      clip.track =
        AUDIO_TRACKS.find(
          (candidate) =>
            candidate !== track &&
            canPlace(
              { ...clip, track: candidate },
              draft.value.clips,
              asset.durationFrames
            )
        ) ?? track;
    }
    return upsert(clip) ? clip.id : null;
  }

  function restore(arrangement: Arrangement) {
    const restored = { ...arrangement, revision: draft.value.revision };
    const isSaved =
      saved.value &&
      restored.keepOriginal === saved.value.keepOriginal &&
      restored.clips === saved.value.clips;
    draft.value = isSaved && saved.value ? saved.value : restored;
    error.value = '';
  }

  function undo() {
    if (!previous.value || operation.value) return;
    nextEdit.value = draft.value;
    restore(previous.value);
    previous.value = null;
  }

  function redo() {
    if (!nextEdit.value || operation.value) return;
    previous.value = draft.value;
    restore(nextEdit.value);
    nextEdit.value = null;
  }

  async function upload(file: File) {
    if (operation.value || !saved.value) return;
    if (
      !/\.(mp3|wav)$/i.test(file.name) ||
      file.size === 0 ||
      file.size > 20_000_000
    ) {
      error.value = '20MB 이하의 MP3 또는 WAV 파일을 선택해 주세요.';
      return;
    }
    const signal = project;
    operation.value = 'upload';
    error.value = '';
    try {
      const response = await fetch(
        endpoint.value + '/media?name=' + encodeURIComponent(file.name),
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file,
          signal
        }
      );
      if (!response.ok) {
        throw Error(
          response.status === 409
            ? '이 작업에는 음악을 12개까지 올릴 수 있어요.'
            : '음악을 열지 못했어요. 5분 이하의 MP3 또는 WAV 파일을 확인해 주세요.'
        );
      }
      const asset: AudioMedia = await response.json();
      if (!signal.aborted) media.value = [...media.value, asset];
    } catch (cause) {
      if (!signal.aborted)
        error.value =
          cause instanceof Error ? cause.message : '음악을 올리지 못했어요.';
    } finally {
      if (!signal.aborted) operation.value = null;
    }
  }

  function saveConflict() {
    conflict.value = true;
    return Error('다른 창에서 음악 편집 내용이 변경됐어요.');
  }

  async function persist(current: string, signal: AbortSignal) {
    if (!dirty.value) return draft.value;
    const response = await fetch(current, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft.value),
      signal
    });
    if (response.status === 409 && !signal.aborted) throw saveConflict();
    if (!response.ok) throw Error('음악 편집을 저장하지 못했어요.');
    const next: Arrangement = await response.json();
    if (!signal.aborted) {
      saved.value = next;
      draft.value = next;
    }
    return next;
  }

  async function commit(picture?: {
    version: string | null;
    timelineRevision?: number;
  }) {
    if (operation.value || !saved.value) return;
    const signal = project;
    const current = endpoint.value;
    operation.value = picture ? 'export' : 'save';
    error.value = '';
    try {
      const snapshot = await persist(current, signal);
      if (!picture || signal.aborted) return;
      const response = await fetch(current + '/exports', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          revision: snapshot.revision,
          pictureVersion: picture.version,
          timelineRevision: picture.timelineRevision
        }),
        signal
      });
      if (response.status === 409 && !signal.aborted) throw saveConflict();
      if (!response.ok)
        throw Error('음악을 합친 영상을 만들지 못했어요. 다시 시도해 주세요.');
      const { id, captions }: { id: string; captions?: boolean } =
        await response.json();
      if (signal.aborted) return;
      const link = document.createElement('a');
      link.href = current + '/exports/' + encodeURIComponent(id);
      lastExport.value = captions
        ? { caption: link.href + '/captions', version: picture.version }
        : null;
      link.download = '';
      document.body.append(link);
      link.click();
      link.remove();
    } catch (cause) {
      if (!signal.aborted)
        error.value =
          cause instanceof Error
            ? cause.message
            : '음악 편집을 처리하지 못했어요.';
    } finally {
      if (!signal.aborted) operation.value = null;
    }
  }

  return proxyRefs({
    draft,
    media,
    available,
    ready: computed(() => saved.value !== null),
    dirty,
    error,
    conflict,
    operation,
    lastExport,
    canUndo: computed(() => previous.value !== null),
    canRedo: computed(() => nextEdit.value !== null),
    modifiedSound: computed(
      () => draft.value.clips.length > 0 || !draft.value.keepOriginal
    ),
    upload,
    place,
    upsert,
    undo,
    redo,
    edit,
    commit,
    reload: () => {
      if (!operation.value) reloadCount.value++;
    }
  });
}

export type AudioEditor = ReturnType<typeof useAudioEditor>;
