<script lang="ts">
import type { Photo } from '#shared/studio';

type PhotoChoice = { id: string; photo: Photo; timeOfDay?: string | null };

// Closing one cut and opening it again must not submit a second paid request.
// Only keep pending operations. The server owns the finished candidates.
const pending = new Map<string, Promise<PhotoChoice | string>>();

type PhotoMenu = {
  choices: PhotoChoice[];
  timeOfDay: string;
  alternativeId?: string | null;
  generationAvailable: boolean;
  csrf: string;
};

async function requestImage(url: string, revision: string, csrf: string) {
  try {
    const result = await fetch(url + '/generate', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf },
      body: JSON.stringify({ revision })
    });
    switch (result.status) {
      case 401:
      case 403:
        return '작업실 연결을 확인한 뒤 다시 열어 주세요.';
      case 409:
        return '이미 요청한 이미지가 있거나 대본이 바뀌었어요. 잠시 후 사진 후보를 다시 열어 주세요.';
      case 422:
        return '등록된 여행지를 선택한 뒤 이미지를 만들 수 있어요.';
      case 429:
        return '이미지 생성 한도에 도달했어요. 실제 사진을 선택하거나 내 사진을 올려 주세요.';
      case 503:
        return '이 작업실에서 OpenAI 이미지 생성을 사용할 수 없어요.';
    }
    if (result.ok) {
      const choice: PhotoChoice = await result.json();
      if (choice?.id && choice.photo?.origin === 'AI' && choice.photo.url)
        return choice;
    }
  } catch {
    // A lost response does not mean the provider rejected the request.
  }
  return '생성 결과를 받지 못했어요. 다시 요청하기 전에 사진 후보를 다시 열어 확인해 주세요.';
}
</script>

<script setup lang="ts">
import { isTextCard } from '#shared/studio';
import { shallowRef, onMounted, onBeforeUnmount, computed, useId } from 'vue';
import { LoaderCircle, Sparkles } from '@lucide/vue';

const props = defineProps<{
  url: string;
  revision: string;
  local?: boolean;
  saving: boolean;
  selectedUrl: string | undefined;
  onChoose: (id: string) => Promise<boolean>;
}>();
const noticeId = useId();
const key = props.url + ':' + props.revision;
const choicesUrl = props.url + '/choices';
const cached = shallowRef<PhotoChoice[]>([]);
const found = shallowRef<PhotoChoice[]>([]);
const photoMenu = shallowRef<PhotoMenu>();
const menuFailed = shallowRef(false);
const generated = shallowRef<PhotoChoice>();
const searching = shallowRef(true);
const generating = shallowRef(false);
const lookupFailed = shallowRef(false);
const error = shallowRef('');
const lifetime = new AbortController();
onBeforeUnmount(() => lifetime.abort());

