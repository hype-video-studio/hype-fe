import { models, describe, type ModelId } from './models';
import { profiles } from './wan';

const bundles = {
  compact: {
    name: '기본 기능',
    note: '빠른 추천, 음악 추천, 음성 자막, 입체 효과',
    files: 'Multilingual E5 Small, Whisper Tiny·Base, Depth Anything V2 Small'
  },
  standard: {
    name: '문장 생성 포함',
    note: '기본 기능에 Qwen3 문장 생성과 GPU 가속 추가',
    files: '기본 기능 모델, Qwen3 0.6B, 자막과 입체 효과용 GPU 모델'
  },
  full: {
    name: '브라우저 모델 전체',
    note: 'Qwen3 1.7B와 Whisper Small까지 모두 설치',
    files: '문장 생성 포함 묶음, Qwen3 1.7B, Whisper Small'
  }
};
const motion = {
  'wan-finish': {
    name: 'RIFE 4.25 · Real-ESRGAN x2plus',
    note: 'Wan 영상 동작 보간과 선명도 보정 · Windows용 영상 실행기 필요'
  },
  'wan-compact': {
    name: profiles.COMPACT.name,
    note: '사진에 움직임 추가 · NVIDIA GPU 8GB 이상 권장'
  },
  'wan-cinema': {
    name: profiles.CINEMA.name,
    note: '고화질 동작 생성 · 여유 VRAM 11GB 또는 호환되는 8GB GPU의 단계별 모드'
  }
};
const purposes = {
  'automatic-speech-recognition': '음성 자막',
  'feature-extraction': '빠른 추천과 음악 추천',
  'text-generation': '새 문장 생성',
  'depth-estimation': '빠른 입체 효과'
};
export type InstallId = ModelId | keyof typeof bundles | keyof typeof motion;
export type Volume = {
  name: string;
  free: number;
  total: number;
  virtual: boolean;
};
export type InstallPlan = {
  id: InstallId;
  revision: string;
  volume: Volume | null;
  state:
    | 'INSTALLED'
    | 'READY'
    | 'LOW'
    | 'SHORT'
    | 'UNKNOWN'
    | 'NO_RUNNER'
    | 'CONFLICT';
  size: number;
  extra: number;
  peak: number;
  download: number;
  engine: boolean;
};
export type Catalog = { plans: InstallPlan[]; reserve: number; warn: number };
export const phases = {
  VERIFYING: '기존 파일 확인 중',
  DOWNLOADING: '다운로드 중',
  PREPARING: '모델 변환 중',
  SAVING: '설치 마무리 중',
  STOPPING: '중지 중',
  DONE: '설치 완료',
  CANCELLED: '설치를 중지했어요',
  FAILED: '설치를 마치지 못했어요'
};
export type InstallJob = {
  task: string;
  id: InstallId;
  phase: keyof typeof phases;
  bytes: number;
  total: number;
  active: boolean;
  error: string | null;
};
export type InstallMenu = {
  catalog: Catalog;
  job: InstallJob | null;
  csrf: string;
};
export const installProblems: Record<string, string> = {
  DAMAGED: '파일이 검증을 통과하지 못했어요. 기존 파일은 그대로 두었어요.',
  CONFLICT:
    '같은 위치에 다른 파일이 있어 설치를 멈췄어요. 기존 파일을 확인해 주세요.',
  BUSY: '다른 작업실에서 모델을 설치 중이에요. 잠시 후 다시 확인해 주세요.',
  CHANGED: '파일이나 저장공간이 달라졌어요. 설치 내용을 다시 확인해 주세요.',
  DOWNLOAD: '다운로드에 실패했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
  SHORT: '설치 중 쓸 공간이 부족해졌어요. 공간을 확보한 뒤 다시 확인해 주세요.',
  DISK: '파일을 저장할 수 없어요. 드라이브 연결과 쓰기 권한을 확인해 주세요.',
  UNKNOWN:
    '저장공간을 확인할 수 없어 설치를 보류했어요. 드라이브 연결을 확인해 주세요.',
  NO_RUNNER:
    '설치하려면 먼저 로컬 작업실에 ComfyUI와 ComfyUI-GGUF가 준비된 영상 실행기를 연결해 주세요.'
};

export function knownPackage(id: string): id is InstallId {
  return (
    Object.hasOwn(bundles, id) ||
    Object.hasOwn(motion, id) ||
    Object.hasOwn(models, id)
  );
}
export function packageInfo(id: InstallId) {
  if (id in bundles) return bundles[id as keyof typeof bundles];
  if (id in motion) return { ...motion[id as keyof typeof motion], files: '' };
  const model = id as ModelId;
  return {
    name: describe(model),
    note: purposes[models[model].task],
    files: ''
  };
}
export function family(id: InstallId) {
  if (id === 'wan-finish') return 'finish';
  return id in motion ? 'wan' : id in bundles ? 'bundle' : 'browser';
}

export function driveName(volume: Volume) {
  return volume.name === 'Local'
    ? '내 PC 저장공간'
    : volume.name.replace(':', '') + ' 드라이브';
}
export function storageBudget(plan: InstallPlan, reserve: number) {
  if (!plan.volume) return;
  const { free } = plan.volume;
  return {
    after: free - plan.extra,
    temporary: Math.max(0, plan.peak - plan.extra),
    shortfall: Math.max(0, plan.peak + reserve - free)
  };
}
export function canInstall(
  plan: InstallPlan,
  acknowledged: boolean,
  reserve: number
) {
  return (
    !!plan.volume &&
    plan.download > 0 &&
    plan.extra > 0 &&
    plan.peak >= plan.extra &&
    plan.volume.free >= plan.peak + reserve &&
    (plan.state === 'READY' || (plan.state === 'LOW' && acknowledged))
  );
}
export function percent(job: InstallJob) {
  return job.total
    ? Math.min(100, Math.floor((job.bytes * 100) / job.total))
    : 0;
}
