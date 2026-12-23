import type { Mode } from './models';

export type WanProfile =
  | 'COMPACT'
  | 'DETAIL'
  | 'STAGED'
  | 'STAGED_HD'
  | 'STAGED_HD_45'
  | 'STAGED_FHD_AREA'
  | 'CINEMA';
// All capacity readings and inclusive minimums from the local runner are MiB.
export type WanRequirements = {
  memory: number;
  ram: number;
  free: number;
  available: number;
  commit: number;
  loadBelow: number;
};
export type NativeMachine = {
  gpu: string;
  memory: number;
  free: number;
  ram: number;
  available: number;
  load?: number;
  commit?: number | null;
  requirements?: Partial<Record<WanProfile, WanRequirements>>;
  profiles: WanProfile[];
  installedProfiles?: WanProfile[];
  enhancement?: boolean;
  cameraLock?: boolean;
  motionArea?: boolean;
  problem: string | null;
};
export type NativeTask = {
  id: string;
  projectId?: string | null;
  requestId: string;
  profile: WanProfile;
  phase: string;
  finished: number;
  enhancementRequested?: boolean;
  stabilizationRequested?: boolean;
  areaTop?: number | null;
  enhanced?: number;
  cuts: number[];
  started: number;
  elapsedMillis?: number | null;
  shotTimes?: {
    index: number;
    generationMillis: number;
    finishingMillis: number;
    enhanced: boolean;
    stabilized?: boolean;
  }[];
  active: boolean;
};
export type NativeMenu = {
  revision: string;
  cuts: { index: number; title: string; seconds: number; available: boolean }[];
  machine: NativeMachine;
  latest: NativeTask | null;
  csrf: string;
};
export const profiles = {
  COMPACT: { name: 'Wan 2.1 Fun 1.3B', detail: '288×512 · 49프레임' },
  DETAIL: { name: 'Wan 2.1 Fun 1.3B 정밀', detail: '384×672 · 65프레임' },
  STAGED_HD: {
    name: 'Wan 2.2 I2V A14B · 720p 29장',
    detail: '720×1280 · 29프레임'
  },
  STAGED_HD_45: {
    name: 'Wan 2.2 I2V A14B · 720p 45장',
    detail: '720×1280 · 45프레임'
  },
  STAGED_FHD_AREA: {
    name: 'Wan 2.2 I2V A14B · FHD 부분 동작',
    detail: '1088×704 · 49프레임'
  },
  STAGED: { name: 'Wan 2.2 I2V A14B · 단계별', detail: '480×848 · 65프레임' },
  CINEMA: { name: 'Wan 2.2 I2V A14B', detail: '480×848 · 81프레임' }
};

export function installedWanModels(machine?: NativeMachine) {
  const installed = machine?.installedProfiles ?? machine?.profiles ?? [];
  // Multiple sampling profiles can share one set of weights.
  return [
    ...new Set(
      installed.map((id) =>
        id === 'DETAIL' || id === 'COMPACT'
          ? profiles.COMPACT.name
          : profiles.CINEMA.name
      )
    )
  ];
}
export const motions = [
  {
    name: '자연스러운 움직임',
    prompt:
      'Subtle, physically plausible motion in the existing scene. Keep all subjects and architecture consistent. Smooth, slow camera movement.',
    fixed:
      'Tripod shot. The framing and background stay fixed. Only the subjects already in frame move naturally and at normal speed. Keep their appearance, size, and shadows consistent.'
  },
  {
    name: '바다와 강',
    prompt:
      'Gentle natural ripples on the water in the breeze. Reflections shimmer softly. A steady camera. Buildings and shore remain still.'
  },
  {
    name: '숲과 바람',
    prompt:
      'Foliage sways gently in a light breeze. Leaves move softly in the sunlight. A slow camera push. Stable trees and background.',
    fixed:
      'Tripod shot. Small leaves rustle gently in the breeze with varied timing. The tree trunks and background remain still. Natural daylight.'
  },
  {
    name: '거리와 야경',
    prompt:
      'Vehicles already in the scene move slowly along the road, city lights shimmer. Keep the camera and all buildings stable.'
  },
  {
    name: '사람이 걷는 장면',
    prompt:
      'The people in frame keep walking in their current direction at slightly different speeds. Legs take alternating steps, arms swing loosely and weight shifts naturally. Feet stay planted during each contact with the ground. Shadows follow their feet. Stationary camera, real time.'
  },
  {
    name: '계단을 오르는 사람',
    prompt:
      'Wide shot. People climb the steps at a steady pace, alternating feet and shifting their weight onto the higher steps. Their arms and clothing follow each stride. The stairs, railings and background stay fixed. Tripod, real time.'
  },
  {
    name: '해변에 부서지는 파도',
    prompt:
      'The horizon stays level and still. A low swell travels towards the beach and breaks from left to right. White foam spreads over wet sand, thins into branching streaks, then recedes. Small irregular ripples catch the light. Fixed tripod, natural speed.'
  },
  {
    name: '음식 뒤로 지나가는 사람',
    prompt:
      'Close shot. The food stays sharp and motionless in the foreground. In the softly blurred background people walk by slowly. Shallow depth of field, fixed camera, steady light, natural real-time motion.'
  },
  { name: '직접 입력', prompt: '' }
];
export const manualMotion = motions.length - 1;

