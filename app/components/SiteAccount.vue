<script setup lang="ts">
import LoginDialog from '~/components/auth/LoginDialog.vue';
import { LogOut, User, Folders } from '@lucide/vue';

const DeviceSettings = defineAsyncComponent(
  () => import('~/components/device/DeviceSettings.vue')
);
const menuOpened = ref(false);
const props = defineProps<{ initial?: { email: string | null } }>();
const {
  public: { apiBaseUrl: apiUrl }
} = useRuntimeConfig();
const account = props.initial ?? (await useAccount()).data.value;
const email = account?.email;
</script>
<template>
  <div v-if="email" class="flex items-center gap-1 sm:gap-2">
    <button
      type="button"
      popovertarget="account-menu"
      :aria-label="`${email} 계정 메뉴`"
      class="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-slate-100 hover:bg-white/10"
    >
      <User aria-hidden="true" :size="22" />
    </button>
    <div
      id="account-menu"
      popover="auto"
      @beforetoggle="menuOpened = true"
      class="inset-auto top-[46px] right-4 m-0 w-60 rounded-xl border border-white/10 bg-[#202027] p-1.5 text-slate-100 shadow-xl shadow-black/40"
    >
      <p class="truncate px-2.5 py-2 text-sm text-zinc-300">
        {{ email }}
      </p>
      <a
        href="/#recent-hype-title"
        class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium hover:bg-white/10"
      >
        <Folders :size="16" aria-hidden="true" />내 작업
      </a>
      <DeviceSettings v-if="menuOpened" />
      <form method="post" :action="`${apiUrl}/api/auth/logout`">
        <button
          type="submit"
          class="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium hover:bg-white/10"
        >
          <LogOut aria-hidden="true" :size="16" />로그아웃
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
    >
    <LoginDialog />
  </div>
</template>
