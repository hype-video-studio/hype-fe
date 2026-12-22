import type { Idea } from './types/idea';

export const TOTAL_SECONDS = 30;

export type Photo = {
  url: string;
  sourceUrl: string | null;
  credit: string;
  license: string;
  licenseUrl?: string | null;
  contentHash?: string | null;
  origin?: 'AI' | 'UPLOAD' | null;
  selected?: boolean | null;
};

export function isTextCard(url?: string) {
  return url?.startsWith('urn:hype:card:') ?? false;
}

export type ScriptCut = {
  sourceSound?: boolean | null;
  title: string;
  place: string;
  scene: string;
  motion: string;
  lyric: string | null;
  photo: Photo | null;
  startSecond: number;
  endSecond: number;
  continuePrevious: boolean;
};

export type Script = {
  destination?: { name: string; english?: string | null } | null;
  title: string;
  musicStyle: string | null;
  cuts: ScriptCut[];
};

export type AudioMode = 'SILENT' | 'INSTRUMENTAL' | 'VOCAL';

export type Selection = Pick<Idea, 'title' | 'hook'> & {
  general?: boolean;
  itinerary?: string[];
  direction?: string | null;
  ideaId: Idea['id'];
  audioMode: AudioMode;
};

export type SegmentStatus =
  'WAITING' | 'SUBMITTING' | 'SUBMITTED' | 'READY' | 'FAILED';

export type VideoWork = { seconds: number; estimatedUsd?: number };

export type ClipRedo = {
  index: number;
  segments: number[];
  cuts: number[];
  work?: VideoWork;
};

export type VideoPlan = {
  segments: {
    startSecond: number;
    endSecond: number;
    renderSeconds: number;
    shots: { cutIndex: number; startSecond: number; endSecond: number }[];
  }[];
  segmentStatuses?: SegmentStatus[];
  segmentProgress?: (number | null)[];
  readySegments: number;
  maximumSeconds: number | null;
  maximumReferences: number | null;
  continuityBreaks?: number[];
  newWork?: VideoWork | null;
  newAudio?: { provider: string | null; estimatedUsd?: number } | null;
  estimatedTotalUsd?: number;
  provider?: string | null;
};

export function videoProviderName(provider?: string | null) {
  switch (provider) {
    case 'local-photo':
      return '내 PC에서 사진 합성';
    case 'agnes-video-2.5-flash':
      return 'Agnes Video 2.5 Flash';
    case 'byteplus-seedance-1.0-pro':
      return 'Seedance 1.0 Pro';
    case 'hf-ltx':
      return 'Hugging Face LTX';
    default:
      return provider || '영상 모델';
  }
}

export type StudioView = {
  production?: boolean;
  prompt: string;
  status:
    | 'SCRIPT_PENDING'
    | 'SCRIPT_FAILED'
    | 'REVIEW'
    | 'VIDEO_PENDING'
    | 'VIDEO_FAILED'
    | 'VIDEO_UNCERTAIN'
    | 'COMPLETE'
    | null;
  selection: Selection | null;
  script: Script | null;
  scriptRevision: string | null;
  videoRevision?: string | null;
  scriptEditable: boolean;
  videoPlan: VideoPlan | null;
  readyAssets: number;
  totalAssets: number;
  uploadedAudio: boolean;
  audioRecoverable?: boolean;
  localPhotoVideo?: boolean;
  localMode?: boolean;
  creation?: {
    openAiScript: boolean;
    instrumental: boolean;
    vocal: boolean;
    scriptSource?: string | null;
  } | null;
  canCopyStoryboard?: boolean;
  canGenerateShots?: boolean;
  generationRevision?: string | null;
  errorCode: string | null;
  renders?: {
    published: string | null;
    attempt: string | null;
    replacedSegments: number[];
    versions: {
      id: string;
      legacy: boolean;
      segments: VideoPlan['segments'];
      replacedSegments: number[];
    }[];
    plan: {
      provider: string;
      available: boolean;
      fullRequests: number | null;
      fullWork?: VideoWork | null;
      clips: ClipRedo[];
    } | null;
  } | null;
};

export function studioPending(status: StudioView['status']) {
  return status === 'SCRIPT_PENDING' || status === 'VIDEO_PENDING';
}

export function studioUrl(id: string, apiUrl: string) {
  return apiUrl + '/api/flows/' + encodeURIComponent(id) + '/studio';
}

export function studioEditorHref(id: string) {
  return '/edit?flow=' + encodeURIComponent(id);
}

export function timecode(seconds: number) {
  return (
    String(Math.floor(seconds / 60)).padStart(2, '0') +
    ':' +
    String(seconds % 60).padStart(2, '0')
  );
}

export type ScriptDraft =
  | {
      kind: 'details';
      values: Pick<Script, 'title' | 'musicStyle'>;
      revision: string | null;
    }
  | { kind: 'cut'; values: ScriptCut; revision: string | null };
