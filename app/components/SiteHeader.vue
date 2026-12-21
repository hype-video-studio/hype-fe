<script setup lang="ts">
import LoginDialog from '~/components/auth/LoginDialog.vue';
import DeviceSettings from '~/components/device/DeviceSettings.vue';
import { useWorkspaceAccess } from '~/composables/useWorkspaceAccess';
import { ExternalLink, LogOut, User, Folders } from '@lucide/vue';

const {
  public: { apiBaseUrl: apiUrl }
} = useRuntimeConfig();
const { offline, screening, entry } = useWorkspaceAccess();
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
      >
    </div>
    <div v-if="email" class="flex items-center gap-1 sm:gap-2">
      <DeviceSettings v-if="offline" :offline="offline" />
      <a
        v-if="offline"
        href="/#recent-hype-title"
        class="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-white/80 hover:bg-white/10"
        ><Folders :size="16" aria-hidden="true" />내 작업</a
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
          class="px-2.5 py-2 text-sm leading-relaxed text-zinc-300"
        >
          <strong class="mb-1 block text-slate-100">로컬 작업실</strong>이 PC에
          작업을 저장해요. 장소 사진을 찾지 못하면 OpenAI 이미지 생성 비용이
          발생할 수 있어요. 유료 영상은 요금 확인 후 직접 요청할 때만 만들어요.
        </p>
        <p v-else class="truncate px-2.5 py-2 text-sm text-zinc-300">
          {{ email }}
        </p>
        <div v-if="!offline">
          <a
            href="/#recent-hype-title"
            class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium hover:bg-white/10"
          >
            <Folders :size="16" aria-hidden="true" />내 작업
          </a>
          <DeviceSettings :offline="offline" />
        </div>
        <a
          v-if="screening"
          :href="screening.reel"
          target="_blank"
          rel="noopener"
          class="flex items-center gap-3 rounded-lg px-2.5 py-2 text-slate-100 hover:bg-white/10"
        >
          <img
            :src="screening.poster"
            alt=""
            width="27"
            height="48"
            loading="lazy"
            class="rounded"
          />
          <span class="flex-1 text-sm font-semibold">
            부산 FHD 상영관
            <span class="block text-xs font-normal text-zinc-300"
              >로컬 AI 영상과 편집본</span
            >
          </span>
          <ExternalLink :size="15" aria-hidden="true" />
          <span class="sr-only">새 창</span>
        </a>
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
        v-if="offline"
        :href="entry"
        class="inline-flex min-h-8 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg bg-[#3182f6] px-3 py-1.5 text-sm leading-4 font-semibold text-white"
        >작업실 열기</a
      >
      <LoginDialog v-else />
    </div>
  </header>
</template>
