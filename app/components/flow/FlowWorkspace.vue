<script setup lang="ts">
import { useRouter } from 'vue-router';
import {
  shallowRef,
  watch,
  onMounted,
  computed,
  nextTick,
  defineAsyncComponent,
  h
} from 'vue';
import {
  ArrowLeft,
  AudioLines,
  LoaderCircle,
  Music2,
  VolumeX
} from '@lucide/vue';
import PlanningBoard from '~/components/flow/PlanningBoard.vue';
import PlanDirection from '~/components/flow/PlanDirection.vue';
import PlanningChat from './PlanningChat.vue';
import type { PlanningThread } from '#shared/planningThread';
import { useVisiblePolling } from '~/composables/useVisiblePolling';
import { MAX_IDEAS, type Idea } from '#shared/types/idea';
import SelectedPlan from './SelectedPlan.vue';
import {
  directionError,
  topicIssue,
  type TopicNotice,
  travelIssue
} from '#shared/prompt';
import {
  studioEditorHref,
  studioPending,
  studioUrl,
  type AudioMode,
  type Script,
  type Selection,
  type StudioView
} from '#shared/studio';
// Planning never needs the timeline, media or export code. Load it alongside the script request.
const loadEditor = () => import('~/components/editor/StudioEditor.vue');
const StudioEditor = defineAsyncComponent({
  loader: loadEditor,
  delay: 0,
  loadingComponent: () => h('output', '편집 화면을 여는 중이에요.'),
  errorComponent: () =>
    h(
      'p',
      { role: 'alert' },
      '편집 화면을 불러오지 못했어요. 새로고침해 주세요.'
    )
});
const primary =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0091ff] px-5 text-sm font-semibold text-zinc-950 hover:bg-[#269fff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0091ff] disabled:cursor-default disabled:opacity-45';
const audioOptions = [
  { mode: 'SILENT', label: '무음', Icon: VolumeX },
  { mode: 'INSTRUMENTAL', label: '배경음악', Icon: Music2 },
  { mode: 'VOCAL', label: '가사 있는 노래', Icon: AudioLines }
] as const;
const {
  public: { apiBaseUrl: apiUrl }
} = useRuntimeConfig();
const props = defineProps<{
  id: string;
  initial: StudioView;
  thread?: PlanningThread | null;
  initialIdeas?: Idea[] | null;
  savedNotice?: TopicNotice | null;
  editing?: boolean;
}>();
const router = useRouter();
const view = shallowRef(props.initial);
const idea = shallowRef<Idea | null>(null);
const direction = shallowRef('');
onMounted(() => {
  if (props.initial.localMode || props.initial.selection) return;
  const key = 'hype-directions:' + props.id;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (
      saved?.base === props.initial.prompt &&
      typeof saved?.direction === 'string'
    ) {
      direction.value = saved.direction.slice(0, 300);
    }
  } catch {}
  watch(direction, (value) => {
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ base: view.value.prompt, direction: value })
      );
    } catch {}
  });
});
const audio = shallowRef<AudioMode | null>(
  props.initial.selection?.audioMode ?? null
);
const localPlan = shallowRef<{
  selection: Omit<Selection, 'audioMode'>;
  card: Idea;
}>();
const musicHeading = shallowRef<HTMLElement>();
const audioTitle = computed(
  () => localPlan.value?.card.title ?? idea.value?.title
);
const writerUnavailable = computed(
  () => view.value.localMode && view.value.creation?.openAiScript === false
);
function unavailableAudio(mode: AudioMode) {
  if (!view.value.localMode || mode === 'SILENT') return '';
  if (mode === 'VOCAL' && view.value.creation?.vocal !== true)
    return '가사 있는 노래는 아직 지원하지 않아요.';
  if (mode === 'INSTRUMENTAL' && view.value.creation?.instrumental === false)
    return '이 PC에 연주 생성기와 모델을 준비하면 선택할 수 있어요.';
  return '';
}
let selectedCard: HTMLElement | null = null;
function planMusic(selection: Omit<Selection, 'audioMode'>, card: Idea) {
  selectedCard =
    document.activeElement instanceof HTMLButtonElement
      ? document.activeElement
      : null;
  localPlan.value = { selection, card };
  audio.value = null;
  void nextTick(() => {
    musicHeading.value?.focus({ preventScroll: true });
    musicHeading.value?.closest('main')?.scrollTo({ top: 0 });
  });
}
function selectIdea(card: Idea) {
  selectedCard =
    document.activeElement instanceof HTMLButtonElement
      ? document.activeElement
      : null;
  idea.value = card;
  error.value = '';
  void nextTick(() => {
    musicHeading.value?.focus({ preventScroll: true });
    musicHeading.value?.closest('section')?.scrollIntoView({ block: 'start' });
  });
}
function goBackToIdeas() {
  localPlan.value = undefined;
  idea.value = null;
  audio.value = null;
  error.value = '';
  void nextTick(() => selectedCard?.focus());
}
function beginScript() {
  const mode = audio.value;
  if (mode === null || unavailableAudio(mode) || waiting.value) return;
  const plan = localPlan.value?.selection;
  if (plan) {
    if (writerUnavailable.value) return;
    void request('script', { ...plan, audioMode: mode });
  } else if (idea.value) {
    const { id: ideaId, title, hook } = idea.value;
    void request('script', {
      ideaId,
      title,
      hook,
      ...(direction.value.trim() ? { direction: direction.value.trim() } : {}),
      audioMode: mode
    });
  }
}
function retryScript() {
  const selection = view.value.selection;
  if (selection && !writerUnavailable.value) void request('script', selection);
}
const ideas = shallowRef<Idea[] | null>(props.initialIdeas ?? null);
const topicProblem = shallowRef<TopicNotice | null>(null);
const pending = shallowRef(false);
const error = shallowRef('');
const uploading = shallowRef(false);
const saving = shallowRef(false);
const recovering = shallowRef(false);
const waiting = computed(() => studioPending(view.value.status));
const editorReady = computed(() => Boolean(view.value.selection));
const url = computed(() => studioUrl(props.id, apiUrl));
const attemptState = shallowRef(0);
const adding = shallowRef(false);
const ideaLimit =
  '오늘 기획안 요청 20회를 모두 사용했어요. 한국 시간 오전 9시부터 다시 받을 수 있어요.';
