<script setup lang="ts">
import { computed } from 'vue';
import { Upload, LockKeyhole, Globe, Link2, Play } from '@lucide/vue';
import type { YoutubeProposal, YoutubeSettings } from '#shared/youtube';

defineProps<{ disabled: boolean; format: string }>();
const proposal = defineModel<YoutubeProposal>('proposal', { required: true });
const settings = defineModel<YoutubeSettings>('settings', { required: true });
const emit = defineEmits<{ approve: []; cancel: [] }>();
const invalid = computed(() => {
  const { title, description } = proposal.value;
  if (!title.trim() || title.length > 100)
    return '제목은 1~100자로 입력해 주세요.';
  if (/[<>]/.test(title + description))
    return '제목과 설명에서 꺾쇠 기호를 지워 주세요.';
  if (new TextEncoder().encode(description).length > 5000)
    return '설명을 5,000바이트 이내로 줄여 주세요.';
  return '';
});
</script>

<template>
  <section
    aria-label="YouTube 쇼츠 업로드 제안"
    class="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.045] text-[13px] text-zinc-100"
  >
    <header class="flex items-center gap-2.5 p-3">
      <span
        class="grid h-6 w-8 shrink-0 place-items-center rounded-lg bg-red-600"
        ><Play :size="13" fill="currentColor" aria-hidden="true"
      /></span>
      <div class="min-w-0">
        <h3 class="font-semibold">YouTube Shorts</h3>
        <p class="wrap-anywhere text-xs text-zinc-400">
          {{ proposal.channel }} · {{ format }}
        </p>
      </div>
    </header>
    <div class="mx-3 divide-y divide-white/10 rounded-xl bg-black/20 px-3">
      <label class="block py-2">
        <span class="flex justify-between text-xs text-zinc-400"
          >제목
          <span class="tabular-nums"
            >{{ proposal.title.length }}/100</span
          ></span
        >
        <textarea
          v-model="proposal.title"
          maxlength="100"
          rows="2"
          class="mt-1 block max-h-28 min-h-6 w-full resize-none field-sizing-content bg-transparent font-medium outline-none focus-visible:ring-1 focus-visible:ring-system-blue"
        />
      </label>
      <label class="block py-2">
        <span class="text-xs text-zinc-400">설명 및 해시태그</span>
        <textarea
          v-model="proposal.description"
          rows="3"
          class="mt-1 block max-h-36 min-h-12 w-full resize-none field-sizing-content bg-transparent leading-relaxed outline-none focus-visible:ring-1 focus-visible:ring-system-blue"
        />
      </label>
    </div>
    <div class="space-y-1 px-4 py-2">
      <label class="flex min-h-9 items-center justify-between gap-2"
        >공개 범위
        <span class="flex items-center gap-1 text-system-blue-contrast">
          <component
            :is="
              settings.privacyStatus === 'private'
                ? LockKeyhole
                : settings.privacyStatus === 'public'
                  ? Globe
                  : Link2
            "
            :size="14"
            aria-hidden="true"
          />
          <select
            v-model="settings.privacyStatus"
            class="cursor-pointer bg-transparent py-1 font-medium"
          >
            <option value="private">비공개</option>
            <option value="unlisted">일부 공개</option>
            <option value="public">공개</option>
          </select>
        </span>
      </label>
      <label class="flex min-h-8 items-center justify-between gap-2"
        >아동용 콘텐츠<input
          class="size-4 accent-system-blue"
          type="checkbox"
          v-model="settings.madeForKids"
      /></label>
      <label class="flex min-h-8 items-center justify-between gap-2"
        >사실적으로 변경·합성한 콘텐츠<input
          class="size-4 accent-system-blue"
          type="checkbox"
          v-model="settings.containsSyntheticMedia"
      /></label>
      <p v-if="invalid" role="alert" class="text-xs text-orange-200">
        {{ invalid }}
      </p>
    </div>
    <footer class="flex items-center gap-2 p-3 pt-0">
      <button
        type="button"
        class="min-h-10 cursor-pointer rounded-xl px-3 text-zinc-300 hover:bg-white/10"
        @click="emit('cancel')"
      >
        취소
      </button>
      <button
        type="button"
        class="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-system-blue px-2 font-semibold text-zinc-950 hover:bg-system-blue-contrast disabled:opacity-45"
        :disabled="disabled || !!invalid"
        @click="emit('approve')"
      >
        <Upload :size="15" aria-hidden="true" />승인하고 업로드
      </button>
    </footer>
  </section>
</template>
