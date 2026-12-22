import type { EditorSnapshot } from '#shared/editorSnapshot';
import type { Script, Selection, StudioView } from '#shared/studio';
export type StudioEditorProps = {
  flowId: string;
  url: string;
  view: StudioView;
  script: Script | null;
  selection: Selection;
  generating: boolean;
  error: string;
  onGenerate: (revision: string) => void;
  onRetryScript: () => void;
  initialVersion?: string;
  snapshot?: EditorSnapshot;
  onVersionReady?: (version: string) => void;
  onVersionPick?: (version: string) => void;
  saving: boolean;
  onSave: (script: Script, revision: string | null) => Promise<string | null>;
  onSaveOrder: (order: number[], revision: string) => Promise<string | null>;
  uploading: boolean;
  onAudioChange: (file: File | null) => void;
  recovering: boolean;
  onMute: () => void;
  onRecover: () => void;
  onChoosePhoto: (
    index: number,
    id: string,
    revision: string
  ) => Promise<boolean>;
  onUploadPhoto: (
    index: number,
    file: File,
    revision: string
  ) => Promise<string | null>;
  onRetryPhotos: (includeCards?: boolean) => void;
  onRedo: (
    id: string,
    clipIndex: number | undefined,
    requests: number
  ) => Promise<boolean>;
  onPublishVersion: (id: string) => Promise<boolean>;
};

export type MediaTab = 'video' | 'cut' | 'audio' | 'caption' | 'visual';
