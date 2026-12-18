<script setup lang="ts">
import { computed, ref, onMounted, watch, useId } from 'vue';
import { ArrowRight, LoaderCircle } from '@lucide/vue';
import { durationConflict, asThirtySeconds } from '#shared/prompt';
import { useStartFlow } from '~/composables/useStartFlow';
const props = defineProps<{
  busy: boolean;
  guest?: boolean;
  seed?: string;
  label?: string;
}>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const { error, pending, submit } = useStartFlow('composer');
const field = useId(),
  box = ref<HTMLTextAreaElement>();
const key = 'hype-prompt:v2';
const value = ref(props.seed ?? '');
const restored = ref(false);
const conflict = computed(() => durationConflict(value.value));
const loginPrompt = ref(false);
function remember() {
  try {
    if (value.value.trim()) sessionStorage.setItem(key, value.value);
    else sessionStorage.removeItem(key);
  } catch {}
}
onMounted(() => {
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
  remember();
  if (props.guest) {
    loginPrompt.value = true;
    return;
  }
  if (await submit(event))
    try {
      sessionStorage.removeItem(key);
    } catch {}
}
function setTopic(text: string) {
  value.value = text;
  box.value?.focus();
}
defineExpose({ setTopic });
</script>
<template>
  <form method="post" @submit.prevent="send">
    <label :for="field" class="sr-only">영상 주제</label>
    <div
      class="flex flex-col gap-3 rounded-2xl border border-[#43506d] bg-[#202636] p-3.5 transition-colors focus-within:border-[#8db5ff] sm:p-4"
    >
      <textarea
        ref="box"
        :id="field"
        name="prompt"
        v-model="value"
        rows="2"
        required
        maxlength="2000"
        placeholder="예) 친구와 걷는 부산의 바닷길"
        @keydown="enter"
        class="block max-h-36 min-h-14 w-full resize-none bg-transparent text-[17px] leading-relaxed text-white field-sizing-content outline-none placeholder:text-[#a6b3ce]"
      />
      <div class="flex items-center justify-between gap-2">
        <span class="text-sm text-[#c4cde0]">세로 9:16 · 30초</span>
        <button
          type="submit"
          :disabled="!value.trim() || busy || pending || !!conflict"
          class="hype-primary"
        >
          <LoaderCircle
            v-if="pending"
            class="motion-safe:animate-spin"
            :size="16"
          />
          {{ pending ? '저장 중' : (label ?? '아이디어 발굴하기') }}
          <ArrowRight v-if="!pending" :size="16" />
        </button>
      </div>
    </div>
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
      v-if="guest"
      class="mt-2 text-sm text-slate-300"
      :role="loginPrompt ? 'status' : undefined"
    >
      주제는 이 탭에 임시 보관해요.
      <a
        :href="apiBaseUrl + '/oauth2/authorization/google'"
        @click="remember"
        class="text-sky-200 underline underline-offset-4"
        >로그인하고 이어서 만들기</a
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
    <p v-if="error" role="alert" class="mt-2 text-sm text-red-300">
      {{ error }}
    </p>
  </form>
</template>
