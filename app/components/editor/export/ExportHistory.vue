<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Copy, FileArchive, LoaderCircle } from '@lucide/vue';
import type { ExportResolution } from '#shared/studio-audio';
import { studioEditorHref } from '#shared/studio';

type Entry = {
  id: string;
  video: string;
  savedAt: number;
  shots: number;
  music: number;
  captions: boolean;
  burned: boolean;
  resolution?: ExportResolution;
};
const props = defineProps<{ studio: string; title: string }>();
const endpoint = props.studio + '/audio-edit/versions';
const copies = new URL('copies', props.studio).href;
const session = new AbortController();
const page = ref(1),
  more = ref(false),
  loading = ref(false),
  restoring = ref(''),
  error = ref('');
const items = ref<Entry[]>([]);
const stamp = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'short',
  day: 'numeric',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit'
});
async function load(number: number) {
  if (loading.value || restoring.value) return;
  error.value = '';
  loading.value = true;
  try {
    const res = await fetch(endpoint + '?page=' + number, {
      credentials: 'include',
      cache: 'no-store',
      signal: session.signal
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    page.value = number;
    items.value = data.items;
    more.value = data.more;
  } catch {
    error.value = '기록을 가져오지 못했어요. 잠시 후 다시 확인해 주세요.';
  } finally {
    loading.value = false;
  }
}
onMounted(() => void load(1));
onUnmounted(() => session.abort());
async function copy(id: string) {
  if (loading.value || restoring.value) return;
  error.value = '';
  restoring.value = id;
  try {
    const res = await fetch(copies, {
      credentials: 'include',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        exportRevision: id,
        name:
          (props.title.slice(0, 80).replace(/[\uD800-\uDBFF]$/, '') ||
            '편집본') +
          ' · 복원 ' +
          id.slice(0, 8)
      }),
      signal: session.signal
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (!session.signal.aborted)
      window.location.assign(studioEditorHref(data.id));
  } catch {
    error.value =
      '편집용 사본을 열 수 없어요. 원본과 저장 공간을 확인해 주세요.';
    restoring.value = '';
  }
}
</script>
<template>
  <section
    aria-label="내보낸 기록"
    class="min-h-0 overflow-y-auto overscroll-contain p-4 text-sm leading-relaxed text-zinc-300"
  >
    <p>
      ZIP에는 MP4와 사용한 자막·출처가 들어 있어요. 사본으로 열면 원본을
      보존하고 이 시점부터 편집할 수 있어요.
    </p>
    <p v-if="error" role="alert" class="mt-3 text-rose-200">
      {{ error }}
      <button type="button" @click="load(page)" class="underline">
        새로고침
      </button>
    </p>
    <p
      v-if="loading"
      role="status"
      class="flex items-center justify-center gap-2 py-8"
    >
      <LoaderCircle :size="16" class="motion-safe:animate-spin" />기록을
      가져오고 있어요.
    </p>
    <p
      v-else-if="!items.length && !error"
      class="py-8 text-center text-slate-100"
    >
      아직 저장한 영상이 없어요.
    </p>
    <ol v-else class="mt-3 divide-y divide-slate-700">
      <li v-for="entry in items" :key="entry.id" class="space-y-1 py-3">
        <div class="flex flex-wrap justify-between gap-2">
          <span class="font-medium text-white tabular-nums">{{
            stamp.format(entry.savedAt)
          }}</span>
          <code class="text-zinc-300">{{ entry.id.slice(0, 8) }}</code>
        </div>
        <p>
          <span class="font-semibold text-system-blue">{{
            entry.resolution ?? 'HD'
          }}</span>
          · 장면 {{ entry.shots }}개 · 추가 음악 {{ entry.music }}개 ·
          {{
            entry.captions
              ? entry.burned
                ? '자막 입힘'
                : '자막 분리'
              : '자막 없음'
          }}
        </p>
        <div
          class="flex flex-wrap gap-x-4 font-medium text-system-blue-contrast"
        >
          <a
            :href="endpoint + '/' + entry.id + '/bundle'"
            download
            class="inline-flex min-h-10 items-center gap-1 hover:underline"
            ><FileArchive :size="15" />ZIP 받기</a
          >
          <button
            type="button"
            :disabled="!!restoring"
            class="inline-flex min-h-10 items-center gap-1 hover:underline disabled:opacity-60"
            @click="copy(entry.id)"
          >
            <Copy :size="15" />{{
              restoring === entry.id ? '사본 준비 중…' : '사본으로 열기'
            }}
          </button>
        </div>
      </li>
    </ol>
    <div v-if="page > 1 || more" class="flex items-center justify-between">
      <button
        class="hype-secondary"
        :disabled="page <= 1 || loading"
        type="button"
        @click="load(page - 1)"
      >
        이전
      </button>
      <span>{{ page }}쪽</span>
      <button
        class="hype-secondary"
        :disabled="!more || loading"
        type="button"
        @click="load(page + 1)"
      >
        다음
      </button>
    </div>
  </section>
</template>
