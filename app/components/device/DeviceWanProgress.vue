<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { LoaderCircle } from '@lucide/vue';
import GenerationTime from '~/components/editor/GenerationTime.vue';
import {
  duration,
  elapsedTime,
  profiles,
  stage,
  type NativeTask,
  type NativeMenu
} from '~/utils/device/wan';
import { wanEstimate } from '~/utils/generation/generation-time';

const props = defineProps<{
  job: NativeTask;
  cuts?: NativeMenu['cuts'];
  complete: boolean;
}>();

const stabilized = computed(
  () => props.job.shotTimes?.filter((shot) => shot.stabilized).length ?? 0
);
const ongoingEstimate = computed(() => {
  const run = props.job;
  if (!run.active || run.phase === 'STOPPING') return undefined;
  const lengths = run.cuts.map(
    (index) => props.cuts?.find((cut) => cut.index === index)?.seconds ?? 5
  );
  return wanEstimate(
    run.profile,
    lengths,
    !!run.enhancementRequested,
    run,
    true
  );
});

// The local runner supplies a wall-clock start time even after reopening a job.
const seconds = ref(0);
watch(
  () => (props.job.active ? props.job.started : undefined),
  (started, _, cleanup) => {
    if (started == null || !import.meta.client) return;
    const update = () => {
      seconds.value = Math.max(0, Math.round((Date.now() - started) / 1000));
    };
    update();
    const timer = window.setInterval(update, 1000);
    cleanup(() => window.clearInterval(timer));
  },
  { immediate: true }
);
</script>
<template>
  <div class="grid gap-2 rounded-xl bg-white/5 p-4">
    <h3 role="status" class="flex items-center gap-2 font-semibold">
      <LoaderCircle
        v-if="job.active"
        class="motion-safe:animate-spin"
        aria-hidden="true"
        :size="17"
      />{{
        job.profile === 'STAGED_FHD_AREA' && job.phase === 'ENHANCE'
          ? 'RIFE로 동작 보간 · 원본 사진에 합성 중'
          : stage[job.phase] || '준비 중'
      }}
    </h3>
    <p class="flex flex-wrap items-center gap-x-2 text-[13px]">
      <span class="text-xs text-system-blue-contrast">{{
        job.active ? '실행 모델' : complete ? '사용한 모델' : '요청한 모델'
      }}</span>
      <strong>{{ profiles[job.profile].name }} · GPU</strong>
    </p>
    <p class="text-[13px] leading-relaxed break-keep text-zinc-300">
      <template v-if="job.profile === 'STAGED_FHD_AREA'">
        1080×612 · 확대 없이 합성 ·
      </template>
      <template v-else-if="job.areaTop != null"
        >부분 동작 · 848×480 ·
      </template>
      {{ job.finished }} / {{ job.cuts.length }}컷 완료
    </p>
    <p
      v-if="job.enhancementRequested && job.finished"
      class="text-[13px] leading-relaxed break-keep text-zinc-300"
    >
      RIFE 4.25<template v-if="job.profile !== 'STAGED_FHD_AREA'">
        · Real-ESRGAN x2plus</template
      >
      적용 {{ job.enhanced ?? 0 }}컷
      <span
        v-if="job.finished > (job.enhanced ?? 0)"
        class="block text-amber-100"
      >
        후처리를 마치지 못한 {{ job.finished - (job.enhanced ?? 0) }}컷은 기본
        보간으로 저장했어요.
      </span>
    </p>
    <p
      v-if="job.stabilizationRequested && job.finished"
      class="text-[13px] leading-relaxed break-keep text-zinc-300"
    >
      배경 흔들림 보정 {{ stabilized }}컷
      <span v-if="stabilized < job.finished" class="block">
        배경을 추적하기 어렵거나 후처리를 건너뛴 컷은 그대로 뒀어요.
      </span>
    </p>
    <template v-if="job.active">
      <p
        v-if="
          job.finished < job.cuts.length &&
          !['ASSEMBLE', 'STOPPING'].includes(job.phase)
        "
        class="text-[13px] text-zinc-300"
      >
        {{ job.cuts[job.finished] + 1 }}번 컷 처리 중
      </p>
      <GenerationTime
        v-if="ongoingEstimate"
        :estimate="ongoingEstimate"
        :elapsed="seconds"
      />
      <p v-else class="text-xs text-system-blue-contrast tabular-nums">
        {{ duration(seconds) }} 경과
      </p>
    </template>
    <p
      v-else-if="job.elapsedMillis != null"
      class="text-[13px] text-system-blue-contrast tabular-nums"
    >
      총 소요 시간 {{ elapsedTime(job.elapsedMillis, true) }}
    </p>
    <details
      v-if="job.shotTimes?.length"
      class="text-[13px] leading-relaxed break-keep text-zinc-300"
    >
      <summary class="cursor-pointer text-zinc-200">컷별 처리 시간</summary>
      <ul class="mt-1.5 grid gap-1.5 tabular-nums">
        <li v-for="shot in job.shotTimes" :key="shot.index">
          {{ shot.index + 1 }}번 컷 · 동작 생성
          {{ elapsedTime(shot.generationMillis) }} ·
          {{ shot.enhanced ? 'AI 후처리' : '기본 보간' }}
          {{ elapsedTime(shot.finishingMillis) }}
          <span v-if="shot.stabilized"> · 배경 보정</span>
        </li>
      </ul>
      <p v-if="complete" class="mt-2">
        총 시간은 준비와 영상 합성까지 포함해요. MP4 다운로드 시간은 별도예요.
      </p>
    </details>
  </div>
</template>