const ideaUnavailable =
  '기획안 작성 서비스에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
async function moreIdeas() {
  const current = ideas.value;
  if (
    adding.value ||
    pending.value ||
    !current ||
    current.length >= MAX_IDEAS ||
    view.value.selection ||
    localPlan.value
  )
    return;
  const id = props.id;
  error.value = '';
  adding.value = true;
  try {
    const response = await fetch(
      apiUrl + '/api/flows/' + encodeURIComponent(id) + '/ideas?more=true',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          knownCount: current.length,
          previous: view.value.prompt
        })
      }
    );
    if (id !== props.id) return;
    if (response.status === 429) error.value = ideaLimit;
    else if (response.status === 503) error.value = ideaUnavailable;
    else if (response.status === 409)
      error.value =
        '다른 창에서 기획안이 변경됐거나 요청 중이에요. 잠시 후 새로고침해 주세요.';
    else if (response.status === 401)
      error.value = '다시 로그인한 뒤 추천을 받아 주세요.';
    else {
      if (!response.ok) throw new Error();
      const { ideas: next } = (await response.json()) as { ideas: Idea[] };
      if (
        !Array.isArray(next) ||
        next.length <= current.length ||
        next.length > MAX_IDEAS ||
        !current.every(
          (item, i) =>
            item.title === next[i]?.title && item.hook === next[i]?.hook
        )
      )
        throw new Error();
      if (id === props.id && ideas.value === current) ideas.value = next;
    }
  } catch {
    if (id === props.id)
      error.value =
        '새 추천을 받지 못했어요. 기존 기획안과 추가 지시는 그대로 남아 있어요.';
  } finally {
    adding.value = false;
  }
}
onMounted(() =>
  watch(
    [
      () => props.id,
      () => props.editing,
      editorReady,
      () => props.initialIdeas,
      () => attemptState.value
    ],
    (_, __, cleanup) => {
      const id = props.id;
      const editing = props.editing;

      const initialIdeas = props.initialIdeas;

      if (!view.value.localMode || editing || editorReady.value || initialIdeas)
        return;
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout>;
      async function load() {
        try {
          const response = await fetch(
            `${apiUrl}/api/flows/${encodeURIComponent(id)}/ideas`,
            {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: '{}',
              signal: controller.signal
            }
          );
          if (controller.signal.aborted) return;
          if (response.status === 202) {
            timer = setTimeout(load, 2000);
            return;
          }
          const notice = await topicIssue(response);
          if (notice) {
            if (!controller.signal.aborted) {
              topicProblem.value = notice;
              error.value = notice.error;
            }
            return;
          }
          if (controller.signal.aborted) return;
          if (response.status === 401 || response.status === 403) {
            error.value =
              '작업실 연결을 확인하지 못했어요. 새로고침한 뒤 다시 시도해 주세요.';
            return;
          }
          if (response.status === 429 || response.status === 503) {
            error.value = response.status === 429 ? ideaLimit : ideaUnavailable;
            return;
          }
          if (response.status === 502 || response.status === 504) {
            error.value =
              '주제는 저장됐어요. 기획안을 받지 못했어요. 같은 주제로 다시 시도해 주세요.';
            return;
          }
          if (!response.ok) throw new Error();
          const { ideas: generatedIdeas } = await response.json();
          if (!controller.signal.aborted) {
            ideas.value = generatedIdeas;
          }
        } catch {
          if (!controller.signal.aborted)
            error.value =
              '기획안을 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.';
        }
      }
      void load();
      cleanup(() => {
        controller.abort();
        clearTimeout(timer);
      });
    },
    { immediate: true, flush: 'post' }
  )
);
onMounted(() =>
  watch(
    [editorReady, () => props.editing, () => props.id],
    () => {
      const editing = props.editing;
      const id = props.id;
      if (editorReady.value && !editing) router.replace(studioEditorHref(id));
    },
    { immediate: true, flush: 'post' }
  )
);
const localPhotoProgress = computed(
  () => view.value.localMode && view.value.status === 'SCRIPT_PENDING'
);
let unchangedChecks = 0;
watch(localPhotoProgress, () => {
  unchangedChecks = 0;
});
useVisiblePolling(() => (props.editing && waiting.value ? url.value : null), {
  // Surface saved shots as they arrive. Video jobs keep the longer polling interval.
  get initialDelay() {
    return localPhotoProgress.value ? 300 : 1100;
  },
  get interval() {
    if (!localPhotoProgress.value) return 2500;
    // Back off during a long provider request, speed up again for the next shot.
    return unchangedChecks < 5 ? 400 : 1200;
  },
  async poll(endpoint, signal) {
    const response = await fetch(endpoint, {
      credentials: 'include',
      cache: 'no-store',
      signal
    });
    signal.throwIfAborted();
    if (response.status === 401) {
      error.value = '로그인한 뒤 이 페이지를 다시 열어 주세요.';
      return false;
    }
    if (response.status === 404) {
      void router.replace('/#recent-hype-title');
      return false;
    }
    if (!response.ok) throw new Error();
    const current: StudioView = await response.json();
    signal.throwIfAborted();
    const previous = view.value;
    unchangedChecks =
      localPhotoProgress.value &&
      current.status === previous.status &&
      current.errorCode === previous.errorCode &&
      current.scriptRevision === previous.scriptRevision &&
      current.readyAssets === previous.readyAssets
        ? unchangedChecks + 1
        : 0;
    view.value = current;
    error.value = '';
    return studioPending(current.status);
  },
  onError() {
    error.value = '진행 상태를 연결하는 중이에요.';
  }
});

