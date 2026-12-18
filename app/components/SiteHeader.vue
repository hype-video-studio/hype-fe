<script setup lang="ts">
import { useWorkspaceAccess } from '~/composables/useWorkspaceAccess';
import { LogOut, User, Folders } from '@lucide/vue';

const {
  public: { apiBaseUrl: apiUrl }
} = useRuntimeConfig();
const { offline, entry } = useWorkspaceAccess();
defineProps<{ email: string | null }>();
</script>
<template>
  <header
    class="flex h-[50px] shrink-0 items-center justify-between bg-surface-outer px-4"
  >
    <div class="inline-flex items-center gap-2">
      <NuxtLink
        href="/"
        aria-label="Hype 홈"
        class="inline-flex items-center gap-2"
        ><img
          src="/images/brand/hype-header-logo.svg"
          alt=""
          :width="610"
          :height="417"
          class="block h-8 w-auto"
        /><span
          class="text-lg leading-none font-bold tracking-tight text-slate-100"
          >Hype</span
        ></NuxtLink
      ><span
        v-if="offline"
        class="ml-0.5 border-l border-slate-600 pl-2 text-[13px] tracking-tight text-sky-200"
        >로컬<span class="hidden sm:inline"> 작업실</span></span
      >
    </div>
    <div v-if="email" class="flex items-center gap-3">
      <a
        href="/#recent-hype-title"
        class="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-200 hover:bg-white/10"
        ><Folders :size="16" />내 작업</a
      >
      <button
        type="button"
        popovertarget="account-menu"
        :aria-label="offline ? '로컬 작업실 메뉴' : `${email} 계정 메뉴`"
        class="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-slate-100 hover:bg-white/10"
      >
        <User aria-hidden="true" :size="22" />
      </button>
      <div
        id="account-menu"
        popover="auto"
        class="inset-auto top-[46px] right-4 m-0 w-60 rounded-xl border border-white/10 bg-[#202027] p-1.5 text-slate-100 shadow-xl shadow-black/40"
      >
        <p
          v-if="offline"
          class="px-2.5 py-2 text-sm leading-relaxed text-slate-300"
        >
          이 PC에 작업을 저장해요. 외부 로그인과 유료 생성 API는 사용하지
          않아요.
        </p>
        <p v-else class="truncate px-2.5 py-2 text-sm text-slate-300">
          {{ email }}
        </p>
        <form method="post" :action="`${apiUrl}/api/auth/logout`">
          <button
            type="submit"
            class="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium hover:bg-white/10"
          >
            <LogOut aria-hidden="true" :size="16" />{{
              offline ? '둘러보기 모드로 전환' : '로그아웃'
            }}
          </button>
        </form>
      </div>
    </div>
    <div v-else class="flex items-center gap-2">
      <span
        id="login-failed"
        role="alert"
        class="hidden text-sm text-red-300 target:inline"
        >로그인에 실패했습니다. 다시 시도해 주세요.</span
      ><a
        :href="entry"
        class="inline-flex min-h-8 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg bg-[#3182f6] px-3 py-1.5 text-sm leading-4 font-semibold text-white"
        >{{ offline ? '작업실 열기' : '로그인' }}</a
      >
    </div>
  </header>
</template>
