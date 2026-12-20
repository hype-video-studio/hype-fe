<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import {
  ArrowLeft,
  ExternalLink,
  LoaderCircle,
  CheckCircle2
} from '@lucide/vue';
import { studioEditorHref } from '#shared/studio';
import { useExternalVideo } from '~/composables/useExternalVideo';
import {
  locked,
  nextVideoOperation,
  usd,
  usableKey,
  videoEndpoint,
  type VideoJob
} from '~/utils/external-video';
import VideoCutList from './VideoCutList.vue';

const props = defineProps<{
  endpoint: string;
  revision: string;
  photoSource: (index: number) => string;
}>();
const emit = defineEmits<{ busy: [boolean]; top: [] }>();
const {
  load,
  pause,
  run,
  selected,
  selectedCuts,
  prompts,
  invalidCut,
  tier,
  rate,
  price,
  key,
  agreed,
  abandon,
  activity,
  canStart,
  pending,
  quote,
  latest,
  loading,
  running,
  message
} = useExternalVideo(props.endpoint, props.revision);
const confirm = ref(false);
const newRequest = ref(false);
const previous = computed(() =>
  latest.value && !pending.value && !newRequest.value ? latest.value : null
);
const unavailable = computed(() => {
  const q = quote.value;
  if (!q) return '';
  if (q.unavailable === 'MISSING_PHOTO')
    return '사진이 없는 컷이 있어요. 대본에서 사진을 모두 선택해 주세요.';
  if (q.unavailable === 'CHECK_LENGTH')
    return '컷 사이에 빈 구간이 없는 30초 대본을 사용해 주세요.';
  if (q.unavailable)
    return '사진으로 구성한 대본에서 외부 모델을 사용할 수 있어요.';
  if (q.scriptRevision !== props.revision)
    return '저장된 대본이 바뀌었어요. 편집기를 새로 열고 다시 선택해 주세요.';
  return '';
});
const currentModel = computed(() =>
  quote.value?.models.find((item) => item.id === latest.value?.model)
);
const currentRate = computed(
  () =>
    currentModel.value?.usdMillisPerSecond ||
    (latest.value
      ? latest.value.usdMillis /
        latest.value.cuts.reduce((s, c) => s + c.billableSeconds, 0)
      : 0)
);
const operation = computed(() =>
  pending.value ? nextVideoOperation(pending.value) : 'send'
);
const remaining = computed(
  () =>
    pending.value?.cuts.slice(
      pending.value.finished + (operation.value === 'poll' ? 1 : 0)
    ) ?? []
);
const remainingPrice = computed(() =>
  remaining.value.reduce(
    (sum, c) => sum + c.billableSeconds * currentRate.value,
    0
  )
);
const showKey = computed(() =>
  pending.value
    ? ['poll', 'send'].includes(operation.value)
    : confirm.value && !previous.value && !unavailable.value
);
const amount = computed(() =>
  pending.value ? remainingPrice.value : price.value
);
const primary =
  'inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1972cf] px-3 py-2 font-semibold text-white hover:bg-[#155faa] disabled:cursor-default disabled:bg-white/10 disabled:text-zinc-400';
const secondary =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-[13px] font-medium hover:bg-white/5 disabled:cursor-default disabled:opacity-50';
const note = 'text-[13px] leading-relaxed break-keep text-zinc-300';
const statuses: Record<VideoJob['phase'], string> = {
  READY: '다음 컷을 보낼 수 있어요',
  SUBMITTING: '접수 여부를 확인하고 있어요',
  WAITING: '접수된 영상이 있어요',
  POLLING: '요청한 영상 확인 중',
  PARTIAL: '완성된 컷을 사용할 수 있어요',
  ASSEMBLE: '받은 영상 합치기',
  COMPOSING: '이 PC에서 영상 합치는 중',
  COMPLETE: '새 영상이 완성됐어요',
  FAILED: '생성이 중단됐어요',
  UNKNOWN: '접수 내역 확인이 필요해요',
  CLOSED: '이전 작업을 종료했어요'
};
const errors: Record<string, string> = {
  CHECK_KEY: 'fal 키가 거절됐어요. 계정과 키 권한을 확인해 주세요.',
  POLL_FAILED: '영상을 받지 못했어요. 같은 요청 번호로 다시 확인할 수 있어요.',
  REJECTED: '요청이 거절됐어요. fal 잔액과 입력 조건을 확인해 주세요.',
  RESULT_REJECTED:
    '제공자가 영상을 반환하지 않았어요. fal에서 처리 내역을 확인해 주세요.',
  RENDER_FAILED: '영상 합치기를 마치지 못했어요. 받은 컷은 보관 중이에요.'
};
function frozen(index: number) {
  return (
    videoEndpoint(props.endpoint) +
    '/jobs/' +
    pending.value?.id +
    '/photos/' +
    index
  );
}
async function restart() {
  newRequest.value = true;
  confirm.value = false;
  await load();
}
function advance() {
  if (price.value === 0 || invalidCut.value) return;
  confirm.value = true;
  emit('top');
}
function back() {
  confirm.value = false;
  key.value = '';
  agreed.value = false;
  emit('top');
}
watch(
  [tier, selected, prompts],
  () => {
    agreed.value = false;
  },
  { deep: true }
);
watch(running, (value) => {
  emit('busy', value);
  if (value) {
    confirm.value = false;
    newRequest.value = false;
  }
  emit('top');
});
watch([message, loading], () => emit('top'));
onMounted(load);
</script>

