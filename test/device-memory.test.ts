import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { describe, expect, it } from 'vitest';
import DeviceMemory from '~/components/device/DeviceMemory.vue';
import type { NativeMachine, WanProfile } from '~/utils/device/wan';
import {
  installationReference,
  memoryCheck,
  memoryReference
} from '~/utils/device/wanMemory';

const base = {
  ram: 14200,
  memory: 7400,
  available: 4650,
  free: 5500,
  commit: 8500,
  loadBelow: 50
};
const staged = { ...base, available: 6000, free: 6000, commit: 9000 };
const wide = {
  ...staged,
  memory: 8000,
  available: 6600,
  free: 7000,
  commit: 9500
};
const requirements = {
  COMPACT: base,
  DETAIL: { ...base, available: 6201, free: 8701 },
  STAGED: staged,
  STAGED_HD: staged,
  STAGED_HD_45: staged,
  STAGED_FHD_AREA: wide,
  CINEMA: { ...base, available: 15800, free: 11200 }
};
const machine: NativeMachine = {
  gpu: 'RTX 2080',
  memory: 8192,
  ram: 16299,
  load: 3,
  free: 7152,
  available: 5004,
  commit: 15597,
  problem: null,
  profiles: ['COMPACT'],
  installedProfiles: Object.keys(requirements) as WanProfile[],
  requirements
};
function render(
  device: NativeMachine,
  profile?: WanProfile,
  installing = false
) {
  return renderToString(
    h(DeviceMemory, { machine: device, profile, installing, pending: false })
  );
}

describe('local video memory', () => {
  it('uses the actual mode and gives a practical target when nothing can run', () => {
    const busy = { ...machine, profiles: [], problem: 'BUSY' };
    expect(memoryReference(busy)).toBe('COMPACT');
    expect(memoryReference(busy, 'STAGED_FHD_AREA')).toBe('STAGED_FHD_AREA');
    expect(
      memoryReference({ ...busy, installedProfiles: ['CINEMA', 'STAGED'] })
    ).toBe('STAGED');
    expect(memoryReference({ ...busy, installedProfiles: [] })).toBeUndefined();
    expect(memoryCheck(machine, 'STAGED')?.ram.short).toBe('996 MB');
    expect(memoryCheck(machine, 'STAGED_FHD_AREA')?.ram.minimum).toBe(
      '6.45 GB'
    );
    expect(memoryCheck(machine, 'CINEMA')?.vram.hardware).toBe('10.94 GB');
    expect(memoryCheck(machine, 'DETAIL')?.vram.hardware).toBe('8.5 GB');
  });

  it('reads runner-provided limits and preserves a one MiB gap or an exact match', () => {
    for (const [id, need] of Object.entries(requirements)) {
      const atLimit = {
        ...machine,
        ram: 32768,
        memory: 24576,
        available: need.available,
        free: need.free,
        commit: need.commit,
        load: need.loadBelow - 1
      };
      const check = (patch: Partial<NativeMachine>) =>
        memoryCheck({ ...atLimit, ...patch }, id as WanProfile)!;
      expect(check({}).issues).toEqual([]);
      expect(check({}).ram.minimum).toBe(check({}).ram.current);
      expect(check({ available: need.available - 1 }).issues).toEqual([
        'RAM 1 MB 부족'
      ]);
      expect(check({ free: need.free - 1 }).issues).toEqual(['VRAM 1 MB 부족']);
      expect(check({ commit: need.commit - 1 }).other[0]).toContain(
        '1 MB 부족'
      );
      expect(check({ load: need.loadBelow }).other[0]).toContain('50% 미만');
    }
    expect(
      memoryCheck(
        { ...machine, requirements: { COMPACT: { ...base, available: 5005 } } },
        'COMPACT'
      )?.ram.short
    ).toBe('1 MB');
  });

  it('explains missing measurements, physical limits and zero readings separately', () => {
    const unknown = { ...machine, available: 8000, commit: null, load: -1 };
    expect(memoryCheck(unknown, 'STAGED')?.other).toHaveLength(2);
    expect(memoryCheck(unknown, 'COMPACT')?.issues).toEqual([]);
    expect(
      memoryCheck({ ...machine, available: 0, commit: 0 }, 'COMPACT')?.other[0]
    ).toContain('부족');
    expect(memoryCheck({ ...machine, ram: 8192 }, 'COMPACT')?.advice).toContain(
      '전체 용량'
    );
    expect(
      memoryCheck({ ...machine, free: 4400 }, 'COMPACT')?.advice
    ).toContain('GPU');
    expect(memoryCheck({ ...machine, memory: 0 }, 'COMPACT')).toBeUndefined();
    expect(
      memoryCheck({ ...machine, requirements: undefined }, 'COMPACT')
    ).toBeUndefined();
  });

  it('keeps minimums and optional headroom distinct, including beside a lighter working model', async () => {
    const html = await render(machine, 'COMPACT');
    expect(html).toContain('메모리 다시 확인');
    expect(html).toContain('Wan 2.2 단계별 · RAM 996 MB 부족');
    expect(html).toContain('여유 RAM 7~8 GB 권장');
    expect(html).toContain('저장된 파일');
    expect(html).toContain('속도가 계속 빨라지지는 않아요');
    const ready = await render(
      { ...machine, available: 6500, profiles: ['STAGED'] },
      'STAGED'
    );
    expect(ready).toContain('최소 용량은 충족');
    expect(ready).toContain('7~8 GB 권장');
    expect(ready).not.toContain('996 MB 부족');
    expect(await render({ ...machine, ram: 32000 }, 'STAGED')).not.toContain(
      '7~8 GB'
    );
    expect(await render(machine, 'CINEMA')).not.toContain('7~8 GB');
  });

  it('shows stable comparisons and stops asking for extra RAM after the recommendation is met', async () => {
    const html = await render(
      {
        ...machine,
        free: 7000,
        available: 7500,
        profiles: ['STAGED', 'STAGED_HD', 'STAGED_FHD_AREA']
      },
      'STAGED'
    );
    expect(html).toContain('여유 RAM 권장량을 충족');
    expect(html).toContain('Wan 2.2 단계별 · 720p');
    expect(html).toContain('6.84 GB');
    expect(html).not.toContain('7,000 MB');
    expect(html).not.toContain('메모리가 부족하면 생성이 멈출');
  });

  it('previews compatible installation options without treating a download as a generation', async () => {
    const missing = {
      ...machine,
      installedProfiles: [],
      profiles: [],
      problem: 'NOT_INSTALLED'
    };
    expect(installationReference(missing, 'wan-compact')).toBe('COMPACT');
    expect(installationReference(missing, 'wan-cinema')).toBe('STAGED');
    expect(
      installationReference(
        { ...missing, requirements: { CINEMA: requirements.CINEMA } },
        'wan-cinema'
      )
    ).toBe('CINEMA');
    expect(installationReference(missing, 'wan-finish')).toBeUndefined();
    const html = await render(missing, 'STAGED', true);
    expect(html).toContain('모델을 저장할 디스크 공간과 별개');
    expect(html).not.toContain('설치된 모델별');
    expect(await render(missing)).not.toContain('영상 생성 메모리');
    expect(await render({ ...machine, requirements: undefined })).not.toContain(
      '최소 충족'
    );
  });
});