async function load(quick: boolean) {
  try {
    const response = await fetch(choicesUrl + (quick ? '?quick=true' : ''), {
      credentials: 'include',
      cache: 'no-store',
      signal: lifetime.signal
    });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (lifetime.signal.aborted) return;
    if (quick) {
      const menu: PhotoMenu = result;
      if (!Array.isArray(menu.choices) || !menu.csrf) throw new Error();
      photoMenu.value = menu;
      cached.value = menu.choices;
      if (menu.alternativeId) {
        generated.value ??= menu.choices.find(
          (choice) => choice.id === menu.alternativeId
        );
      }
    } else {
      if (!Array.isArray(result)) throw new Error();
      found.value = result;
    }
  } catch {
    if (lifetime.signal.aborted) return;
    if (quick) menuFailed.value = true;
    else lookupFailed.value = true;
  }
}
async function search() {
  lookupFailed.value = false;
  menuFailed.value = false;
  searching.value = true;
  await Promise.all([props.local ? load(true) : undefined, load(false)]);
  if (!lifetime.signal.aborted) searching.value = false;
}
onMounted(() => {
  void search();
  const existing = pending.get(key);
  if (existing) void showImage(existing);
});
async function showImage(request: Promise<PhotoChoice | string>) {
  generating.value = true;
  error.value = '';
  const result = await request;
  if (lifetime.signal.aborted) return;
  generating.value = false;
  if (typeof result === 'string') error.value = result;
  else generated.value = result;
}
function generate() {
  if (
    !props.local ||
    !photoMenu.value?.generationAvailable ||
    !photoMenu.value.csrf ||
    pending.has(key) ||
    generating.value ||
    generated.value ||
    props.saving
  )
    return;
  const request = requestImage(
    props.url,
    props.revision,
    photoMenu.value.csrf
  ).finally(() => pending.delete(key));
  pending.set(key, request);
  void showImage(request);
}
const photoChoices = computed(() => {
  const seen = new Set<string>();
  return [generated.value, ...cached.value, ...found.value]
    .filter((choice): choice is PhotoChoice => {
      const url = choice?.photo?.url;
      if (!url || isTextCard(url) || seen.has(url)) return false;
      seen.add(url);
      return true;
    })
    .map(({ id, photo, timeOfDay }) => ({
      id,
      photo,
      timeOfDay,
      current: props.selectedUrl === photo.url
    }));
});
const timeOfDay = computed(
  () =>
    photoMenu.value?.timeOfDay ||
    photoChoices.value.find((choice) => choice.timeOfDay)?.timeOfDay
);
async function choose(id: string) {
  error.value = '';
  if (!(await props.onChoose(id)))
    error.value = '사진을 저장하지 못했어요. 최신 대본을 확인해 주세요.';
}
</script>
<template>
  <div
    class="mt-2 space-y-2 text-xs leading-relaxed break-keep text-(--edit-secondary)"
  >
    <p v-if="timeOfDay">대본 시간대 · {{ timeOfDay }}</p>
    <output v-if="searching" class="flex items-center gap-2">
      <LoaderCircle
        :size="14"
        aria-hidden="true"
        class="shrink-0 motion-safe:animate-spin"
      />
      사진 후보를 찾고 있어요.
    </output>
    <p v-else-if="lookupFailed" role="alert" class="text-red-300">
      실제 사진을 불러오지 못했어요.
      <button
        type="button"
        class="cursor-pointer underline underline-offset-2"
        @click="search"
      >
        사진 다시 찾기
      </button>
    </p>
    <p
      v-else-if="
        !generating &&
        !generated &&
        !photoChoices.some((choice) => !choice.current)
      "
    >
      {{
        photoChoices.length
          ? '다른 사진을 찾지 못했어요.'
          : '이 장면에 맞는 사진을 찾지 못했어요.'
      }}
      내 사진을 올려 사용할 수 있어요.
    </p>
    <template v-if="local">
      <output v-if="generated" class="block text-system-blue">
        {{
          generated.photo.url === selectedUrl
            ? '이 대본으로 만든 이미지를 이미 사용 중이에요.'
            : 'OpenAI 이미지가 준비됐어요. 첫 번째 후보를 선택하면 이 컷에 적용돼요.'
        }}
      </output>
      <p v-else-if="menuFailed" role="alert">
        이미지 생성 준비 중 연결이 끊겼어요. 사진 후보를 다시 열어 주세요.
      </p>
      <p v-else-if="photoMenu?.generationAvailable === false">
        이 작업실에서 OpenAI 이미지 생성을 사용할 수 없어요.
      </p>
      <div v-else class="space-y-1">
        <button
          type="button"
          :disabled="saving || generating || !photoMenu?.csrf"
          :aria-busy="generating"
          :aria-describedby="noticeId"
          class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md bg-system-blue/10 px-2.5 text-sm font-medium text-system-blue-contrast hover:bg-system-blue/20 focus-visible:outline-system-blue disabled:cursor-default"
          @click="generate"
        >
          <LoaderCircle
            v-if="generating"
            :size="15"
            aria-hidden="true"
            class="shrink-0 motion-safe:animate-spin"
          />
          <Sparkles v-else :size="15" aria-hidden="true" />
          {{ generating ? 'OpenAI 이미지 생성 중' : 'OpenAI로 이미지 생성' }}
        </button>
        <p :id="noticeId">
          이 컷의 장소와 시간대에 맞춰 사진처럼 만들어요. API 비용이 들 수
          있어요.
        </p>
      </div>
    </template>
    <p v-if="error" role="alert" class="text-red-300">{{ error }}</p>
    <ul
      v-if="photoChoices.length"
      aria-label="사진 후보"
      class="grid grid-cols-2 gap-2 lg:grid-cols-3"
    >
      <li
        v-for="{ id, photo, current } in photoChoices"
        :key="id"
        class="min-w-0 overflow-hidden rounded-md border border-(--edit-separator) bg-black/15"
      >
        <button
          type="button"
          :disabled="saving || current || generating"
          class="block w-full cursor-pointer text-left focus-visible:outline-system-blue disabled:cursor-default disabled:opacity-65"
          @click="choose(id)"
        >
          <img
            :src="choicesUrl + '/' + encodeURIComponent(id)"
            alt=""
            loading="lazy"
            class="aspect-video w-full"
            :class="photo.origin === 'AI' ? 'object-contain' : 'object-cover'"
          /><span class="block px-2 py-1 text-system-blue-contrast">{{
            current
              ? '사용 중'
              : photo.origin === 'AI'
                ? 'AI 이미지 사용'
                : '이 사진 사용'
          }}</span></button
        ><a
          v-if="!photo.origin && photo.sourceUrl"
          :href="photo.sourceUrl"
          target="_blank"
          rel="noreferrer"
          :title="photo.license"
          class="block truncate px-2 pb-1 underline underline-offset-2"
          >{{ photo.credit }}</a
        ><span v-else class="block px-2 pb-1">{{
          photo.origin === 'AI'
            ? 'OpenAI · AI 생성'
            : photo.origin === 'UPLOAD'
              ? '내 사진'
              : photo.credit || photo.license
        }}</span>
      </li>
    </ul>
  </div>
</template>
