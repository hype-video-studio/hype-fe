import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { expect, it } from 'vitest';
import DeviceMotionFrame from '~/components/device/DeviceMotionFrame.vue';
import type { MotionFrame } from '~/utils/device/wan';

function settings(frame: MotionFrame, enabled: boolean, source?: string) {
  return renderToString(
    h(DeviceMotionFrame, {
      modelValue: frame,
      position: 50,
      areaAvailable: enabled,
      source
    })
  );
}

it('offers the horizontal strip only on a supported profile and one photo', async () => {
  const full = await settings('full', false, '/photo');
  expect(full).toContain('전체 화면');
  expect(full).toContain('흔들림 보정');
  expect(full).not.toContain('value="area"');
  const multiple = await settings('full', true);
  expect(multiple).not.toContain('value="area"');
  expect(multiple).toContain('한 컷만 선택');
  const choice = await settings('full', true, '/photo');
  expect(choice).toContain('value="area"');
  expect(choice).not.toContain('type="range"');
});

it('shows the actual crop and preserves the full-shot warning in the right mode', async () => {
  const area = await settings('area', true, '/source.jpg');
  expect(area).toContain('src="/source.jpg"');
  expect(area).toContain('움직일 영역 위치');
  expect(area).toContain('31.875%');
  expect(area).toContain('34.0625%');
  const camera = await settings('steady', true, '/source.jpg');
  expect(camera).toContain('5%');
  expect(camera).not.toContain('type="range"');
});
