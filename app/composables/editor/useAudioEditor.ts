import { useTrackHistory } from './useTrackHistory';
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
  MAX_EDIT_FRAMES,
  canPlace,
  sameAudioEdit,
  type Arrangement,
  type ExportResolution,
  type AudioClip,
  type AudioMedia,
  type AudioTrack,
  type AudioView
} from '#shared/studio-audio';
import { uploadFiles } from '~/utils/mediaUpload';
import { editorRead } from '~/utils/editorRead';

const empty: Arrangement = { revision: 0, keepOriginal: true, clips: [] };
const draftKey = (url: string) => 'hype-audio-draft:' + url;

function readDraft(url: string, sources: AudioMedia[]) {
  try {
    const item = JSON.parse(
      sessionStorage.getItem(draftKey(url)) ?? 'null'
    ) as Arrangement | null;
    if (
      !item ||
      !Number.isSafeInteger(item.revision) ||
      item.revision < 0 ||
      typeof item.keepOriginal !== 'boolean' ||
      !Array.isArray(item.clips) ||
      item.clips.length > 12 ||
      !item.clips.every(
        (clip, index) =>
          clip &&
          typeof clip.id === 'string' &&
          (clip.track == null || AUDIO_TRACKS.includes(clip.track)) &&
          canPlace(
            clip,
            item.clips.slice(0, index),
            sources.find((source) => source.id === clip.mediaId)
              ?.durationFrames ?? 0,
            MAX_EDIT_FRAMES
          ) &&
          !item.clips.slice(0, index).some((other) => other.id === clip.id)
      )
    )
      return null;
    return item;
  } catch {
    return null;
  }
}

async function getAudioView(
  endpoint: string,
  signal: AbortSignal
): Promise<AudioView | null> {
  const response = await editorRead(endpoint, signal);
  if (response.status === 404) return null;
  if (!response.ok) throw Error('음악 보관함을 불러오지 못했어요.');
  return response.json();
}

