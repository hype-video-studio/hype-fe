<script setup lang="ts">
import { ref, useId } from 'vue';
import { Copy, LoaderCircle, X } from '@lucide/vue';
import { studioEditorHref } from '#shared/studio';

const props = defineProps<{
  endpoint: string;
  revision: string;
  title: string;
  dirty: boolean;
  uploadedAudio: boolean;
}>();
const modal = ref<HTMLDialogElement>();
const heading = useId();
const name = ref('');
const busy = ref(false);
const error = ref('');
const copy = ref('');
function open() {
  if (busy.value) return;
  error.value = '';
  copy.value = '';
  name.value =
    props.title.slice(0, 88).replace(/[\uD800-\uDBFF]$/, '') + ' · 대본 사본';
  modal.value?.showModal();
}
async function create() {
  if (busy.value || !name.value.trim() || copy.value) return;
  error.value = '';
  busy.value = true;
  try {
    const response = await fetch(new URL('copies', props.endpoint), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.value.trim(),
        storyboardRevision: props.revision
      })
    });
    if (!response.ok) {
      error.value =
        response.status === 409
          ? '다른 창에서 대본이 바뀌었어요. 최신 작업을 열어 확인해 주세요.'
          : response.status === 422
            ? '대본의 사진이나 MP3 파일을 찾을 수 없어요. 원본 파일을 확인해 주세요.'
            : response.status === 507
              ? '사본을 만들 저장 공간이 부족해요.'
              : '대본을 복사하지 못했어요. 최근 작업에서 원본을 확인해 주세요.';
      return;
    }
    const data = await response.json();
    copy.value = studioEditorHref(data.id);
    if (!props.dirty) window.location.assign(copy.value);
  } catch {
    error.value =
      '사본이 만들어졌는지 확인할 수 없어요. 최근 작업을 먼저 확인해 주세요.';
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <button
    type="button"
    class="ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-semibold text-system-blue-contrast hover:bg-white/10"
    @click="open"
    aria-haspopup="dialog"
    title="원본의 사진과 대본을 새 작업에서 편집"
  >
    <Copy :size="14" aria-hidden="true" /> 대본 사본 만들기
  </button>
  <dialog
    ref="modal"
    :aria-labelledby="heading"
    class="fixed inset-0 m-auto max-h-[92dvh] w-[min(92vw,420px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#202027] p-5 text-slate-100 backdrop:bg-black/70"
    @cancel="busy && $event.preventDefault()"
  >
    <header class="mb-3 flex items-center justify-between gap-3">
      <h2 :id="heading" class="text-lg font-bold">대본 사본 만들기</h2>
      <button
        type="button"
        class="grid size-9 place-items-center rounded-full hover:bg-white/10"
        aria-label="닫기"
        :disabled="busy"
        @click="modal?.close()"
      >
        <X :size="18" />
      </button>
    </header>
    <div v-if="copy" class="space-y-3 text-sm">
      <p role="status">
        사본을 만들었어요. 이 창에서 작업 중이던 편집은 그대로 두었습니다.
      </p>
      <a :href="copy" target="_blank" rel="noopener" class="hype-primary"
        >새 탭에서 대본 열기</a
      >
    </div>
    <form
      v-else
      class="grid gap-4 text-sm leading-relaxed break-keep"
      @submit.prevent="create"
    >
      <p>
        합치기 전 순서로 사진과 대본{{ uploadedAudio ? ' · 배경 MP3' : '' }}을
        복사해요. 사진을 바꾸고 컷 순서를 다시 정할 수 있어요.
      </p>
      <p class="rounded-lg bg-zinc-800 p-3 text-slate-200">
        원본과 내보낸 기록은 유지돼요. 영상 효과, 생성된 배경음악, 타임라인에서
        추가한 자막과 미디어는 사본에 포함되지 않아요.
      </p>
      <label
        >새 작업 이름<input
          v-model="name"
          required
          :disabled="busy"
          maxlength="100"
          class="mt-1.5 w-full rounded-lg border border-white/30 bg-slate-950/60 px-3 py-2 text-base"
      /></label>
      <p v-if="error" role="alert" class="text-rose-200">{{ error }}</p>
      <div class="flex items-center justify-end gap-3">
        <button
          type="button"
          class="min-h-11 px-3"
          @click="modal?.close()"
          :disabled="busy"
        >
          취소
        </button>
        <button
          type="submit"
          class="hype-primary"
          :disabled="busy || !name.trim()"
        >
          <LoaderCircle
            v-if="busy"
            :size="16"
            class="motion-safe:animate-spin"
          />
          {{ busy ? '복사 중' : dirty ? '사본 만들기' : '사본 만들고 열기' }}
        </button>
      </div>
    </form>
  </dialog>
</template>
