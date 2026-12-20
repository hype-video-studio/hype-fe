<script setup lang="ts">
import {
  computed,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch
} from 'vue';
import {
  LoaderCircle,
  ExternalLink,
  RotateCw,
  TriangleAlert
} from '@lucide/vue';
import { studioEditorHref } from '#shared/studio';
import { useDeviceAI } from '~/composables/useDeviceAI';
import { useWorkspaceAccess } from '~/composables/useWorkspaceAccess';
import {
  capacityHint,
  suggestWan,
  defaultEnhancement,
  duration,
  elapsedTime,
  motionTop,
  type MotionFrame,
  errors,
  installedWanModels,
  isWanHd,
  fullFrameProfiles,
  motions,
  manualMotion,
  motionText,
  profiles,
  stage,
  type NativeMenu,
  type NativeTask,
  type WanProfile
} from '~/utils/device/wan';
import DeviceMotionFrame from './DeviceMotionFrame.vue';
import DeviceMemory from './DeviceMemory.vue';
import GenerationTime from '~/components/editor/GenerationTime.vue';
import { wanEstimate } from '~/utils/generation-time';
import { memoryCheck, memoryReference } from '~/utils/device/wanMemory';

const { screening } = useWorkspaceAccess();
const props = defineProps<{
  endpoint: string;
  actions?: HTMLElement;
  revision: string;
  photoSource: (index: number) => string;
}>();
const emit = defineEmits<{
  busy: [boolean];
  top: [];
  status: [NativeTask | null];
}>();
const endpoint = props.endpoint + '/wan';
const ai = useDeviceAI();
const controller = new AbortController();
const { signal } = controller;
const menu = shallowRef<NativeMenu>();
const profile = ref<WanProfile>();
const job = shallowRef<NativeTask | null>();
const picked = ref<number[]>([]);
const motion = ref(0);
const prompt = ref('');
const separate = ref(false);
const prompts = ref<Record<number, string>>({});
const choices = ref<Record<number, number>>({});
function shotInstruction(index: number) {
  return motionText(
    choices.value[index] ?? manualMotion,
    framing.value,
    prompts.value[index]
  );
}
const selectedCuts = computed(
  () => menu.value?.cuts.filter((c) => picked.value.includes(c.index)) ?? []
);
const directions = computed(() =>
  separate.value
    ? selectedCuts.value.map((c) => ({
        index: c.index,
        motion: shotInstruction(c.index)
      }))
    : undefined
);
const error = ref('');
const changed = ref(false);
const reading = ref(false);
const posting = ref(false);
const seconds = ref(0);
const visible = ref(false);
const machine = computed(() => menu.value?.machine);
const installed = computed(() => installedWanModels(machine.value));
const enhancementChoice = ref<boolean>();
const framing = ref<MotionFrame>('full');
const position = ref(50);
const stabilized = computed(
  () => job.value?.shotTimes?.filter((shot) => shot.stabilized).length ?? 0
);
const enhance = computed({
  get: () =>
    !!machine.value?.enhancement &&
    (enhancementChoice.value ?? defaultEnhancement(ai.settings.value.mode)),
  set: (value: boolean) => {
    enhancementChoice.value = value;
  }
});
const canFrame = computed(() => enhance.value && !!machine.value?.cameraLock);
const areaAvailable = computed(
  () =>
    canFrame.value &&
    !!machine.value?.motionArea &&
    (profile.value === 'STAGED' || profile.value === 'CINEMA')
);
const onlyCut = computed(() =>
  picked.value.length === 1 ? picked.value[0] : undefined
);
const areaActive = computed(
  () => framing.value === 'area' && areaAvailable.value && onlyCut.value != null
);
const fullWidth = ref(false);
const canUseFullWidth = computed(
  () =>
    areaActive.value && !!machine.value?.profiles.includes('STAGED_FHD_AREA')
);
// A resource recheck must never silently switch the shot to lower resolution.
const useFullWidth = computed(() => areaActive.value && fullWidth.value);
const requestedProfile = computed(() =>
  useFullWidth.value ? 'STAGED_FHD_AREA' : profile.value
);
const runnable = computed(
  () =>
    !!requestedProfile.value &&
    !!machine.value?.profiles.includes(requestedProfile.value)
);
const estimate = computed(() => {
  if (!runnable.value || !selectedCuts.value.length) return undefined;
  return wanEstimate(
    requestedProfile.value,
    selectedCuts.value.map((cut) => cut.seconds),
    enhance.value,
    job.value ?? undefined
  );
});
const ongoingEstimate = computed(() => {
  const run = job.value;
  if (!run?.active || run.phase === 'STOPPING') return undefined;
  const lengths = run.cuts.map(
    (index) => menu.value?.cuts.find((cut) => cut.index === index)?.seconds ?? 5
  );
  return wanEstimate(
    run.profile,
    lengths,
    !!run.enhancementRequested,
    run,
    true
  );
});
const memoryGuide = computed(() => {
  const device = machine.value;
  if (!device) return undefined;
  const id = memoryReference(device, requestedProfile.value);
  return id && memoryCheck(device, id);
});
const fullWidthNeeds = computed(
  () =>
    machine.value &&
    memoryCheck(machine.value, 'STAGED_FHD_AREA')?.issues.join(' · ')
);
watch([areaActive, profile, onlyCut], () => {
  fullWidth.value = false;
});
const comparison = computed(() => {
  if (useFullWidth.value && screening?.fullWidth)
    return { id: 'width', label: '가로 1080픽셀 비교' };
  if (areaActive.value) return { id: 'area', label: '부분 동작 비교' };
  if (profile.value && isWanHd(profile.value))
    return { id: 'frames', label: '29장·45장 비교' };
  return { id: 'sampling', label: '480p·720p 비교' };
});
watch(
  [canFrame, areaAvailable, onlyCut],
  ([ready, canUseArea, cut], [, , previousCut]) => {
    if (
      !ready ||
      (framing.value === 'area' && (!canUseArea || cut !== previousCut))
    )
      framing.value = 'full';
    if (cut !== previousCut) position.value = 50;
  }
);
const disabled = computed(
  () => ai.settings.value.cpuOnly || ai.settings.value.mode === 'off'
);
const complete = computed(() =>
  ['PARTIAL', 'COMPLETE'].includes(job.value?.phase ?? '')
);
const suggestion = computed(() =>
  suggestWan(machine.value, ai.settings.value.mode)
);
const valid = computed(
  () =>
    !!profile.value &&
    runnable.value &&
    picked.value.length > 0 &&
    (directions.value
      ? directions.value.length === picked.value.length &&
        directions.value.every(
          (d) => d.motion.length > 0 && d.motion.length <= 400
        )
      : !!instruction.value) &&
    !disabled.value &&
    !reading.value &&
    !posting.value &&
    !job.value?.active &&
    menu.value?.revision === props.revision &&
    !ai.busy.value
);
const instruction = computed(() =>
  motionText(motion.value, framing.value, prompt.value)
);
const blue =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1972cf] px-2 font-semibold text-white hover:bg-[#155faa] disabled:cursor-default disabled:bg-white/10 disabled:text-zinc-400';
const field =
  'min-h-10 min-w-0 rounded-lg border border-white/15 bg-[#282830] px-2 text-sm text-white';
const note = 'text-[13px] leading-relaxed break-keep text-zinc-300';
let poll: ReturnType<typeof setTimeout> | undefined;
let tick: ReturnType<typeof setInterval> | undefined;
function clock() {
  seconds.value = job.value
    ? Math.max(0, Math.round((Date.now() - job.value.started) / 1000))
    : 0;
}
function track(next: NativeTask | null) {
  clearTimeout(poll);
  job.value = next;
  if (!signal.aborted) emit('status', next);
  clock();
  if (next?.active && !signal.aborted) poll = setTimeout(check, 2000);
}
async function send<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(endpoint + path, {
    method: body ? 'POST' : 'GET',
    mode: 'same-origin',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal,
    headers: body
      ? {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': menu.value?.csrf ?? ''
        }
      : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  if (!response.ok) throw response.status;
  return await response.json();
}
async function check() {
  if (signal.aborted || posting.value) return;
  try {
    const data = await send<{ latest: NativeTask | null }>('/status');
    if (posting.value || signal.aborted) return;
    if (!data.latest)
      error.value = '이전 실행이 끝났어요. 내 작업에서 결과를 확인해 주세요.';
    track(data.latest);
  } catch {
    if (!signal.aborted)
      error.value = '실행 상태를 확인하지 못했어요. 새로 확인해 주세요.';
  }
}
async function load(fresh = false) {
  if (reading.value || posting.value) return;
  error.value = '';
  changed.value = false;
  clearTimeout(poll);
  reading.value = true;
  try {
    await ai.init();
    if (disabled.value) return;
    const data = await send<NativeMenu>('');
    const preserve = !visible.value && menu.value?.revision === data.revision;
    menu.value = data;
    const cuts = data.cuts.filter((c) => c.available).map((c) => c.index);
    if (
      !preserve ||
      !profile.value ||
      !data.machine.installedProfiles?.includes(profile.value)
    ) {
      fullWidth.value = false;
      profile.value = suggestion.value;
    }
    picked.value = preserve
      ? picked.value.filter((id) => cuts.includes(id))
      : cuts.slice(0, 1);
    visible.value = !!data.latest?.active || (!fresh && !!data.latest);
    track(data.latest);
    if (data.revision !== props.revision)
      error.value = '대본이 바뀌었어요. 편집기를 다시 열어 주세요.';
  } catch {
    error.value =
      '이 PC의 실행 상태를 확인할 수 없어요. 저장한 대본과 사진을 확인해 주세요.';
  } finally {
    reading.value = false;
    emit('top');
  }
}
async function act(cancel = false) {
  if (
    !menu.value ||
    posting.value ||
    (cancel ? !job.value?.active : !valid.value)
  )
    return;
  clearTimeout(poll);
  error.value = '';
  changed.value = false;
  posting.value = true;
  let recheck = false;
  try {
    const result = cancel
      ? await send<NativeTask>('/' + job.value?.id + '/cancel', {})
      : await send<NativeTask>('', {
          requestId: crypto.randomUUID(),
          revision: props.revision,
          profile: requestedProfile.value,
          cuts: [...picked.value].sort((a, b) => a - b),
          motion: directions.value ? undefined : instruction.value,
          directions: directions.value,
          enhance: enhance.value,
          stabilize: canFrame.value && framing.value === 'steady',
          areaTop: areaActive.value ? motionTop(position.value) : undefined
        });
    visible.value = true;
    track(result);
  } catch (status) {
    if (!cancel && status === 412) {
      // A competing app can claim memory after the initial check. Refresh
      // the information only. Never re-submit the generation automatically.
      recheck = true;
      return;
    }
    error.value =
      status === 429
        ? '이 PC가 다른 영상을 만들고 있어요. 작업을 마치면 다시 시도해 주세요.'
        : status === 409
          ? '대본이나 실행 상태가 변경됐어요. 새로 확인해 주세요.'
          : '응답을 받지 못했어요. 새로 확인하면 진행 중인 작업을 찾을 수 있어요.';
  } finally {
    posting.value = false;
    if (recheck && !signal.aborted) {
      await load(true);
      changed.value = true;
    }
    emit('top');
  }
}
watch(posting, (isBusy) => emit('busy', isBusy));
onMounted(() => {
  void load();
  tick = setInterval(() => {
    if (job.value?.active) clock();
  }, 1000);
});
onBeforeUnmount(() => {
  clearTimeout(poll);
  clearInterval(tick);
  controller.abort();
});
</script>
<template>
  <div class="grid min-w-0 gap-3">
    <p v-if="disabled" :class="note">
      Wan으로 동작을 만들려면 NVIDIA GPU가 필요해요. ‘내 PC AI 모델’에서 로컬
      AI를 켜고 ‘CPU만 사용’을 해제해 주세요.
    </p>
    <p
      v-else-if="reading && (!menu || visible)"
      role="status"
      class="flex items-center gap-2 py-4 text-zinc-300"
    >
      <LoaderCircle
        :size="18"
        aria-hidden="true"
        class="motion-safe:animate-spin"
      />이 PC의 그래픽카드와 여유 메모리 확인 중
    </p>
    <template v-else-if="error">
      <p class="text-[13px] text-amber-200" role="alert">{{ error }}</p>
      <button type="button" class="min-h-10 text-[#9acfff]" @click="load(true)">
        실행 상태 새로 확인
      </button>
    </template>
    <template v-else-if="visible && job">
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
          <span class="text-xs text-[#9dd1ff]">{{
            job.active ? '실행 모델' : complete ? '사용한 모델' : '요청한 모델'
          }}</span>
          <strong>{{ profiles[job.profile].name }} · GPU</strong>
        </p>
        <p :class="note">
          <template v-if="job.profile === 'STAGED_FHD_AREA'">
            1080×612 · 확대 없이 합성 ·
          </template>
          <template v-else-if="job.areaTop != null"
            >부분 동작 · 848×480 ·
          </template>
          {{ job.finished }} / {{ job.cuts.length }}컷 완료
        </p>
        <p v-if="job.enhancementRequested && job.finished" :class="note">
          RIFE 4.25<template v-if="job.profile !== 'STAGED_FHD_AREA'">
            · Real-ESRGAN x2plus</template
          >
          적용 {{ job.enhanced ?? 0 }}컷
          <span
            v-if="job.finished > (job.enhanced ?? 0)"
            class="block text-amber-100"
          >
            후처리를 마치지 못한 {{ job.finished - (job.enhanced ?? 0) }}컷은
            기본 보간으로 저장했어요.
          </span>
        </p>
        <p v-if="job.stabilizationRequested && job.finished" :class="note">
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
          <p v-else class="text-xs text-blue-200 tabular-nums">
            {{ duration(seconds) }} 경과
          </p>
        </template>
        <p
          v-else-if="job.elapsedMillis != null"
          class="text-[13px] text-blue-200 tabular-nums"
        >
          총 소요 시간 {{ elapsedTime(job.elapsedMillis, true) }}
        </p>
        <details v-if="job.shotTimes?.length" :class="note">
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
            총 시간은 준비와 영상 합성까지 포함해요. MP4 다운로드 시간은
            별도예요.
          </p>
        </details>
      </div>
      <template v-if="job.active">
        <p :class="note">
          창을 닫아도 이 PC에서 계속 만들어요. 중지하면 완성된 컷만 새 영상에
          반영해요.
        </p>
        <button
          v-if="!['ASSEMBLE', 'STOPPING'].includes(job.phase)"
          type="button"
          :disabled="posting"
          class="min-h-10 rounded-xl border border-white/20 font-medium text-rose-200"
          @click="act(true)"
        >
          {{ posting ? '중지 요청 중' : '로컬 생성 중지' }}
        </button>
      </template>
      <template v-else>
        <slot
          v-if="complete"
          name="result"
          :id="job.id"
          :index="job.cuts[0] ?? 0"
        />
        <a
          v-if="complete"
          :href="studioEditorHref(job.id)"
          target="_blank"
          rel="noopener noreferrer"
          :class="blue"
          >새 영상 열기 <ExternalLink :size="16" aria-hidden="true"
        /></a>
        <p v-else :class="note">
          원본은 그대로예요.
          <span v-if="job.phase !== 'CANCELLED'"
            >메모리와 실행기 설치를 확인하거나 빠른 입체 효과를 사용해
            보세요.</span
          >
        </p>
        <button
          type="button"
          class="min-h-10 text-[#9acfff]"
          @click="load(true)"
        >
          다른 동작 만들기
        </button>
      </template>
    </template>
    <template v-else-if="machine && menu">
      <p v-if="changed" class="text-[13px] text-amber-200" role="alert">
        시작 직전에 실행 조건이 바뀌었어요. 다시 시도하기 전에 메모리와 모델
        설정을 확인해 주세요.
      </p>
      <DeviceMemory
        v-if="memoryGuide"
        :machine="machine"
        :profile="requestedProfile"
        :pending="reading || posting"
        @refresh="load(true)"
      />
      <div
        v-else
        class="flex items-start justify-between gap-2 rounded-xl bg-white/5 p-3"
      >
        <div class="grid min-w-0 gap-1">
          <h3 class="font-semibold wrap-anywhere">
            {{ machine.gpu || '호환 GPU 확인 필요' }}
          </h3>
          <p v-if="machine.memory" class="text-xs leading-5 text-zinc-300">
            VRAM {{ (machine.free / 1024).toFixed(1) }} /
            {{ (machine.memory / 1024).toFixed(1) }}GB 여유 · RAM
            {{ (machine.available / 1024).toFixed(1) }}GB 여유
          </p>
        </div>
        <button
          type="button"
          aria-label="GPU 다시 확인"
          class="grid size-9 shrink-0 place-items-center text-[#9acfff]"
          @click="load(true)"
        >
          <RotateCw :size="16" aria-hidden="true" />
        </button>
      </div>
      <nav
        v-if="screening"
        aria-label="로컬 영상 예시"
        class="-my-1 flex flex-wrap items-center gap-x-5 text-xs font-medium text-[#9dd1ff]"
      >
        <a
          class="inline-flex min-h-8 items-center gap-1 hover:underline"
          :href="screening.reel"
          target="_blank"
          rel="noopener"
          >15초 FHD 편집본 <ExternalLink :size="13" aria-hidden="true" />
          <span class="sr-only">새 창</span>
        </a>
        <a
          class="inline-flex min-h-8 items-center gap-1 hover:underline"
          :href="screening.studio + '#' + comparison.id"
          target="_blank"
          rel="noopener"
          >{{ comparison.label }} <ExternalLink :size="13" aria-hidden="true" />
          <span class="sr-only">새 창</span>
        </a>
      </nav>
      <div v-if="machine.problem" :class="note">
        <p v-if="installed.length" class="mb-2 text-zinc-100">
          <span class="mr-1 text-xs text-[#9dd1ff]">설치된 모델</span>
          <strong
            v-for="(name, index) in installed"
            :key="name"
            class="inline-block"
          >
            {{ name }}{{ index < installed.length - 1 ? ',\u00a0' : '' }}
          </strong>
        </p>
        <strong
          v-if="!memoryGuide && capacityHint(machine)"
          class="block text-balance text-zinc-100"
          >{{ capacityHint(machine) }}</strong
        >
        <template
          v-if="!memoryGuide || !['BUSY', 'HARDWARE'].includes(machine.problem)"
        >
          {{ errors[machine.problem] || errors.UNAVAILABLE }}
        </template>
        <template
          v-if="
            machine.problem === 'BUSY' ||
            (memoryGuide && machine.problem === 'HARDWARE')
          "
        >
          지금은 Wan을 실행할 수 없어요. 바로 만들려면 ‘빠른 입체 효과’를 선택해
          주세요.
        </template>
      </div>
      <template v-else-if="profile">
        <div class="grid gap-1">
          <label class="grid gap-1.5 text-[13px]"
            >사용할 영상 모델
            <select v-model="profile" :class="field">
              <option
                v-if="!machine.profiles.includes(profile)"
                :value="profile"
                disabled
              >
                {{ profiles[profile].name }} · 현재 사용 불가
              </option>
              <option
                v-for="p in fullFrameProfiles(machine.profiles)"
                :key="p"
                :value="p"
              >
                {{ profiles[p].name }}{{ p === suggestion ? ' · 추천' : '' }}
              </option>
            </select>
          </label>
          <p
            v-if="
              !runnable &&
              profile === 'STAGED' &&
              !useFullWidth &&
              machine.profiles.includes('CINEMA')
            "
            role="status"
            class="text-[13px] text-[#b0daff]"
          >
            이제 Wan 2.2 전체 모델을 한 번에 실행할 수 있어요. 목록에서 단계별
            표시가 없는 Wan 2.2를 선택해 주세요.
          </p>
          <p
            v-else-if="!runnable"
            role="status"
            class="text-[13px] text-amber-200"
          >
            선택한 모드는 지금 실행할 수 없어요.
            {{
              useFullWidth && machine.profiles.includes(profile)
                ? '가로 1080픽셀 직접 생성을 끄거나'
                : '다른 모델을 선택하거나'
            }}
            여유 메모리를 다시 확인해 주세요.
          </p>
          <p class="text-xs text-zinc-300">
            {{
              useFullWidth
                ? profiles.STAGED_FHD_AREA.detail
                : areaActive
                  ? profile === 'STAGED'
                    ? '848×480 · 65프레임'
                    : '848×480 · 81프레임'
                  : profiles[profile].detail
            }}
            생성
            <span v-if="useFullWidth" class="inline-block text-sky-200">
              → 1080×1920 FHD에 합성
            </span>
            <span v-else-if="enhance" class="inline-block text-sky-200">
              → 1080×1920 FHD로 보정
            </span>
            <span v-else class="inline-block">→ 720×1280 HD로 보간</span>
          </p>
          <p
            v-if="useFullWidth"
            role="status"
            class="rounded-lg bg-amber-300/10 p-2.5 text-xs leading-5 break-keep text-amber-100"
          >
            Wan 2.2를 단계별로 실행해요. GPU 메모리를 거의 다 써서 다른 앱이
            느려질 수 있어요.
          </p>
          <p
            v-else-if="profile === 'STAGED_HD'"
            class="rounded-lg bg-amber-300/10 p-2.5 text-xs leading-5 break-keep text-amber-100"
          >
            작은 무늬를 보여 주는 2~3초 컷에 추천해요. 긴 컷은 동작이 느려질 수
            있어요.
          </p>
          <p
            v-else-if="profile === 'STAGED_HD_45'"
            class="rounded-lg bg-amber-300/10 p-2.5 text-xs leading-5 break-keep text-amber-100"
          >
            걸음처럼 동작이 이어지는 3초 컷에 추천해요. 29장과 같은 모델을 써요.
            다른 앱이 느려질 수 있어요.
          </p>
          <p
            v-else-if="profile === 'STAGED'"
            role="status"
            class="rounded-lg bg-amber-300/10 p-2.5 text-xs leading-5 break-keep text-amber-100"
          >
            모델을 나눠서 실행해요. 다른 앱이 느려질 수 있어 처음엔 한 컷을
            추천해요.
          </p>
          <p v-else-if="machine.profiles.includes('STAGED')" :class="note">
            발걸음처럼 이어지는 동작에는 Wan 2.2 단계별 모드를 추천해요.
          </p>
          <p
            v-else-if="
              !memoryGuide &&
              machine.installedProfiles?.includes('STAGED') &&
              !machine.profiles.includes('CINEMA')
            "
            :class="note"
          >
            Wan 2.2 단계별 모드는 여유 VRAM과 RAM이 각각 5.9GB 이상 필요해요.
            다른 작업을 마친 후 GPU를 다시 확인해 주세요.
          </p>
        </div>
        <label
          v-if="machine.enhancement"
          class="flex min-w-0 cursor-pointer items-start gap-2.5 rounded-xl bg-white/5 p-3"
        >
          <input
            v-model="enhance"
            type="checkbox"
            class="mt-0.5 size-4 shrink-0 accent-[#1e75c7]"
          />
          <span class="grid min-w-0 gap-1 text-[13px] leading-5 break-keep">
            <strong>{{
              useFullWidth
                ? 'AI 동작 보간과 사진 합성'
                : 'AI 동작 보간과 선명도 보정'
            }}</strong>
            <span class="text-xs leading-5 text-zinc-300">
              <template v-if="useFullWidth">
                RIFE 4.25로 중간 프레임을 만들고 선택한 부분을 원본 크기로
                합성해요.
              </template>
              <template v-else-if="isWanHd(profile)">
                Real-ESRGAN x2plus로 원본을 확대하고 RIFE 4.25로 중간 프레임을
                만들어요.
              </template>
              <template v-else>
                RIFE 4.25로 중간 프레임을 만들고 Real-ESRGAN x2plus로 확대해요.
              </template>
              FHD 원본과 편집용 HD 사본을 함께 저장해요.
              <template v-if="!useFullWidth"
                >컷마다 몇 분 더 걸릴 수 있어요.</template
              >
            </span>
          </span>
        </label>
        <p v-else :class="note">
          AI 보정을 사용하려면 ‘내 PC AI 모델 → 모델 설치 및 저장공간 → AI 영상
          후처리’에서 RIFE와 Real-ESRGAN을 확인해 주세요. 호환되는 Windows 영상
          실행기가 필요해요.
        </p>
        <fieldset class="min-w-0">
          <legend class="mb-2 text-[13px] font-semibold">
            동작을 생성할 컷 · {{ picked.length }}개
          </legend>
          <div class="grid grid-cols-4 gap-2">
            <label
              v-for="cut in menu.cuts"
              :key="cut.index"
              class="relative flex min-w-0 cursor-pointer flex-col gap-1"
            >
              <img
                :src="photoSource(cut.index)"
                alt=""
                class="h-20 w-full rounded-lg border-2 object-cover sm:h-24"
                :class="
                  picked.includes(cut.index)
                    ? 'border-[#76bcff]'
                    : 'border-transparent opacity-55'
                "
              />
              <input
                v-model="picked"
                type="checkbox"
                :value="cut.index"
                :disabled="!cut.available"
                class="absolute top-1.5 left-1.5 size-4 accent-[#1e75c7]"
                :aria-label="cut.index + 1 + '번 컷 ' + cut.title"
              />
              <span class="truncate text-center text-xs text-zinc-300">{{
                cut.available ? cut.title : '사진 필요'
              }}</span>
            </label>
          </div>
        </fieldset>
        <DeviceMotionFrame
          v-if="canFrame"
          v-model="framing"
          v-model:position="position"
          :area-available="areaAvailable"
          :source="onlyCut == null ? undefined : photoSource(onlyCut)"
        />
        <label
          v-if="canUseFullWidth || useFullWidth"
          class="flex cursor-pointer items-start gap-2 rounded-lg border border-sky-300/25 bg-sky-300/5 p-3 text-[13px]"
        >
          <input
            v-model="fullWidth"
            type="checkbox"
            aria-label="가로 1080픽셀로 직접 생성"
            class="mt-0.5 size-4 shrink-0 accent-[#1e75c7]"
          />
          <span class="grid gap-1 break-keep">
            <strong class="text-sky-200">가로 1080픽셀로 직접 생성</strong>
            <span class="text-xs leading-5 text-zinc-300">
              밝은 영역 1080×612를 확대 없이 합성해요. 2~3초 컷에 추천해요. 한
              컷에 약 24~31분이 걸렸어요.
            </span>
          </span>
        </label>
        <p
          v-else-if="
            areaActive && machine.installedProfiles?.includes('STAGED_FHD_AREA')
          "
          :class="note"
        >
          <template v-if="fullWidthNeeds">
            가로 1080픽셀로 직접 생성 · {{ fullWidthNeeds }}.
          </template>
          <template v-else>
            가로 1080픽셀로 직접 생성하려면 여유 VRAM 약 6.9GB와 여유 RAM 약
            6.5GB가 필요해요.
          </template>
          지금은 848×480에서 확대해요.
        </p>
        <label
          v-if="picked.length > 1 || separate"
          class="flex min-h-9 cursor-pointer items-center gap-2 text-[13px] font-semibold"
        >
          <input
            type="checkbox"
            v-model="separate"
            class="size-4 shrink-0 accent-[#1e75c7]"
          />
          컷마다 동작 따로 입력
        </label>
        <div v-if="separate" class="grid min-w-0 gap-3">
          <p :class="note">
            사진마다 동작을 고르거나 직접 적어 주세요. 직접 쓸 때는 고정할
            배경과 움직일 대상을 영어로 설명해 보세요.
          </p>
          <div
            v-for="c in selectedCuts"
            :key="c.index"
            class="grid min-w-0 gap-1.5 text-[13px]"
          >
            <span class="truncate"
              >{{ c.index + 1 }}번 · {{ c.title }}
              <span class="text-xs text-zinc-300">{{ c.seconds }}초</span></span
            >
            <span class="grid min-w-0 grid-cols-[52px_1fr] items-start gap-2">
              <img
                :src="photoSource(c.index)"
                alt=""
                class="aspect-[9/16] w-full rounded-lg object-cover"
              />
              <span class="grid min-w-0 gap-1.5">
                <select
                  :value="choices[c.index] ?? manualMotion"
                  :aria-label="c.index + 1 + '번 컷 원하는 동작'"
                  :class="field"
                  @change="
                    choices[c.index] = Number(
                      ($event.target as HTMLSelectElement).value
                    )
                  "
                >
                  <option v-for="(m, i) in motions" :key="m.name" :value="i">
                    {{ m.name }}
                  </option>
                </select>
                <textarea
                  v-if="(choices[c.index] ?? manualMotion) === manualMotion"
                  v-model="prompts[c.index]"
                  maxlength="400"
                  rows="4"
                  :aria-label="c.index + 1 + '번 컷 동작 지시문'"
                  :class="field"
                  class="min-h-24 w-full py-2"
                  placeholder="사진 속 움직임을 구체적으로 적어 주세요."
                />
                <span v-else class="text-xs leading-relaxed text-zinc-300">{{
                  shotInstruction(c.index)
                }}</span>
              </span>
            </span>
          </div>
          <p
            v-if="!selectedCuts.length || directions?.some((d) => !d.motion)"
            class="text-xs text-zinc-300"
            role="status"
          >
            {{
              selectedCuts.length
                ? '선택한 컷마다 동작을 고르거나 지시문을 채워 주세요.'
                : '위에서 동작을 생성할 컷을 선택해 주세요.'
            }}
          </p>
        </div>
        <template v-else>
          <label class="grid gap-1.5 text-[13px]"
            >원하는 동작
            <select v-model="motion" :class="field">
              <option v-for="(m, i) in motions" :key="m.name" :value="i">
                {{ m.name }}
              </option>
            </select>
          </label>
          <label v-if="motion === manualMotion" class="grid gap-1.5 text-[13px]"
            >동작 지시문 · 영어 권장
            <span :class="note">
              고정할 풍경과 위치를 먼저 쓰고, 움직일 대상과 방향을 적어 주세요.
            </span>
            <textarea
              v-model="prompt"
              maxlength="400"
              :class="field"
              class="min-h-20 py-2"
              placeholder="A red lighthouse stands on the right. Two tourists slowly climb the steps below."
            />
          </label>
          <p v-else class="text-xs leading-relaxed text-zinc-300">
            {{ instruction }}
          </p>
        </template>
        <p
          class="flex items-start gap-2 text-xs leading-relaxed break-keep text-amber-100"
        >
          <TriangleAlert
            class="mt-0.5 shrink-0"
            :size="15"
            aria-hidden="true"
          />
          <span>
            얼굴과 글자가 달라질 수 있어요. 선택한 컷만 움직이는 새 작업으로
            저장해요.
          </span>
        </p>
        <Teleport v-if="actions" :to="actions">
          <GenerationTime v-if="estimate" :estimate="estimate" class="mb-2" />
          <button
            type="button"
            :class="blue"
            :disabled="!valid"
            :aria-busy="posting"
            @click="act()"
          >
            <LoaderCircle
              v-if="posting"
              :size="16"
              aria-hidden="true"
              class="motion-safe:animate-spin"
            />{{
              posting ? '실행 준비 중' : picked.length + '컷 동작 생성 · 무료'
            }}
          </button>
        </Teleport>
      </template>
    </template>
  </div>
</template>
