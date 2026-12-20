<script setup lang="ts">
import { useWorkspaceAccess } from '~/composables/useWorkspaceAccess';
import { connectionError } from '~/utils/localSession';
import { ref, computed, onUnmounted, watch } from 'vue';
import {
  FileImage,
  Film,
  Play,
  ChevronUp,
  ChevronDown,
  Trash2,
  X,
  LoaderCircle,
  Plus
} from '@lucide/vue';
import { studioEditorHref } from '#shared/studio';
import InspirationCarousel from './InspirationCarousel.vue';
import HeroMatrixLogo from './HeroMatrixLogo.vue';
import ChatComposer from '../flow/ChatComposer.vue';
const props = defineProps<{
  guest: boolean;
  resume?: { href: string; title: string };
}>();
const {
  public: { apiBaseUrl }
} = useRuntimeConfig();
const composer = ref<InstanceType<typeof ChatComposer>>();
const { offline, entry, prepareSave } = useWorkspaceAccess();
const needsEntry = ref(false);
const dialog = ref<HTMLDialogElement>(),
  input = ref<HTMLInputElement>();
const project = ref(''),
  error = ref(''),
  working = ref(false),
  mode = ref<'sample' | 'files'>('files');
const keepSound = ref(true),
  fileCaptions = ref(false);
