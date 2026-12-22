<script setup lang="ts">
import { computed } from 'vue';
import { motionTop, type MotionFrame } from '~/utils/device/wan';

const props = defineProps<{
  source?: string;
  areaAvailable: boolean;
}>();
const frame = defineModel<MotionFrame>({ required: true });
const position = defineModel<number>('position', { required: true });
const options = computed(() => {
  const items: { id: MotionFrame; name: string }[] = [
    { id: 'full', name: '전체 화면' },
    { id: 'steady', name: '흔들림 보정' }
  ];
  if (props.areaAvailable && props.source)
    items.push({ id: 'area', name: '부분 동작' });
  return items;
});
</script>

<template>
  <fieldset class="grid min-w-0 gap-2.5">
    <legend class="mb-2 text-[13px] font-semibold">화면 움직임</legend>
    <div class="flex gap-1 rounded-xl bg-black/30 p-1">
      <label
        v-for="choice in options"
        :key="choice.id"
        class="flex min-w-0 flex-1 cursor-pointer"
      >
        <input
          v-model="frame"
          type="radio"
          name="motion-frame"
          :value="choice.id"
          class="peer sr-only"
        />
        <span
          class="flex min-h-10 flex-1 items-center justify-center rounded-lg px-0.5 text-center text-xs leading-4 font-medium break-keep text-zinc-300 peer-checked:bg-system-blue/15 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-system-blue sm:text-[13px]"
          >{{ choice.name }}</span
        >
      </label>
    </div>
    <div
      v-if="frame === 'area' && source && areaAvailable"
      class="grid min-w-0 grid-cols-[minmax(82px,32%)_minmax(0,1fr)] items-center gap-3"
    >
      <div
        class="relative aspect-[9/16] w-full overflow-hidden rounded-lg bg-zinc-950"
      >
        <img
          :src="source"
          alt="선택한 사진에서 움직일 영역"
          class="size-full object-cover"
        />
        <span
          class="pointer-events-none absolute inset-x-0 border-y-2 border-system-blue"
          :style="{
            top: (motionTop(position) / 1920) * 100 + '%',
            height: '31.875%',
            boxShadow: '0 0 0 999px rgb(0 0 0 / 65%)'
          }"
        ></span>
      </div>
      <div
        class="grid min-w-0 gap-2 text-xs leading-5 break-keep text-zinc-300"
      >
        <strong class="text-system-blue-contrast">밝은 부분만 움직여요</strong>
        <p>
          인물이나 파도가 두 선 안에 머물도록 맞춰 주세요. 나머지 부분은 사진
          그대로 남아요.
        </p>
        <label>
          <span class="flex flex-wrap justify-between gap-x-1">
            영역 위치
            <span
              aria-hidden="true"
              class="text-system-blue-contrast tabular-nums"
              >{{ position }}%</span
            >
          </span>
          <input
            v-model.number="position"
            type="range"
            min="0"
            max="100"
            step="1"
            aria-label="움직일 영역 위치"
            class="block h-7 w-full accent-system-blue"
          />
          <span aria-hidden="true" class="flex justify-between text-zinc-400">
            <span>위</span><span>아래</span>
          </span>
        </label>
      </div>
    </div>
    <p
      v-else-if="frame === 'steady'"
      class="text-xs leading-5 break-keep text-zinc-300"
    >
      카메라를 고정한 장면에 추천해요. 원본 사진과 일치하는 배경을 추적해
      흔들림을 줄여요. 화면의 가로와 세로가 각각 최대 약 5% 잘릴 수 있어요.
    </p>
    <p v-else class="text-xs leading-5 break-keep text-zinc-300">
      사진 전체에 카메라와 피사체의 움직임을 만들어요.
      <span v-if="areaAvailable && !source"
        >한 컷만 선택하면 움직일 부분을 지정할 수 있어요.</span
      >
    </p>
  </fieldset>
</template>