async function request(
  action: 'script' | 'video',
  body: Selection | { confirmed: true; revision: string | null }
) {
  if (pending.value || uploading.value || saving.value || recovering.value)
    return;
  pending.value = true;
  error.value = '';
  const endpoint = url.value;
  try {
    if (action === 'script' && !props.editing)
      void loadEditor().catch(() => {});
    const writer =
      action === 'script' && view.value.localMode ? '?writer=openai' : '';
    const response = await fetch(endpoint + '/' + action + writer, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const issue = await travelIssue(response);
    if (response.status === 401) {
      error.value = '로그인한 뒤 다시 시도해 주세요.';
    } else if (
      response.status === 429 &&
      action === 'video' &&
      view.value.localMode
    ) {
      error.value =
        '다른 영상을 처리하는 중이에요. 잠시 후 다시 시도해 주세요.';
    } else if (response.status === 409 && action === 'script') {
      error.value =
        '다른 창에서 주제나 선택한 안을 바꿨어요. 새로고침해 확인해 주세요.';
    } else if (issue) {
      if (action === 'script' && issue === directionError && localPlan.value) {
        localPlan.value = undefined;
        audio.value = null;
      }
      error.value = issue;
    } else if (response.status === 422 && view.value.localMode) {
      error.value =
        action === 'video'
          ? '사진과 음원을 확인해 주세요. 대본은 그대로 남아 있어요.'
          : '선택한 장소를 다시 확인해 주세요.';
    } else if (response.status === 429 && action === 'script') {
      error.value =
        '오늘의 대본 생성 한도에 도달했어요. 내일 다시 시도해 주세요.';
    } else if (response.status === 503) {
      if (action === 'video' && (await restoreVideoReceipt(endpoint))) return;
      error.value = view.value.localMode
        ? action === 'script'
          ? '대본이나 음악을 준비할 수 없어요. 잠시 후 다시 시도해 주세요.'
          : '이 PC에서 작업을 시작하지 못했어요. 음악과 영상 설정을 확인해 주세요.'
        : action === 'script'
          ? '대본 생성 서비스가 아직 연결되지 않았어요.'
          : '영상 또는 음악 생성 서비스에 연결할 수 없어요. 편집 화면에서 MP3를 넣을 수 있어요.';
    } else if (response.status === 409 && action === 'video') {
      const latest = await fetch(endpoint, {
        credentials: 'include',
        cache: 'no-store'
      });
      if (latest.ok) {
        const updated: StudioView = await latest.json();
        if (endpoint === url.value) view.value = updated;
      }
      error.value =
        '최신 대본, 사진, 음원과 영상 요청 계획을 확인한 뒤 다시 시도해 주세요.';
    } else if (!response.ok) {
      throw new Error();
    } else {
      view.value = await response.json();
    }
  } catch {
    if (action === 'video' && (await restoreVideoReceipt(endpoint))) return;
    error.value =
      action === 'video'
        ? '영상 요청의 접수 상태를 확인해 주세요. 편집 화면을 새로고침하면 최신 상태가 표시돼요.'
        : '요청을 완료하지 못했어요. 다시 시도해 주세요.';
  } finally {
    pending.value = false;
  }
}

async function restoreVideoReceipt(endpoint: string) {
  try {
    const response = await fetch(endpoint, {
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.timeout(2500)
    });
    if (!response.ok) return false;
    const updated: StudioView = await response.json();
    if (
      endpoint !== url.value ||
      (updated.status !== 'VIDEO_PENDING' &&
        updated.status !== 'VIDEO_UNCERTAIN' &&
        updated.status !== 'COMPLETE')
    )
      return false;
    view.value = updated;
    return true;
  } catch {
    return false;
  }
}
async function saveScript(script: Script, revision: string | null) {
  saving.value = true;
  error.value = '';
  try {
    const response = await fetch(url.value + '/script', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        revision,
        title: script.title,
        musicStyle: script.musicStyle,
        cuts: script.cuts.map(
          ({ title, place, scene, motion, lyric, continuePrevious }) => ({
            title,
            place,
            scene,
            motion,
            lyric,
            continuePrevious
          })
        )
      })
    });
    if (response.status === 409) {
      const current = await fetch(url.value, {
        credentials: 'include',
        cache: 'no-store'
      });
      if (current.ok) {
        const latest: StudioView = await current.json();
        if (
          latest.scriptEditable &&
          latest.script &&
          latest.scriptRevision !== revision
        ) {
          view.value = latest;
          return '최신 대본을 가져왔어요. 이 창의 수정 내용을 확인하고 저장해 주세요.';
        }
      }
      return '저장할 수 없는 상태예요. 이 창의 초안은 유지됩니다.';
    }
    if (response.status === 422)
      return (
        (await travelIssue(response)) ??
        '장소와 장면 설명, 영상 생성 지시가 같은 장소를 가리키는지 확인해 주세요.'
      );
    if (response.status === 401) return '로그인한 뒤 다시 시도해 주세요.';
    if (!response.ok) throw new Error();
    view.value = await response.json();
    return null;
  } catch {
    return '대본을 저장하지 못했어요. 다시 시도해 주세요.';
  } finally {
    saving.value = false;
  }
}
async function saveScriptOrder(order: number[], revision: string) {
  if (saving.value || pending.value || uploading.value || recovering.value)
    return '다른 작업이 끝나면 다시 저장해 주세요.';
  saving.value = true;
  try {
    const response = await fetch(url.value + '/script/order', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order, revision })
    });
    if (response.status === 409)
      return '다른 곳에서 대본이나 생성 상태가 바뀌었어요. 새로고침한 뒤 다시 시도해 주세요.';
    if (!response.ok) return '대본 순서를 저장하지 못했어요.';
    view.value = await response.json();
    return null;
  } catch {
    return '대본 순서를 저장하지 못했어요.';
  } finally {
    saving.value = false;
  }
}
async function updateAudio(file: File | null) {
  if (uploading.value || pending.value || saving.value || recovering.value)
    return;
  if (
    file &&
    (!file.name.toLowerCase().endsWith('.mp3') || file.size > 20_000_000)
  ) {
    error.value = '20MB 이하 MP3 파일을 선택해 주세요.';
    return;
  }
  error.value = '';
  uploading.value = true;
  try {
    const response = await fetch(url.value + '/audio', {
      credentials: 'include',
      ...(file
        ? {
            method: 'PUT',
            headers: { 'Content-Type': 'audio/mpeg' },
            body: file
          }
        : { method: 'DELETE' })
    });
    if (!response.ok) throw new Error();
    view.value = await response.json();
  } catch {
    error.value = file
      ? 'MP3를 불러오지 못했어요. 파일을 확인해 주세요.'
      : 'MP3를 제거하지 못했어요.';
  } finally {
    uploading.value = false;
  }
}
async function recover(action: 'audio/silent' | 'video/recover') {
  if (uploading.value || pending.value || saving.value || recovering.value)
    return;
  const changeAudio = action === 'audio/silent';
  const busyState = changeAudio ? uploading : recovering;
  busyState.value = true;
  error.value = '';
  try {
    const response = await fetch(url.value + '/' + action, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        changeAudio
          ? {}
          : {
              providerConfirmedMissing: true,
              revision: view.value.videoRevision
            }
      )
    });
    if (!response.ok) throw new Error();
    view.value = await response.json();
  } catch {
    error.value = changeAudio
      ? '무음 설정을 저장하지 못했어요.'
      : '접수 상태를 갱신하지 못했어요. 다시 확인해 주세요.';
  } finally {
    busyState.value = false;
  }
}
async function choosePhoto(index: number, choiceId: string, revision: string) {
  if (saving.value || uploading.value || pending.value || recovering.value)
    return false;
  saving.value = true;
  try {
    const response = await fetch(
      url.value +
        '/photos/' +
        index +
        '/choices/' +
        encodeURIComponent(choiceId),
      {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision })
      }
    );
    if (!response.ok) return false;
    view.value = await response.json();
    return true;
  } catch {
    return false;
  } finally {
    saving.value = false;
  }
}
async function uploadPhoto(index: number, file: File, revision: string) {
  if (saving.value || uploading.value || pending.value || recovering.value)
    return '다른 요청이 진행 중이에요.';
  if (
    !['image/jpeg', 'image/png'].includes(file.type) ||
    file.size > 12_000_000 ||
    file.size === 0
  ) {
    return '12MB 이하의 JPEG 또는 PNG 이미지를 선택해 주세요.';
  }
  saving.value = true;
  error.value = '';
  try {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        const { width, height } = bitmap;
        bitmap.close();
        if (width < 240 || height < 240)
          return `이 사진은 ${width}×${height}px예요. 가로와 세로가 모두 240px 이상인 사진을 골라 주세요.`;
        if (width * height > 24000000)
          return `이 사진은 ${width}×${height}px예요. 2,400만 화소 이하로 줄여 주세요.`;
      } catch {
        return '사진을 열 수 없어요. JPEG 또는 PNG 형식으로 다시 저장해 주세요.';
      }
    }
    const result = await fetch(
      url.value +
        '/photos/' +
        index +
        '/upload?revision=' +
        encodeURIComponent(revision),
      {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': file.type },
        body: file
      }
    );
    if (result.status === 409)
      return '편집 상태가 바뀌었어요. 페이지를 새로고침한 뒤 다시 올려 주세요.';
    if (result.status === 413) return '12MB 이하의 이미지를 선택해 주세요.';
    if (result.status === 422) {
      const issue = await result.json().catch(() => null);
      return issue?.duplicateCut
        ? `컷 ${issue.duplicateCut}에서 쓰고 있는 사진이에요. 다른 사진을 고르거나 그 컷의 사진을 먼저 교체해 주세요.`
        : '사진을 처리하지 못했어요. JPEG 또는 PNG로 다시 저장해 주세요.';
    }
    if (!result.ok) throw new Error();
    view.value = await result.json();
    return null;
  } catch {
    return '이미지를 올리지 못했어요. 다시 시도해 주세요.';
  } finally {
    saving.value = false;
  }
}
async function retryPhotos(includeCards = false) {
  const current = view.value;
  const revision = current.scriptRevision;
  if (
    includeCards &&
    (!current.localMode ||
      current.status !== 'REVIEW' ||
      !current.scriptEditable ||
      !current.script?.cuts.some((cut) =>
        cut.photo?.url.startsWith('urn:hype:card:')
      ) ||
      current.script.cuts.some((cut) => !cut.photo))
  )
    return;
  if (
    saving.value ||
    uploading.value ||
    pending.value ||
    recovering.value ||
    !revision ||
    (current.localMode && !current.scriptEditable)
  )
    return;
  saving.value = true;
  error.value = '';
  try {
    const result = await fetch(url.value + '/photos/retry', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        includeCards ? { revision, includeCards: true } : { revision }
      )
    });
    const issue = await travelIssue(result);
    if (issue) {
      error.value = issue;
      return;
    }
    if (!result.ok) throw new Error();
    view.value = await result.json();
  } catch {
    error.value =
      '누락된 이미지를 다시 준비하지 못했어요. 최신 대본을 확인해 주세요.';
  } finally {
    saving.value = false;
  }
}
async function changeVideoVersion(
  action: 'redo' | 'publish',
  version: string,
  clipIndex?: number,
  requests?: number
) {
  if (uploading.value || pending.value || saving.value || recovering.value)
    return false;
  pending.value = true;
  error.value = '';
  try {
    const reply = await fetch(
      url.value +
        '/video/versions' +
        (action === 'publish' ? '/' + version + '/publish' : ''),
      {
        method: action === 'redo' ? 'POST' : 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body:
          action === 'redo'
            ? JSON.stringify({
                requestId: version,
                published: view.value.renders?.published ?? null,
                previousAttempt: view.value.renders?.attempt ?? null,
                provider: view.value.renders?.plan?.provider,
                clipIndex,
                requests
              })
            : undefined
      }
    );
    if (reply.ok) {
      view.value = await reply.json();
      return true;
    }
    const issue = await travelIssue(reply);
    if (issue) {
      error.value = issue;
    } else if (reply.status === 409) {
      const latest = await fetch(url.value, {
        credentials: 'include',
        cache: 'no-store'
      });
      if (latest.ok) view.value = await latest.json();
      error.value =
        '다른 탭에서 변경된 내용이 있어요. 최신 버전과 생성 범위를 확인해 주세요.';
    } else {
      error.value =
        reply.status === 422
          ? '이 버전의 사진이나 클립을 재사용할 수 없어요. 생성 범위를 다시 확인해 주세요.'
          : reply.status === 503
            ? '영상 생성 서비스에 연결할 수 없어요.'
            : '영상 버전을 변경하지 못했어요.';
    }
  } catch {
    error.value =
      '영상 요청을 확인하지 못했어요. 편집 화면을 새로고침해 접수 상태를 확인해 주세요.';
  } finally {
    pending.value = false;
  }
  return false;
}
const linkedVersion = computed(() => {
  const version = router.currentRoute.value.query.version;
  return typeof version === 'string' ? version : undefined;
});
function showVersion(version: string) {
  const route = router.currentRoute.value;
  if (
    !props.editing ||
    !view.value.renders?.versions.some((entry) => entry.id === version)
  )
    return;
  void router.replace({ query: { ...route.query, version }, hash: route.hash });
}
async function refreshVersions(version: string) {
  const endpoint = url.value;
  const previous = view.value;
  if (
    pending.value ||
    saving.value ||
    previous.renders?.versions.some((entry) => entry.id === version)
  )
    return;
  try {
    const response = await fetch(endpoint, {
      credentials: 'include',
      cache: 'no-store'
    });
    if (!response.ok) throw new Error();
    const latest = (await response.json()) as StudioView;
    if (
      endpoint !== url.value ||
      previous !== view.value ||
      pending.value ||
      saving.value
    )
      return;
    if (!latest.renders?.versions.some((entry) => entry.id === version))
      throw new Error();
    view.value = latest;
  } catch {
    if (endpoint === url.value && previous === view.value)
      error.value =
        '새 영상 버전을 불러오지 못했어요. 저장 후 새로고침해 주세요.';
  }
}
</script>
<template>
  <template v-if="view.selection"
    ><output v-if="!editing">편집 화면을 여는 중이에요.</output
    ><StudioEditor
      v-else
      :url="url"
      :view="view"
      :script="view.script"
      :selection="view.selection!"
      :generating="pending"
      :error="error"
      :onGenerate="
        (revision) =>
          request('video', {
            confirmed: true,
            revision
          })
      "
      :onRetryScript="retryScript"
      :initial-version="linkedVersion"
      :on-version-ready="refreshVersions"
      :on-version-pick="showVersion"
      :saving="saving"
      :onSave="saveScript"
      :onSaveOrder="saveScriptOrder"
      :uploading="uploading"
      :onAudioChange="updateAudio"
      :recovering="recovering"
      :onMute="() => recover('audio/silent')"
      :onRecover="() => recover('video/recover')"
      :onChoosePhoto="choosePhoto"
      :onUploadPhoto="uploadPhoto"
      :onRetryPhotos="retryPhotos"
      :onRedo="
        (id, clipIndex, requests) =>
          changeVideoVersion('redo', id, clipIndex, requests)
      "
      :onPublishVersion="(id) => changeVideoVersion('publish', id)"
  /></template>
  <PlanningBoard
    v-if="!view.selection && view.localMode"
    v-show="!localPlan"
    :key="id"
    :id="id"
    :prompt="view.prompt"
    :ideas="ideas"
    :saved-notice="savedNotice ?? topicProblem"
    :pending="pending"
    :error="error"
    :adding="adding"
    @more="moreIdeas"
    @choose="planMusic"
    @clear="error = ''"
    @retry="
      error = '';
      attemptState++;
    "
  />
  <PlanningChat
    v-if="!view.selection && !view.localMode"
    :key="id"
    :id="id"
    :prompt="view.prompt"
    :ideas="initialIdeas"
    :thread="thread ?? null"
    :selected="idea"
    :disabled="pending || waiting"
    @pick="selectIdea"
    @updated="view = { ...view, prompt: $event }"
  />
  <div
    v-if="!view.selection && (idea || localPlan)"
    class="dark flex flex-1 flex-col"
  >
    <section
      v-if="audioTitle"
      class="mx-auto w-full pt-1"
      :class="localPlan ? 'max-w-[1160px] lg:my-auto' : 'max-w-3xl pt-6'"
    >
      <p
        v-if="!localPlan"
        class="ml-auto mb-6 w-fit max-w-[86%] rounded-3xl bg-[#193f76] px-5 py-3 wrap-anywhere text-white"
      >
        {{ audioTitle }} 선택
      </p>
      <button
        type="button"
        :disabled="pending || waiting"
        class="mb-3 sm:mb-7 inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-white/65 hover:text-white disabled:opacity-40"
        @click="goBackToIdeas"
      >
        <ArrowLeft :size="16" aria-hidden="true" />{{
          localPlan ? '기획안 다시 비교' : '소재 다시 선택'
        }}
      </button>
      <div
        :class="
          localPlan
            ? 'grid items-start gap-5 lg:grid-cols-[1fr_1.1fr] lg:gap-12'
            : ''
        "
      >
        <SelectedPlan
          v-if="localPlan"
          :idea="localPlan.card"
          :direction="localPlan.selection.direction"
        />
        <div class="min-w-0" :class="{ 'lg:self-center': localPlan }">
          <h1
            ref="musicHeading"
            tabindex="-1"
            class="font-semibold tracking-tight break-keep focus:outline-none!"
            :class="localPlan ? 'text-2xl lg:text-[28px]' : 'text-lg'"
          >
            영상에 어떤 음악을 넣을까요?
          </h1>
          <fieldset
            aria-label="영상 음악"
            :disabled="pending || waiting"
            class="mt-4 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-3"
          >
            <label
              v-for="{ mode, label, Icon } in audioOptions"
              :key="mode"
              class="relative flex min-h-16 flex-col cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/10 bg-[#1c1c1e] px-1 text-center text-[13px] break-keep font-medium text-white/75 sm:min-h-20 sm:flex-row sm:gap-2 sm:text-sm has-disabled:cursor-default has-disabled:opacity-50 has-checked:border-[#0091ff] has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-[#0091ff] sm:px-4"
              ><input
                class="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
                name="audio"
                type="radio"
                :checked="audio === mode"
                :disabled="!!unavailableAudio(mode)"
                :aria-describedby="
                  unavailableAudio(mode) ? id + '-' + mode : undefined
                "
                @change="() => (audio = mode)"
              /><component :is="Icon" :size="17" aria-hidden="true" />{{
                label
              }}</label
            >
          </fieldset>
          <template v-if="localPlan">
            <p
              v-for="{ mode } in audioOptions.filter(({ mode }) =>
                unavailableAudio(mode)
              )"
              :id="id + '-' + mode"
              :key="mode"
              class="mt-2 text-sm leading-relaxed text-zinc-300"
            >
              {{ unavailableAudio(mode) }}
            </p>
            <p class="mt-2 text-sm leading-relaxed text-zinc-300">
              <template v-if="audio === 'INSTRUMENTAL'"
                >영상 생성 시 이 PC에서 ACE-Step 연주곡을 만들어요. 음악은 약
                2~3분 걸려요.</template
              >
              <template v-else>내 음악은 편집기에서 올릴 수 있어요.</template>
            </p>
            <p
              v-if="writerUnavailable"
              role="alert"
              class="mt-3 text-sm text-amber-200"
            >
              대본 작성 서비스에 연결할 수 없어요. 연결 후 새로고침해 주세요.
            </p>
            <p v-else class="mt-2 text-sm leading-relaxed text-zinc-300">
              대본의 장소와 시간대에 맞는 실제 사진을 먼저 찾아요. OpenAI 대본
              작성과 맞는 사진이 없는 컷의 이미지 생성에는 API 비용이 들 수
              있어요.
            </p>
          </template>
          <PlanDirection
            v-if="!view.localMode && idea"
            v-model="direction"
            show-hint
            class="mt-5 w-full"
            :disabled="pending || waiting"
            :invalid="error === directionError"
            @update:model-value="error === directionError && (error = '')"
          />
          <p
            v-if="!localPlan"
            class="mt-3 text-sm leading-relaxed text-zinc-400"
          >
            편집기를 열면 대본과 장면 이미지를 준비해요. OpenAI 사용료가 발생할
            수 있어요.
          </p>
          <div class="mt-4 flex justify-end sm:mt-6">
            <button
              type="button"
              :class="primary"
              :disabled="
                writerUnavailable ||
                audio === null ||
                !!unavailableAudio(audio) ||
                pending ||
                waiting
              "
              @click="beginScript"
            >
              <LoaderCircle
                v-if="pending || waiting"
                aria-hidden="true"
                class="size-4 animate-spin motion-reduce:animate-none"
              />{{ pending ? '편집기 여는 중' : '편집기로 이동' }}
            </button>
          </div>
          <p
            v-if="error && error !== directionError"
            role="alert"
            class="mt-3 text-sm text-red-300"
          >
            {{ error }}
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
