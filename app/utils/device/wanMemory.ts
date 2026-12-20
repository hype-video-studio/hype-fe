import { storageSize } from './models';
import type { NativeMachine, WanProfile } from './wan';

export const memoryNames: Record<WanProfile, string> = {
  COMPACT: 'Wan 2.1 기본',
  DETAIL: 'Wan 2.1 정밀',
  STAGED: 'Wan 2.2 단계별',
  STAGED_HD: 'Wan 2.2 720p 29장',
  STAGED_HD_45: 'Wan 2.2 720p 45장',
  STAGED_FHD_AREA: 'Wan 2.2 FHD 부분 동작',
  CINEMA: 'Wan 2.2 일반'
};

// When nothing is runnable, explain the lightest installed option first.
// This is a comparison target only. The runner alone decides what can run.
export function memoryReference(machine: NativeMachine, selected?: WanProfile) {
  if (selected) return selected;
  const installed = machine.installedProfiles ?? machine.profiles;
  return (Object.keys(memoryNames) as WanProfile[]).find(
    (id) => installed.includes(id) && machine.requirements?.[id]
  );
}

export function installationReference(machine: NativeMachine, id: string) {
  if (id === 'wan-compact') return 'COMPACT';
  if (id === 'wan-cinema')
    return machine.requirements?.STAGED && !machine.profiles.includes('CINEMA')
      ? 'STAGED'
      : 'CINEMA';
}

export function memorySize(
  mib: number,
  rounding: 'available' | 'required' = 'available'
) {
  return storageSize(mib * 1024 ** 2, rounding);
}

function reading(
  name: 'RAM' | 'VRAM',
  now: number,
  total: number,
  min: number,
  hardware: number
) {
  const missing = Math.max(0, min - now);
  const capacity = Math.max(hardware, min);
  // Avoid rounding in opposite directions at the boundary (including equality).
  const exact = Math.abs(min - now) < 32;
  const mb = (value: number) => value.toLocaleString('ko-KR') + ' MB';
  // For large gaps subtract the two displayed GB values. Never round the
  // additional memory down. Show exact MB for smaller gaps.
  const gap =
    missing >= 1024 && now >= 1024
      ? (Math.ceil((min * 100) / 1024) - Math.floor((now * 100) / 1024)) / 100 +
        ' GB'
      : memorySize(missing, 'required');
  return {
    name,
    current: exact ? mb(now) : memorySize(now),
    minimum: exact ? mb(min) : memorySize(min, 'required'),
    hardware: total < capacity ? memorySize(capacity, 'required') : '',
    short: missing ? gap : '',
    percent: Math.min(100, (100 * now) / min)
  };
}

export function memoryCheck(machine: NativeMachine, profile: WanProfile) {
  const need = machine.requirements?.[profile];
  if (!need || !machine.ram || !machine.memory) return;
  const ram = reading(
    'RAM',
    machine.available,
    machine.ram,
    need.available,
    need.ram
  );
  const vram = reading(
    'VRAM',
    machine.free,
    machine.memory,
    need.free,
    need.memory
  );
  const staged = profile.startsWith('STAGED');
  const memoryIssues: string[] = [];
  for (const row of [ram, vram]) {
    if (row.hardware)
      memoryIssues.push('전체 ' + row.name + ' ' + row.hardware + ' 이상 필요');
    else if (row.short) memoryIssues.push(row.name + ' ' + row.short + ' 부족');
  }
  const other: string[] = [];
  const highLoad = (machine.load ?? -1) >= need.loadBelow;
  const lowCommit = machine.commit != null && machine.commit < need.commit;
  if (highLoad)
    other.push(
      'GPU 사용률 ' + machine.load + '% · ' + need.loadBelow + '% 미만 필요'
    );
  else if (staged && (machine.load ?? -1) < 0)
    other.push('GPU 사용률 확인 불가');
  if (lowCommit && machine.commit != null)
    other.push(
      'Windows 추가 할당 가능 메모리 ' +
        memorySize(need.commit - machine.commit, 'required') +
        ' 부족'
    );
  else if (staged && machine.commit == null)
    other.push('Windows 추가 할당 가능 메모리 확인 불가');

  const hardware = !!(ram.hardware || vram.hardware);
  const stagedTip =
    staged &&
    !hardware &&
    Math.round(machine.ram / 1024) === 16 &&
    need.available <= 7 * 1024;
  let advice: string;
  if (hardware)
    advice =
      'PC의 전체 용량이 부족해요. 더 가벼운 모델이나 빠른 입체 효과를 사용해 보세요.';
  else if ((ram.short || lowCommit) && (vram.short || highLoad))
    advice =
      '쓰지 않는 앱과 탭, 게임이나 영상 편집기를 닫고 다시 확인해 주세요.';
  else if (vram.short || highLoad)
    advice =
      '게임이나 영상 편집 등 GPU를 쓰는 작업을 마친 뒤 다시 확인해 주세요.';
  else if (ram.short || lowCommit)
    advice =
      '메모리가 부족하면 생성이 멈출 수 있어요. 쓰지 않는 앱과 탭을 닫고 다시 확인해 주세요.';
  else if (other.length)
    advice = 'Windows와 그래픽 드라이버 상태를 확인한 뒤 다시 시도해 주세요.';
  else if (stagedTip && machine.available < 7 * 1024)
    advice =
      '최소 용량은 충족했어요. 여유 RAM을 더 확보하면 생성 중 멈출 위험이 줄어요.';
  else
    advice =
      'RAM에 여유가 있으면 다른 앱을 함께 써도 영상 생성이 멈출 위험이 줄어요.';
  return {
    ram,
    vram,
    issues: [...memoryIssues, ...other],
    other,
    advice,
    stagedTip
  };
}