const clips = ref<{ file: File; url: string; video: boolean }[]>([]);
const bytes = computed(() => clips.value.reduce((s, x) => s + x.file.size, 0));
function remove(i: number) {
  const item = clips.value.splice(i, 1)[0];
  if (item) URL.revokeObjectURL(item.url);
}
function clear() {
  while (clips.value.length) remove(0);
}
onUnmounted(clear);
watch(working, (value) => {
  if (value && !dialog.value?.open) dialog.value?.showModal();
});
function move(index: number, step: number) {
  clips.value.splice(index + step, 0, ...clips.value.splice(index, 1));
}
function add(files: FileList | null) {
  if (!files || working.value) return;
  error.value = '';
  for (const file of Array.from(files)) {
    const video = /\.mp4$/i.test(file.name);
    if (
      file.name.length > 140 ||
      !file.name.split('.').slice(0, -1).join('').trim()
    ) {
      error.value = '파일 이름은 확장자를 포함해 1~140자로 정해 주세요.';
      continue;
    }
    if (!file.size || (!video && !/\.(png|jpe?g)$/i.test(file.name))) {
      error.value =
        file.name + ' 파일은 사용할 수 없어요. JPG, PNG, MP4를 골라 주세요.';
      continue;
    }
    if (file.size > (video ? 60 : 12) * 1e6) {
      error.value =
        file.name + ' 파일이 너무 커요. 사진은 12MB, 영상은 60MB까지 가능해요.';
      continue;
    }
    if (clips.value.length >= 8 || bytes.value + file.size > 120e6) {
      error.value = '한 번에 최대 8개, 합계 120MB까지 선택할 수 있어요.';
      break;
    }
    if (!clips.value.length) fileCaptions.value = false;
    clips.value.push({ file, url: URL.createObjectURL(file), video });
    if (!project.value)
      project.value = file.name.replace(/\.[^.]+$/, '').slice(0, 100);
  }
  if (input.value) input.value.value = '';
}
function setup(next: typeof mode.value) {
  mode.value = next;
  needsEntry.value = false;
  error.value = '';
  if (next === 'sample' && !props.guest) {
    void create();
    return;
  }
  dialog.value?.showModal();
}
async function create() {
  if (working.value || props.guest) return;
  const sample = mode.value === 'sample';
  const form = new FormData();
  form.append(
    'title',
    sample ? '경주, 바다에서 월정교까지' : project.value.trim()
  );
  form.append('sample', String(sample));
  if (!sample && fileCaptions.value) form.append('fileCaptions', 'true');
  if (!sample && keepSound.value && clips.value.some((c) => c.video))
    form.append('keepSound', 'true');
  if (!sample) for (const clip of clips.value) form.append('files', clip.file);
  working.value = true;
  error.value = '';
  needsEntry.value = false;
  try {
    const access = await prepareSave();
    if (access !== 'ready') {
      if (access === 'signed-out') needsEntry.value = true;
      else error.value = connectionError;
      return;
    }
    const response = await fetch(apiBaseUrl + '/api/flows/local-project', {
      method: 'POST',
      credentials: 'include',
      body: form,
      headers: { 'X-Hype-Import': '1' }
    });
    if (!response.ok) {
      if (response.status === 401) {
        needsEntry.value = true;
        return;
      }
      const reason = await response.json().catch(() => null);
      throw Error(
        reason?.detail ??
          (response.status === 429
            ? '다른 영상을 처리하고 있어요. 잠시 후 다시 시도해 주세요.'
            : sample
              ? '경주 샘플을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
              : response.status === 413
                ? '파일 합계가 120MB를 넘었어요.'
                : '영상을 준비하지 못했어요. 파일 형식과 크기를 확인해 주세요.')
      );
    }
    const { id } = await response.json();
    dialog.value?.close();
    await navigateTo(studioEditorHref(id));
  } catch (e) {
    error.value =
      offline && e instanceof TypeError
        ? connectionError
        : e instanceof Error
          ? e.message
          : '준비 중 오류가 발생했어요.';
  } finally {
    working.value = false;
  }
}
</script>
<template>
  <section class="flex flex-col items-center">
    <HeroMatrixLogo />
    <h1
      class="mb-8 text-center text-[clamp(21px,7.15vw,28px)] font-medium tracking-tight break-keep text-slate-100"
    >
      어떤 영상을 만들고 싶나요?
    </h1>
    <div class="w-full max-w-3xl">
      <ChatComposer ref="composer" :guest="guest" :busy="working" />
      <div
        class="mt-2 flex flex-wrap items-center justify-center gap-x-4 px-1 text-[15px] font-medium text-zinc-100 sm:gap-x-6 sm:text-base [&_svg]:size-[18px] [&_svg]:text-sky-200"
      >
        <button
          type="button"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-md underline-offset-4 hover:text-sky-200 hover:underline"
          :disabled="working"
          @click="setup('files')"
        >
          <FileImage :size="16" />내 사진·영상으로 시작
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-md underline-offset-4 hover:text-sky-200 hover:underline"
          :disabled="working"
          @click="setup('sample')"
        >
          <Play :size="15" />샘플 편집
        </button>
        <a
          v-if="resume"
          :href="resume.href"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-md underline-offset-4 hover:text-sky-200 hover:underline"
          aria-label="최근 작업 이어서 편집"
          :title="resume.title"
          aria-describedby="resume-title"
        >
          <Film :size="15" />이어서 편집<span
            id="resume-title"
            class="sr-only"
            >{{ resume.title }}</span
          >
        </a>
        <span
          class="text-sm font-normal whitespace-nowrap text-zinc-300 tabular-nums"
          >세로 9:16 · 30초</span
        >
      </div>
    </div>
  </section>
  <div class="pt-7">
    <InspirationCarousel
      :working="working"
      @sample="setup('sample')"
      @inspire="composer?.useExample($event)"
    />
  </div>
  <dialog
    ref="dialog"
    class="fixed inset-0 m-auto max-h-[90dvh] w-[min(540px,94vw)] overflow-y-auto rounded-2xl border border-white/15 p-5 sm:p-6"
    aria-labelledby="new-title"
    @cancel="working && $event.preventDefault()"
  >
    <div class="mb-4 flex items-center justify-between gap-2">
      <h2 id="new-title" class="text-xl font-bold">
        {{ mode === 'files' ? '내 사진·영상으로 시작' : '경주 샘플 편집' }}
      </h2>
      <button
        type="button"
        class="grid size-9 place-items-center rounded-full hover:bg-white/10"
        :disabled="working"
        aria-label="닫기"
        @click="dialog?.close()"
      >
        <X :size="19" />
      </button>
    </div>
    <template v-if="guest">
      <p class="mb-5 text-[15px] text-zinc-300">
        {{
          offline
            ? '지금은 둘러보기 모드예요. 작업실을 열면 이 PC에 새 작업을 저장할 수 있어요.'
            : '내 작업에 저장하려면 로그인이 필요해요. 경주 영상은 로그인 없이도 재생할 수 있어요.'
        }}
      </p>
      <a :href="entry" class="hype-primary">{{
        offline ? '작업실 열기' : 'Google로 로그인'
      }}</a>
      <a class="ml-3 text-[#8bc7ff] underline" href="/edit">편집기 둘러보기</a>
    </template>
    <form v-else @submit.prevent="create">
      <fieldset v-if="mode === 'files'" :disabled="working" class="min-w-0">
        <label class="grid gap-2 text-sm"
          >작업 이름<input
            placeholder="나의 여행 기록"
            class="rounded-lg border border-white/30 bg-black/15 px-3 py-2 text-base"
            v-model="project"
            required
            maxlength="100"
        /></label>
        <button
          type="button"
          class="my-4 flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-400 bg-sky-900/20 p-2 text-sm text-sky-100"
          @click="input?.click()"
          @dragover.prevent
          @drop.prevent="add($event.dataTransfer?.files ?? null)"
        >
          <span class="flex gap-2 font-bold"
            ><Plus :size="18" /> 파일 선택 또는 여기에 놓기</span
          >
          <span class="text-xs text-zinc-300"
            >JPG·PNG 12MB / MP4 60MB · 최대 8개, 합계 120MB</span
          >
        </button>
        <p class="mb-4 text-xs leading-5 text-zinc-300">
          FHD 사진이나 영상을 넣으면 고화질 원본을 따로 만들고, 편집할 때는 HD로
          보여 줘요. 영상 준비에 시간이 더 걸릴 수 있어요.
        </p>
        <input
          type="file"
          aria-label="사진·영상 선택"
          class="sr-only"
          ref="input"
          tabindex="-1"
          multiple
          accept="image/jpeg,image/png,video/mp4"
          @change="add(input?.files ?? null)"
        />
        <ol class="grid gap-1">
          <li
            v-for="(item, i) in clips"
            :key="item.url"
            class="flex min-w-0 items-center gap-2 rounded-lg bg-black/15 p-2 text-sm"
          >
            <video
              v-if="item.video"
              :src="item.url"
              class="size-11 rounded object-cover"
              muted
              playsinline
              preload="metadata"
            /><img
              v-else
              alt=""
              class="size-11 rounded object-cover"
              :src="item.url"
            />
            <span class="min-w-0 flex-1 truncate"
              >{{ i + 1 }}. {{ item.file.name }}</span
            >
            <button
              type="button"
              :aria-label="i + 1 + '번 앞으로'"
              :disabled="i === 0"
              class="p-1.5 disabled:opacity-30"
              @click="move(i, -1)"
            >
              <ChevronUp :size="16" />
            </button>
            <button
              type="button"
              :aria-label="i + 1 + '번 뒤로'"
              :disabled="i === clips.length - 1"
              class="p-1.5 disabled:opacity-30"
              @click="move(i, 1)"
            >
              <ChevronDown :size="16" />
            </button>
            <button
              type="button"
              :aria-label="i + 1 + '번 빼기'"
              class="p-1.5"
              @click="remove(i)"
            >
              <Trash2 :size="16" />
            </button>
          </li>
        </ol>
        <label
          v-if="clips.some((c) => c.video)"
          class="mt-3 flex min-h-10 items-center gap-2 text-sm font-medium"
          ><input
            type="checkbox"
            v-model="keepSound"
            class="size-4 accent-sky-400"
          />MP4 원본 소리 포함</label
        >
        <label
          v-if="clips.length"
          class="flex min-h-10 items-center gap-2 text-sm font-medium"
          ><input
            type="checkbox"
            v-model="fileCaptions"
            class="size-4 accent-sky-400"
          />파일명을 자막으로 사용</label
        >
        <p class="mt-2 text-sm leading-relaxed text-zinc-300">
          선택한 순서대로 30초를 나눠 배치해요. 영상은 길면 앞부분을 쓰고 짧으면
          반복해요.
          {{
            keepSound && clips.some((c) => c.video)
              ? '현장음은 영상과 함께 움직여요.'
              : '음악은 편집기에서 따로 추가할 수 있어요.'
          }}
        </p>
      </fieldset>
      <p v-else class="mb-3 text-sm text-zinc-300">
        원본을 보존하고 편집용 사본을 만들어요.
      </p>
      <p v-if="error" role="alert" class="my-3 text-sm text-rose-200">
        {{ error }}
      </p>
      <p v-if="needsEntry" role="alert" class="my-3 text-sm text-amber-200">
        <a
          :href="entry"
          target="_blank"
          rel="noopener"
          class="underline underline-offset-4"
          >{{
            offline ? '새 탭에서 작업실 열기' : '새 탭에서 Google로 로그인'
          }}</a
        >
        후 이 창에서 다시 시도해 주세요.
      </p>
      <div class="mt-5 flex justify-end gap-3">
        <button
          type="button"
          class="hype-secondary"
          :disabled="working"
          @click="dialog?.close()"
        >
          취소
        </button>
        <button
          type="submit"
          class="hype-primary"
          :disabled="
            working || (mode === 'files' && (!clips.length || !project.trim()))
          "
        >
          <LoaderCircle
            v-if="working"
            class="motion-safe:animate-spin"
            :size="16"
          />
          {{ working ? '편집 영상 준비 중…' : '편집기로 열기' }}
        </button>
      </div>
    </form>
  </dialog>
</template>
