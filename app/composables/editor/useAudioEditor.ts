import { useEditorDraft } from './useEditorDraft';
import { parseAudioDraft } from '~/utils/editor/audioDraft';
import {
  requestExport,
  type ExportOptions
} from '~/utils/editor/requestExport';
import { downloadFile } from '~/utils/editor/download';
import {
  computed,
  proxyRefs,
  shallowRef,
  toValue,
  type MaybeRefOrGetter
} from 'vue';
import {
  AUDIO_TRACKS,
  MAX_AUDIO_CLIPS,
  TOTAL_FRAMES,
  canPlace,
  sameAudioEdit,
  type Arrangement,
  type AudioClip,
  type AudioMedia,
  type AudioTrack,
  type AudioView
} from '#shared/studio-audio';
import { uploadFiles } from '~/utils/editor/mediaUpload';
import { useEditorResource } from './useEditorResource';

const empty: Arrangement = { revision: 0, keepOriginal: true, clips: [] };

export function useAudioEditor(
  url: MaybeRefOrGetter<string>,
  frames: () => number = () => TOTAL_FRAMES,
  initial?: AudioView | null
) {
  const endpoint = computed(() => toValue(url) + '/audio-edit');
  const media = shallowRef<AudioMedia[]>([]);
  const available = shallowRef(false);
  const operation = shallowRef<'upload' | 'save' | 'export' | null>(null);
  const history = useEditorDraft<Arrangement>(
    sameAudioEdit,
    () => !!operation.value,
    '다른 창에서 음악 편집 내용이 변경됐어요.'
  );
  const { saved, conflict, error, dirty, undo, redo, canUndo, canRedo } =
    history;
  const voicePreview = shallowRef<{ id: string; url: string } | null>(null);
  const draft = computed(() => history.draft.value ?? empty);
  const lastExport = shallowRef<{
    caption: string;
    audioRevision: number;
    version: string | null;
    timelineRevision?: number;
  } | null>(null);
  function reset() {
    history.reset();
    media.value = [];
    available.value = false;
    operation.value = null;
    lastExport.value = null;
  }

  const resource = useEditorResource<AudioView>(
    () => endpoint.value,
    {
      reset,
      missing: reset,
      receive(data, current) {
        available.value = true;
        media.value = data.media;
        history.restore(
          'hype-audio-draft:' + current,
          data.arrangement,
          (raw) => parseAudioDraft(raw, data.media)
        );
      },
      failed() {
        available.value = true;
        error.value = '음악 보관함을 불러오지 못했어요.';
      }
    },
    initial
  );

  function edit(
    changes: Pick<Arrangement, 'clips' | 'keepOriginal'>,
    group?: symbol
  ) {
    history.edit({ ...draft.value, ...changes }, group);
  }

  function upsert(clip: AudioClip, keepOriginal = draft.value.keepOriginal) {
    if (operation.value || !saved.value || conflict.value) return false;
    const asset = media.value.find((item) => item.id === clip.mediaId);
    const others = draft.value.clips.filter(
      (existing) => existing.id !== clip.id
    );
    if (
      !asset ||
      others.length >= MAX_AUDIO_CLIPS ||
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

  async function upload(files: File[]) {
    if (operation.value || !saved.value || resource.signal.aborted) return;
    const signal = resource.signal;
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

  async function commit(picture?: ExportOptions) {
    if (operation.value || !saved.value || conflict.value) return;
    const signal = resource.signal;
    const current = endpoint.value;
    operation.value = picture ? 'export' : 'save';
    error.value = '';
    try {
      const snapshot = await history.persist(
        current,
        signal,
        '음악 편집을 저장하지 못했어요.'
      );
      if (!snapshot || !picture || signal.aborted) return;
      const { href, caption } = await requestExport(
        current,
        snapshot.revision,
        picture,
        signal
      );
      if (signal.aborted) return;
      lastExport.value = caption
        ? {
            audioRevision: snapshot.revision,
            caption,
            version: picture.version,
            timelineRevision: picture.timelineRevision
          }
        : null;
      downloadFile(href);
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
    voicePreview,
    loading: resource.loading,
    audibleClipCount: computed(
      () => draft.value.clips.filter((c) => !c.muted && c.volume > 0).length
    ),
    draft,
    media,
    available,
    ready: computed(() => saved.value !== null),
    dirty,
    error,
    conflict,
    operation,
    lastExport,
    historyGroup: history.historyGroup,
    canUndo,
    canRedo,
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
      if (operation.value) return;
      if (conflict.value) history.discardLocal();
      resource.reload();
    }
  });
}

export type AudioEditor = ReturnType<typeof useAudioEditor>;
