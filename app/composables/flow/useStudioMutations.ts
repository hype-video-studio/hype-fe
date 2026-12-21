import { isTextCard } from '#shared/studio';
import { computed, shallowRef, type Ref } from 'vue';
import type { Script, StudioView } from '#shared/studio';
import { travelIssue } from '#shared/prompt';

export function useStudioMutations({
  url,
  view,
  pending,
  error
}: {
  url: Readonly<Ref<string>>;
  view: Ref<StudioView>;
  pending: Ref<boolean>;
  error: Ref<string>;
}) {
  const uploading = shallowRef(false);
  const saving = shallowRef(false);
  const recovering = shallowRef(false);
  const mutationBusy = computed(
    () => pending.value || uploading.value || saving.value || recovering.value
  );
  async function saveScript(script: Script, revision: string | null) {
    if (mutationBusy.value) return '다른 작업이 끝나면 다시 저장해 주세요.';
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
    if (mutationBusy.value) return '다른 작업이 끝나면 다시 저장해 주세요.';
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
    if (mutationBusy.value) return;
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
    if (mutationBusy.value) return;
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
  async function choosePhoto(
    index: number,
    choiceId: string,
    revision: string
  ) {
    if (mutationBusy.value) return false;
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
    if (mutationBusy.value) return '다른 요청이 진행 중이에요.';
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
        !current.script?.cuts.some((cut) => isTextCard(cut.photo?.url)) ||
        current.script.cuts.some((cut) => !cut.photo))
    )
      return;
    if (
      mutationBusy.value ||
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
    if (mutationBusy.value) return false;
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
  return {
    uploading,
    saving,
    recovering,
    mutationBusy,
    saveScript,
    saveScriptOrder,
    updateAudio,
    recover,
    choosePhoto,
    uploadPhoto,
    retryPhotos,
    changeVideoVersion,
    refreshVersions
  };
}
