<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, watch, useId } from 'vue';
import { ArrowUp, LoaderCircle } from '@lucide/vue';
import {
  durationConflict,
  asThirtySeconds,
  travelNotice,
  destinationError
} from '#shared/prompt';
import { useStartFlow } from '~/composables/useStartFlow';
const props = defineProps<{
  busy: boolean;
  guest?: boolean;
  seed?: string;
  label?: string;
}>();
const { error, pending, submit, needsEntry, offline, entry, savedHref } =
  useStartFlow('composer');
const field = useId(),
  box = ref<HTMLTextAreaElement>();
const key = 'hype-prompt:v2';
const value = ref(props.seed ?? '');
const restored = ref(false);
const compact = ref(false);
let smallScreen: MediaQueryList | undefined;
function resizePlaceholder() {
  compact.value = !!smallScreen?.matches;
}
onBeforeUnmount(() =>
  smallScreen?.removeEventListener('change', resizePlaceholder)
);
const conflict = computed(() => durationConflict(value.value));
const loginPrompt = ref(false);
const storageFailed = ref(false);
const accessLink = ref<HTMLAnchorElement>();
function remember() {
  try {
    if (value.value.trim()) sessionStorage.setItem(key, value.value);
    else sessionStorage.removeItem(key);
    storageFailed.value = false;
  } catch {
    storageFailed.value = true;
  }
}
onMounted(() => {
  smallScreen = matchMedia('(max-width: 450px)');
  resizePlaceholder();
  smallScreen.addEventListener('change', resizePlaceholder);
  try {
    const raw = sessionStorage.getItem(key);
    if (!value.value && raw) {
      value.value = raw.slice(0, 2000);
      restored.value = true;
    }
  } catch {}
  watch(
    value,
    () => {
      loginPrompt.value = false;
      savedHref.value = '';
      error.value = '';
      remember();
    },
    { flush: 'sync' }
  );
});
function enter(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && !e.shiftKey) {
    e.preventDefault();
    if (value.value.trim())
      (e.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
  }
}
async function send(event: SubmitEvent) {
  if (!value.value.trim() || props.busy || pending.value || conflict.value)
    return;
  if (savedHref.value) {
    window.location.assign(savedHref.value);
    return;
  }
  remember();
  if (props.guest) {
    loginPrompt.value = true;
    accessLink.value?.focus();
    return;
  }
  if (await submit(event)) {
    restored.value = false;
    try {
      sessionStorage.removeItem(key);
    } catch {}
  } else if (error.value === destinationError) box.value?.focus();
}
function setTopic(text: string) {
  value.value = text;
  box.value?.focus();
}
const previousTopic = ref<string>();
function useExample(text: string) {
  if (pending.value || props.busy) return;
  if (value.value && text !== value.value) previousTopic.value = value.value;
  setTopic(text);
  restored.value = false;
  box.value?.scrollIntoView({ block: 'center' });
}
defineExpose({ setTopic, useExample });
</script>
<template>
  <form method="post" @submit.prevent="send">
    <label :for="field" class="sr-only">영상 주제</label>
    <div
      class="flex items-end gap-2 rounded-[28px] bg-[#1e2127] p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] ring-1 ring-white/[0.06] focus-within:ring-white/40"
    >
      <textarea
        ref="box"
        :id="field"
        :aria-describedby="field + '-notice'"
        :aria-invalid="error === destinationError || undefined"
        v-model="value"
        :readonly="pending"
        name="prompt"
        rows="1"
        required
        maxlength="2000"
        @keydown="enter"
        :placeholder="
          compact
            ? '여행지 이름을 입력하세요'
            : '경주 월정교의 야경처럼 여행지와 분위기를 적어 주세요'
        "
        class="max-h-52 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-3 py-1.5 text-base leading-6 text-slate-100 field-sizing-content placeholder:text-[#9ba7b9] focus-visible:outline-none"
      />
      <button
        type="submit"
        :aria-label="
          pending
            ? '저장 중'
            : savedHref
              ? '저장한 기획안 열기'
              : (label ?? '아이디어 발굴하기')
        "
        :title="
          savedHref ? '저장한 기획안 열기' : (label ?? '아이디어 발굴하기')
        "
        :disabled="!value.trim() || busy || pending || !!conflict"
        class="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e2127] disabled:opacity-25"
      >
        <LoaderCircle
          v-if="pending || busy"
          class="size-4.5 animate-spin motion-reduce:animate-none"
        />
        <ArrowUp v-else class="size-4.5" :strokeWidth="2.5" />
      </button>
    </div>
    <p
      :id="field + '-notice'"
      :role="error === destinationError ? 'alert' : undefined"
      class="mt-2 px-2 text-center text-[15px] leading-relaxed break-keep"
      :class="
        error === destinationError
          ? 'font-medium text-amber-200'
          : 'text-slate-300'
      "
    >
      {{ error === destinationError ? error : travelNotice }}
    </p>
    <p v-if="conflict" role="alert" class="mt-2 text-sm text-amber-200">
      {{ conflict }}를 요청하셨어요. 지금은 30초 영상을 만들 수 있어요.
      <button
        type="button"
        class="p-1 font-semibold underline underline-offset-4"
        @click="setTopic(asThirtySeconds(value))"
      >
        30초로 변경
      </button>
    </p>
    <p
      v-if="guest || needsEntry"
      class="mt-2 text-sm text-slate-300"
      :role="loginPrompt || needsEntry ? 'status' : undefined"
    >
      <span v-if="storageFailed" class="text-amber-200"
        >이 탭에서 임시 저장을 쓸 수 없어요. 이동하기 전에 주제를 따로 보관해
        주세요.</span
      >
      <span v-else
        >{{
          loginPrompt
            ? offline
              ? '주제를 보관했어요. 작업실을 열고 확인해 주세요.'
              : '주제를 보관했어요. 로그인한 뒤 확인해 주세요.'
            : offline
              ? '저장하려면 로컬 작업실을 열어 주세요.'
              : '저장하려면 로그인이 필요해요.'
        }}
        <template v-if="!loginPrompt"
          >주제는 이 탭에 임시 보관해요.</template
        ></span
      >
      <a
        ref="accessLink"
        :href="entry"
        @click="remember"
        class="text-sky-200 underline underline-offset-4"
        >{{
          offline ? '작업실에서 이어서 만들기' : '로그인하고 이어서 만들기'
        }}</a
      >
    </p>
    <p v-else-if="savedHref" role="status" class="mt-2 text-sm text-sky-200">
      주제를 저장했어요.
      <a :href="savedHref" class="font-semibold underline underline-offset-4"
        >저장한 기획안 열기</a
      >
    </p>
    <p v-else-if="restored" class="mt-2 text-sm text-sky-200">
      작성 중이던 주제를 불러왔어요.
      <button
        type="button"
        class="underline"
        @click="
          value = '';
          restored = false;
        "
      >
        지우기
      </button>
    </p>
    <p v-if="previousTopic" class="mt-2 text-center text-sm text-zinc-300">
      예시를 입력했어요.
      <button
        type="button"
        class="min-h-9 text-sky-200 underline underline-offset-4"
        @click="
          setTopic(previousTopic);
          previousTopic = undefined;
        "
      >
        이전 주제로 되돌리기
      </button>
    </p>
    <p
      v-if="error && error !== destinationError"
      role="alert"
      class="mt-2 text-sm text-red-300"
    >
      {{ error }}
    </p>
  </form>
</template>
