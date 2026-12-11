<script setup lang="ts">
import { shallowRef, useId } from 'vue';
import { X } from '@lucide/vue';

const {
  public: { apiBaseUrl: apiUrl }
} = useRuntimeConfig();
const dialog = shallowRef<HTMLDialogElement | null>(null);
const dialogId = useId();
const titleId = useId();
const guestId = useId();
const guestPassword = useId();
const id = shallowRef('');
const password = shallowRef('');
const notice = shallowRef('');
const submitting = shallowRef(false);

function closeOnBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) dialog.value?.close();
}

async function submitGuest() {
  if (submitting.value) return;
  submitting.value = true;
  notice.value = '';
  try {
    const response = await fetch(`${apiUrl}/api/auth/guest`, {
      method: 'POST',
      credentials: 'include',
      body: new URLSearchParams({
        username: id.value,
        password: password.value
      })
    });
    if (response.status === 204) {
      dialog.value?.close();
      window.location.reload();
    } else {
      notice.value =
        response.status === 401
          ? '아이디 또는 비밀번호를 확인해 주세요.'
          : '로그인에 실패했습니다. 다시 시도해 주세요.';
    }
  } catch {
    notice.value = '서버에 연결할 수 없습니다. 다시 시도해 주세요.';
  } finally {
    submitting.value = false;
  }
}
</script>
<template>
  <button
    type="button"
    aria-haspopup="dialog"
    :commandfor="dialogId"
    command="show-modal"
    class="inline-flex min-h-8 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg bg-[#3182f6] px-3 py-1.5 text-sm leading-4 font-semibold text-white hover:bg-[#1b64da] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6]"
  >
    로그인
  </button>
  <dialog
    :id="dialogId"
    ref="dialog"
    :aria-labelledby="titleId"
    class="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm scale-95 rounded-2xl border border-white/10 bg-[#18181d] p-0 text-slate-100 opacity-0 shadow-2xl shadow-black/60 transition-[opacity,scale,display,overlay] transition-discrete duration-200 ease-out backdrop:bg-black/70 backdrop:backdrop-blur-sm open:scale-100 open:opacity-100 starting:open:scale-95 starting:open:opacity-0"
    @click="closeOnBackdrop"
    @close="() => (notice = '')"
  >
    <div class="relative px-6 pt-8 pb-6">
      <button
        type="button"
        aria-label="닫기"
        class="absolute top-3 right-3 inline-grid size-9 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-[#3182f6]"
        @click="() => dialog?.close()"
      >
        <X :size="18" aria-hidden="true" />
      </button>

      <div class="flex flex-col items-center text-center">
        <img
          src="/images/brand/hype-header-logo.svg"
          alt=""
          :width="610"
          :height="417"
          class="block h-10 w-auto"
        />
        <h2 :id="titleId" class="mt-4 text-xl font-bold tracking-tight">
          Hype에 로그인
        </h2>
        <p class="mt-1.5 text-sm text-slate-400">
          계정으로 로그인하고 작업을 이어가세요.
        </p>
      </div>

      <a
        :href="`${apiUrl}/oauth2/authorization/google`"
        class="mt-7 flex min-h-11 w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6]"
        ><svg viewBox="0 0 48 48" aria-hidden="true" class="size-[18px]">
          <path
            fill="#FFC107"
            d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
          />
          <path
            fill="#FF3D00"
            d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
          />
          <path
            fill="#4CAF50"
            d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
          />
          <path
            fill="#1976D2"
            d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
          /></svg
        >Google로 계속하기</a
      >

      <div class="my-6 flex items-center gap-3 text-xs text-slate-500">
        <span class="h-px flex-1 bg-white/10"></span>또는<span
          class="h-px flex-1 bg-white/10"
        ></span>
      </div>

      <form class="space-y-3" @submit.prevent="submitGuest">
        <div>
          <label
            :for="guestId"
            class="mb-1.5 block text-xs font-medium text-slate-400"
            >아이디</label
          ><input
            :id="guestId"
            v-model.trim="id"
            name="username"
            type="text"
            autocomplete="username"
            required
            class="block min-h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#3182f6] focus:bg-white/[0.07] focus:outline-none"
            placeholder="아이디를 입력하세요"
          />
        </div>
        <div>
          <label
            :for="guestPassword"
            class="mb-1.5 block text-xs font-medium text-slate-400"
            >비밀번호</label
          ><input
            :id="guestPassword"
            v-model="password"
            name="password"
            type="password"
            autocomplete="current-password"
            required
            class="block min-h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#3182f6] focus:bg-white/[0.07] focus:outline-none"
            placeholder="비밀번호를 입력하세요"
          />
        </div>
        <p v-if="notice" role="status" class="text-sm text-amber-300">
          {{ notice }}
        </p>
        <button
          type="submit"
          :disabled="submitting"
          class="mt-1 min-h-11 w-full cursor-pointer rounded-xl bg-[#3182f6] px-4 text-sm font-semibold text-white hover:bg-[#1b64da] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3182f6]"
        >
          로그인
        </button>
      </form>
    </div>
  </dialog>
</template>