export function useAudioEditor(
  url: MaybeRefOrGetter<string>,
  frames: () => number = () => TOTAL_FRAMES
) {
  const endpoint = computed(() => toValue(url) + '/audio-edit');
  const draft = shallowRef(empty);
  const saved = shallowRef<Arrangement | null>(null);
  const history = useTrackHistory<Arrangement>();
  const media = shallowRef<AudioMedia[]>([]);
  const voicePreview = shallowRef<{ id: string; url: string } | null>(null);
  const available = shallowRef(false);
  const loading = shallowRef(true);
  const operation = shallowRef<'upload' | 'save' | 'export' | null>(null);
  const conflict = shallowRef(false);
  const error = shallowRef('');
  const lastExport = shallowRef<{
    caption: string;
    audioRevision: number;
    version: string | null;
    timelineRevision?: number;
  } | null>(null);
  const dirty = computed(
    () => saved.value !== null && !sameAudioEdit(draft.value, saved.value)
  );
  const reloadCount = shallowRef(0);
  let project: AbortSignal;

  function syncDraftStorage() {
    if (!saved.value) return;
    try {
      if (dirty.value)
        sessionStorage.setItem(
          draftKey(endpoint.value),
          JSON.stringify(draft.value)
        );
      else sessionStorage.removeItem(draftKey(endpoint.value));
    } catch {
      // The saved server edit is still available if browser storage is disabled.
    }
  }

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
          history.reset();
          media.value = [];
          available.value = false;
          operation.value = null;
          error.value = '';
          conflict.value = false;
          lastExport.value = null;
        }

        loading.value = true;
        void getAudioView(current, request.signal).then(
          (data) => {
            if (request.signal.aborted) return;
            loading.value = false;
            available.value = data !== null;
            saved.value = data?.arrangement ?? null;
            media.value = data?.media ?? [];
            const local = data && readDraft(current, data.media);
            const recovered =
              local && data && !sameAudioEdit(local, data.arrangement)
                ? local
                : null;
            draft.value = recovered ?? data?.arrangement ?? empty;
            history.reset(recovered && data ? data.arrangement : null);
            error.value = '';
            conflict.value = false;
            if (recovered && recovered.revision !== data?.arrangement.revision)
              saveConflict();
            if (!recovered) syncDraftStorage();
          },
          () => {
            if (request.signal.aborted) return;
            loading.value = false;
            available.value = true;
            error.value = '음악 보관함을 불러오지 못했어요.';
          }
        );
      },
      { immediate: true }
    );
  });

  function edit(
    changes: Pick<Arrangement, 'clips' | 'keepOriginal'>,
    group?: symbol
  ) {
    const next = { ...draft.value, ...changes };
    if (
      operation.value ||
      !saved.value ||
      conflict.value ||
      sameAudioEdit(next, draft.value)
    )
      return;
    history.record(draft.value, group);
    draft.value = next;
    error.value = '';
    syncDraftStorage();
  }

  function upsert(clip: AudioClip, keepOriginal = draft.value.keepOriginal) {
    if (operation.value || !saved.value || conflict.value) return false;
    const asset = media.value.find((item) => item.id === clip.mediaId);
    const others = draft.value.clips.filter(
      (existing) => existing.id !== clip.id
    );
    if (
      !asset ||
      others.length >= 12 ||
      !canPlace(clip, others, asset.durationFrames, frames())
    ) {
      error.value =
        '같은 트랙의 다른 음악과 겹치거나 영상·음원 길이를 벗어나는 위치에는 놓을 수 없어요.';
      return false;
    }
    edit({
      keepOriginal,
      clips: [...others, clip].sort((a, b) => a.startFrame - b.startFrame)
    });
    return true;
  }

  function place(
    id: string,
    frame: number,
    track: AudioTrack = 0,
    mix?: { volume: number; keepOriginal: boolean }
  ) {
    const asset = media.value.find((item) => item.id === id);
    if (!asset || operation.value) return null;
    const clip = {
      id: crypto.randomUUID(),
      mediaId: id,
      startFrame: frame,
      sourceInFrame: 0,
      durationFrames: Math.min(asset.durationFrames, frames() - frame),
      track,
      volume: mix?.volume ?? 70,
      muted: false
    };
    if (!canPlace(clip, draft.value.clips, asset.durationFrames, frames())) {
      clip.track =
        AUDIO_TRACKS.find(
          (candidate) =>
            candidate !== track &&
            canPlace(
              { ...clip, track: candidate },
              draft.value.clips,
              asset.durationFrames,
              frames()
            )
        ) ?? track;
    }
    return upsert(clip, mix?.keepOriginal) ? clip.id : null;
  }

  function step(direction: 'undo' | 'redo') {
    if (operation.value || conflict.value) return;
    const previous = history.step(direction, draft.value);
    if (!previous) return;
    draft.value = {
      ...previous,
      revision: saved.value?.revision ?? previous.revision
    };
    error.value = '';
    syncDraftStorage();
  }

  async function upload(files: File[]) {
    if (operation.value || !saved.value || project.aborted) return;
    const signal = project;
    const added: AudioMedia[] = [];
    operation.value = 'upload';
    error.value = '';
    try {
      const failure = await uploadFiles(
        'audio',
        endpoint.value + '/media',
        files,
        media.value.length,
        signal,
        (asset) => {
          added.push(asset);
          media.value = [...media.value, asset];
        }
      );
      if (!signal.aborted) {
        error.value = failure;
        return added;
      }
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
      syncDraftStorage();
    }
    return next;
  }

  async function commit(picture?: {
    burnCaptions: boolean;
    resolution: ExportResolution;
    bundle: boolean;
    version: string | null;
    timelineRevision?: number;
  }) {
    if (operation.value || !saved.value || conflict.value) return;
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
          burnCaptions: picture.burnCaptions,
          resolution: picture.resolution,
          timelineRevision: picture.timelineRevision
        }),
        signal
      });
      if (response.status === 409 && !signal.aborted)
        throw Error(
          '다른 창에서 작업이 변경됐어요. 새로고침해 최신 편집을 확인해 주세요.'
        );
      if (response.status === 429)
        throw Error(
          '다른 영상을 처리하고 있어요. 잠시 후 저장을 다시 눌러 주세요.'
        );
      if (
        response.status === 422 &&
        (await response.json().catch(() => null))?.reason === 'NO_FACES'
      )
        throw Error(
          '지정한 구간에서 얼굴을 찾지 못했어요. 화면 영역을 직접 골라 모자이크해 주세요.'
        );
      if (response.status === 422)
        throw Error(
          '영상이나 음악을 합치지 못했어요. 사용한 파일과 길이를 확인해 주세요.'
        );
      if (!response.ok)
        throw Error('편집 영상을 내보내지 못했어요. 다시 시도해 주세요.');
      const {
        id,
        captions,
        version,
        resolution
      }: {
        id: string;
        captions?: boolean;
        version?: string;
        resolution?: ExportResolution;
      } = await response.json();
      if (signal.aborted) return;
      if ((resolution ?? 'HD') !== picture.resolution)
        throw Error(
          '서버가 선택한 해상도를 지원하지 않아요. 작업실을 업데이트하거나 HD를 선택해 주세요.'
        );
      const link = document.createElement('a');
      link.href = current + '/exports/' + encodeURIComponent(id);
      lastExport.value = captions
        ? {
            audioRevision: snapshot.revision,
            caption: link.href + '/captions',
            version: picture.version,
            timelineRevision: picture.timelineRevision
          }
        : null;
      if (picture.bundle && version)
        link.href =
          current + '/versions/' + encodeURIComponent(version) + '/bundle';
      link.download = '';
      document.body.append(link);
      link.click();
      link.remove();
      return true;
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
    audibleClipCount: computed(
      () => draft.value.clips.filter((c) => !c.muted && c.volume > 0).length
    ),
    draft,
    media,
    voicePreview,
    available,
    loading,
    ready: computed(() => saved.value !== null),
    dirty,
    error,
    conflict,
    operation,
    lastExport,
    canUndo: computed(() => !conflict.value && !!history.top('undo')),
    canRedo: computed(() => !conflict.value && !!history.top('redo')),
    historyGroup: (direction: 'undo' | 'redo') => history.top(direction)?.group,
    modifiedSound: computed(
      () => draft.value.clips.length > 0 || !draft.value.keepOriginal
    ),
    upload,
    place,
    upsert,
    undo: () => step('undo'),
    redo: () => step('redo'),
    edit,
    commit,
    reload: () => {
      if (operation.value) return;
      try {
        if (conflict.value) sessionStorage.removeItem(draftKey(endpoint.value));
      } catch {
        // The server remains the source of the saved arrangement.
      }
      reloadCount.value++;
    }
  });
}

export type AudioEditor = ReturnType<typeof useAudioEditor>;