export function motionText(option: number, frame: MotionFrame, text = '') {
  const preset = motions[option];
  if (!preset?.prompt) return text.trim();
  return frame === 'full' ? preset.prompt : (preset.fixed ?? preset.prompt);
}
export const errors: Record<string, string> = {
  NOT_INSTALLED:
    '이 PC에 Wan 실행기 또는 모델 파일이 없어요. 빠른 입체 효과를 사용할 수 있어요.',
  HARDWARE:
    '지금 설치된 영상 모델과 맞는 GPU 또는 메모리를 찾지 못했어요. 빠른 입체 효과를 사용해 보세요.',
  BUSY: '지금은 GPU 사용량이 높거나 여유 메모리가 부족해요. 다른 작업이 끝난 뒤 다시 확인해 주세요.',
  UNAVAILABLE:
    '로컬 실행기에 연결하지 못했어요. 실행기와 드라이버를 확인해 주세요.'
};
export const stage: Record<string, string> = {
  START: '모델 준비 중',
  TEXT: '지시문 분석 중',
  IMAGE: '참조 사진 분석 중',
  DENOISE: '움직임 생성 중',
  COARSE: '큰 움직임 생성 중 · 1/2',
  REFINE: '질감과 세부 동작 생성 중 · 2/2',
  DECODE: '프레임 처리 중',
  ENHANCE: 'RIFE로 동작 보간 · Real-ESRGAN으로 확대 중',
  TIMING: '대본 길이에 맞추는 중',
  ASSEMBLE: '30초 영상 합치는 중',
  STOPPING: '생성 중지 중',
  COMPLETE: '새 영상이 완성됐어요',
  PARTIAL: '받은 컷으로 영상을 완성했어요',
  CANCELLED: '생성을 중지했어요',
  FAILED: '로컬 생성을 마치지 못했어요',
  BUSY: 'GPU나 메모리에 여유가 없어 생성을 멈췄어요'
};
// Compatibility text for older runners without per-profile requirements.
export function capacityHint(machine: NativeMachine) {
  if (machine.problem !== 'BUSY') return '';
  const stagedOnly =
    machine.installedProfiles?.includes('STAGED') &&
    !machine.installedProfiles.includes('COMPACT');
  const requirements = [];
  if ((machine.load ?? -1) >= 50) requirements.push('GPU 사용률 50% 미만');
  if (machine.free < (stagedOnly ? 6000 : 5500))
    requirements.push(stagedOnly ? '여유 VRAM 5.9GB' : '여유 VRAM 5.4GB');
  if (machine.available < (stagedOnly ? 6000 : 4650))
    requirements.push(stagedOnly ? '여유 RAM 5.9GB' : '여유 RAM 4.6GB');
  return requirements.length
    ? requirements.join(' · ') + ' 필요'
    : '시스템 메모리 여유 필요';
}
export function isWanHd(profile: WanProfile) {
  return profile === 'STAGED_HD' || profile === 'STAGED_HD_45';
}
export function fullFrameProfiles(options: WanProfile[]) {
  // A full-width strip is an explicit choice inside the single-cut area tool.
  return options.filter((id) => id !== 'STAGED_FHD_AREA');
}
export function chooseWan(options: WanProfile[], quality: boolean) {
  // Both HD takes are opt-in. Favor the longer motion for general scenes.
  const full = fullFrameProfiles(options);
  const regular = full.filter((id) => !isWanHd(id));
  return (quality ? regular.at(-1) : regular[0]) ?? full[0];
}
// Recommend a full-resolution finish only when it is installed. The user
// still reviews the selected model, timing and shots before generation.
export function suggestWan(
  machine: Pick<NativeMachine, 'profiles' | 'enhancement'> | undefined,
  mode: Mode
) {
  if (!machine || mode === 'off') return undefined;
  return chooseWan(
    machine.profiles,
    mode === 'quality' || (mode === 'auto' && !!machine.enhancement)
  );
}
export function defaultEnhancement(mode: Mode) {
  return mode === 'auto' || mode === 'quality';
}

export type MotionFrame = 'full' | 'steady' | 'area';

// The landscape sample covers a 1080 by 612 strip. Align chroma samples on even rows.
export function motionTop(position: number) {
  return Math.round((Math.max(0, Math.min(100, position)) * 654) / 100) * 2;
}

export function elapsedTime(ms: number, total = false) {
  if (ms < 500) return '1초 미만';
  const seconds = Math.round(ms / 1000);
  const label = seconds.toLocaleString('ko-KR') + '초';
  if (!total || seconds < 60) return label;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts = [
    hours && hours + '시간',
    minutes && minutes + '분',
    seconds % 60 && (seconds % 60) + '초'
  ];
  return parts.filter(Boolean).join(' ') + ' (' + label + ')';
}

export function duration(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