<template>
  <div class="grid min-w-0 gap-3" :aria-busy="loading">
    <p
      v-if="loading"
      role="status"
      class="flex items-center gap-2 py-5 text-zinc-300"
    >
      <LoaderCircle
        :size="17"
        class="animate-spin motion-reduce:animate-none"
        aria-hidden="true"
      />
      이 PC에서 작업 내역 확인 중
    </p>
    <template v-else-if="message">
      <p role="alert" :class="note">{{ message }}</p>
      <button type="button" :class="secondary" @click="load">
        진행 상태 새로 확인
      </button>
    </template>
    <template v-else-if="running">
      <p role="status" class="flex items-center gap-2 py-1 font-semibold">
        <LoaderCircle
          :size="18"
          aria-hidden="true"
          class="animate-spin motion-reduce:animate-none"
        />{{ activity }}
      </p>
      <template v-if="pending">
        <progress
          aria-label="받은 컷"
          class="h-2 w-full accent-blue-400"
          :value="pending.finished"
          :max="pending.cuts.length"
        />
        <div class="flex justify-between gap-2 text-[13px] text-zinc-300">
          <span>{{ pending.finished }} / {{ pending.cuts.length }}컷 받음</span
          ><span>예상 합계 {{ usd(pending.usdMillis) }}</span>
        </div>
        <p v-if="pending.ticket" class="text-xs break-all text-zinc-400">
          fal 요청 번호 {{ pending.ticket }}
        </p>
      </template>
      <p :class="note">
        창을 닫으면 다음 컷부터 전송을 멈춰요. 접수된 컷은 과금될 수 있고 이
        창을 다시 열면 진행 상황을 확인할 수 있어요.
      </p>
      <button type="button" :class="secondary" @click="pause">
        여기서 일시 정지
      </button>
    </template>
    <template v-else-if="previous">
      <div class="grid gap-2 rounded-xl bg-white/5 p-4">
        <h3 class="flex items-center gap-2 font-semibold">
          <CheckCircle2
            v-if="previous.phase === 'COMPLETE'"
            class="text-emerald-300"
            :size="19"
            aria-hidden="true"
          />{{ statuses[previous.phase] }}
        </h3>
        <p :class="note">
          {{ currentModel?.name ?? previous.model }} · {{ previous.finished }} /
          {{ previous.cuts.length }}컷 받음 · 요청 전 예상
          {{ usd(previous.usdMillis) }}
        </p>
        <p v-if="previous.ticket" class="text-xs break-all text-zinc-300">
          fal 요청 번호 {{ previous.ticket }}
        </p>
        <p
          v-if="previous.error && previous.phase === 'FAILED'"
          class="text-[13px] text-amber-200"
        >
          {{ errors[previous.error] }}
        </p>
      </div>
      <template v-if="previous.phase === 'COMPLETE'">
        <p :class="note">
          새 작업에 30초 영상으로 저장했어요. 원본과 편집 내역은 이 창에 남아
          있어요.
        </p>
        <slot
          name="result"
          :id="previous.id"
          :index="previous.cuts[0]?.index ?? 0"
        />
        <a
          :href="studioEditorHref(previous.id)"
          target="_blank"
          rel="noopener noreferrer"
          :class="primary"
          >새 영상 열기 <ExternalLink :size="16" aria-hidden="true"
        /></a>
      </template>
      <p v-else :class="note">
        접수된 컷의 실제 요금은 fal에서 확인해 주세요. 새로 생성하면 별도 요금이
        발생할 수 있어요.
      </p>
      <button type="button" :class="secondary" @click="restart">
        새 외부 생성 준비
      </button>
    </template>
    <template v-else>
      <template v-if="pending">
        <div role="status" class="grid gap-2 rounded-xl bg-white/5 p-3.5">
          <h3 class="font-semibold">{{ statuses[pending.phase] }}</h3>
          <p :class="note">
            {{ currentModel?.name ?? pending.model }} · {{ pending.finished }} /
            {{ pending.cuts.length }}컷 받음 · 최초 예상
            {{ usd(pending.usdMillis) }}
          </p>
          <p v-if="pending.ticket" class="text-xs break-all text-zinc-300">
            fal 요청 번호 {{ pending.ticket }}
          </p>
          <p
            v-if="pending.phase === 'UNKNOWN'"
            class="text-[13px] leading-relaxed text-amber-200"
          >
            응답을 받지 못해 자동 재요청을 막았어요. fal에서 접수와 과금 여부를
            먼저 확인해 주세요.
          </p>
          <p v-else-if="pending.error" class="text-[13px] text-amber-200">
            {{ errors[pending.error] }}
          </p>
        </div>
        <template v-if="locked(pending)">
          <p :class="note">
            다른 창이나 서버에서 처리 중이에요. 잠시 뒤 새로 확인해 주세요.
          </p>
          <button :class="secondary" type="button" @click="load">
            진행 상태 새로 확인
          </button>
        </template>
        <template v-else>
          <details>
            <summary class="cursor-pointer py-1 text-[13px] text-[#9acfff]">
              승인한 컷과 전송 내용
            </summary>
            <VideoCutList
              v-model="selected"
              :cuts="pending.cuts"
              :source="frozen"
              :unit="currentRate"
              :finished="pending.finished"
              readonly
            />
          </details>
          <button
            v-if="operation === 'compose'"
            type="button"
            :class="primary"
            @click="run()"
          >
            받은 컷으로 영상 완성 · 무료
          </button>
          <p v-if="operation === 'poll'" :class="note">
            이미 접수한 컷은 같은 계정의 키로 결과만 조회해요.
            <template v-if="remaining.length"
              >이후 {{ remaining.length }}컷을 새로 요청해요.</template
            >
          </p>
        </template>
      </template>
      <p v-else-if="unavailable" :class="note" role="status">
        {{ unavailable }}
      </p>
      <template v-else-if="quote && rate">
        <template v-if="!confirm">
          <div>
            <h3 class="font-semibold">
              Kling 3.0 <span class="font-normal text-zinc-400">· fal</span>
            </h3>
            <p :class="note">
              선택한 사진과 지시문을 외부 모델에 보내 움직임을 만들어요. 전송
              전에 예상 요금을 확인해요.
            </p>
          </div>
          <fieldset class="grid grid-cols-2 gap-2">
            <legend class="sr-only">외부 영상 모델</legend>
            <label
              v-for="model of quote.models"
              :key="model.id"
              class="grid min-w-0 cursor-pointer gap-1 rounded-xl border p-3"
              :class="
                tier === model.id
                  ? 'border-[#6ab5ff] bg-[#2a3c53]'
                  : 'border-white/15'
              "
            >
              <span class="flex items-center gap-2 font-semibold"
                ><input
                  v-model="tier"
                  type="radio"
                  name="external-tier"
                  :value="model.id"
                  :aria-label="model.name"
                  class="accent-[#2682d9]"
                />{{ model.name.replace('Kling 3.0 ', '') }}</span
              >
              <span class="text-[13px] text-zinc-300"
                >{{ usd(model.usdMillisPerSecond) }} / 초</span
              >
            </label>
          </fieldset>
          <VideoCutList
            v-model="selected"
            v-model:prompts="prompts"
            :cuts="quote.cuts"
            :unit="rate.usdMillisPerSecond"
            :source="photoSource"
          />
          <div class="sticky -bottom-px grid gap-2 bg-[#202027] pt-2 pb-1">
            <p
              class="flex items-center justify-between gap-2 text-[13px]"
              aria-live="polite"
            >
              <span v-if="!selectedCuts.length">만들 컷을 골라 주세요</span>
              <span v-else>{{ selectedCuts.length }}컷 · 무음 생성</span
              ><strong class="text-base tabular-nums"
                >예상 {{ usd(price) }}</strong
              >
            </p>
            <p v-if="invalidCut" class="text-xs text-amber-200" role="alert">
              {{ invalidCut.index + 1 }}번 컷의 지시문을 1~1,500자로 입력해
              주세요.
            </p>
            <button
              type="button"
              :class="primary"
              :disabled="!price || !!invalidCut"
              @click="advance"
            >
              전송 내용과 요금 확인
            </button>
          </div>
        </template>
        <template v-else>
          <button
            type="button"
            class="inline-flex min-h-8 cursor-pointer items-center gap-1 justify-self-start text-[13px] text-[#9acfff]"
            @click="back"
          >
            <ArrowLeft :size="15" aria-hidden="true" />모델·컷 변경
          </button>
          <div class="grid gap-1.5 rounded-xl bg-white/5 p-3.5">
            <p class="font-semibold">
              {{ rate.name }} · {{ selectedCuts.length }}컷
            </p>
            <p class="text-xl font-semibold tabular-nums">
              예상 {{ usd(price) }}
            </p>
            <p :class="note">
              {{ selectedCuts.reduce((s, c) => s + c.billableSeconds, 0) }}초 ×
              {{ usd(rate.usdMillisPerSecond) }} · 소리 제외
            </p>
            <details>
              <summary class="cursor-pointer py-1 text-[13px] text-[#9acfff]">
                보낼 사진과 지시문 확인
              </summary>
              <VideoCutList
                v-model="selected"
                :cuts="selectedCuts"
                :unit="rate.usdMillisPerSecond"
                :source="photoSource"
                readonly
              />
            </details>
          </div>
          <p :class="note">
            선택한 컷의 세로 참조 이미지와 위 지시문을 fal에 보내요. 전송할
            권한이 있는 자료만 사용해 주세요.
          </p>
          <p :class="note">
            결과는 새 작업에 저장해요. 음악과 자막은 로컬에서 처리하고, 타임라인
            수정 내역은 원본에 남아요.
          </p>
        </template>
      </template>
      <template v-if="showKey">
        <p :class="note">
          실제 요금은 요청 시점의 fal 가격에 따라 달라져요.
          <a
            v-if="(currentModel ?? rate)?.pricingPage"
            :href="(currentModel ?? rate)?.pricingPage"
            target="_blank"
            rel="noopener noreferrer"
            class="text-[#9acfff] underline underline-offset-2"
            >요금표 보기</a
          >
          <span class="mx-1" aria-hidden="true">·</span
          ><a
            href="https://fal.ai/docs/documentation/model-apis/media-expiration"
            target="_blank"
            rel="noopener noreferrer"
            class="text-[#9acfff] underline underline-offset-2"
            >자료 보관 정책</a
          >
        </p>
        <div class="grid gap-1.5">
          <label class="grid gap-2 font-medium"
            >fal API 키
            <input
              v-model="key"
              type="password"
              maxlength="350"
              autocapitalize="off"
              autocomplete="off"
              :spellcheck="false"
              placeholder="이번 작업에 사용할 키"
              class="min-h-11 min-w-0 rounded-xl border border-white/20 bg-black/20 px-3 text-base font-normal placeholder:text-zinc-400 focus:border-[#8ac8ff]"
            />
          </label>
          <p class="text-xs leading-relaxed text-zinc-300">
            키는 저장하지 않아요. 창을 닫으면 다시 입력해야 해요.
          </p>
          <p v-if="key && !usableKey(key)" class="text-xs text-amber-200">
            접두사 없이 fal 키만 입력해 주세요.
          </p>
        </div>
        <label
          class="flex cursor-pointer items-start gap-2.5 text-[13px] leading-relaxed break-keep"
        >
          <input
            v-model="agreed"
            type="checkbox"
            class="mt-0.5 size-4 shrink-0 accent-[#2682d9]"
          />
          <span v-if="amount"
            >선택한 자료를 fal로 전송하고 내 계정에
            {{ pending ? '추가 ' : '' }}요금이 발생하는 데 동의해요. (예상
            {{ usd(amount) }})</span
          >
          <span v-else>내 fal 계정으로 접수된 영상의 결과를 조회할게요.</span>
        </label>
        <button
          type="button"
          :class="primary"
          :disabled="
            abandon || (pending ? !agreed || !usableKey(key) : !canStart)
          "
          @click="run()"
        >
          {{
            amount
              ? (pending ? '이어서 생성' : '외부 영상 생성') +
                ' · 약 ' +
                usd(amount)
              : '접수한 영상 받기'
          }}
        </button>
      </template>
      <details
        v-if="pending && !locked(pending)"
        class="border-t border-white/10 pt-2"
      >
        <summary class="cursor-pointer py-1 text-[13px] text-zinc-300">
          남은 컷 중단 또는 작업 종료
        </summary>
        <div class="mt-2 grid gap-3">
          <label class="flex cursor-pointer gap-2.5" :class="note">
            <input
              v-model="abandon"
              type="checkbox"
              class="mt-1 size-4 shrink-0 accent-[#2682d9]"
            />
            접수된 컷은 취소되지 않으며 과금될 수 있어요. 중단 후에는 이 요청을
            이어갈 수 없다는 점을 확인했어요.
          </label>
          <button
            v-if="
              pending.finished > 0 &&
              pending.finished < pending.cuts.length &&
              pending.phase !== 'ASSEMBLE'
            "
            type="button"
            :disabled="!abandon"
            :class="secondary"
            @click="run('partial')"
          >
            받은 {{ pending.finished }}컷만 사용해 영상 완성 · 무료
          </button>
          <button
            type="button"
            :disabled="!abandon"
            :class="secondary"
            class="text-rose-200"
            @click="run('close')"
          >
            임시 파일 삭제하고 종료
          </button>
        </div>
      </details>
    </template>
  </div>
</template>
