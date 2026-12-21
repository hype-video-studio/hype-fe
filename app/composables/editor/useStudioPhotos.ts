import { isTextCard } from '#shared/studio';
import { computed, shallowRef, type Ref } from 'vue';
import type { Script, StudioView } from '#shared/studio';

export function useStudioPhotos(
  props: { url: string; script: Script | null; view: StudioView },
  preparing: Readonly<Ref<boolean>>
) {
  const cuts = computed(() => props.script?.cuts ?? []);
  const failedPhotos = shallowRef<Set<string>>(new Set());
  function photoSrc(index: number) {
    const photo = cuts.value[index]?.photo;
    return (
      props.url +
      '/photos/' +
      index +
      '?v=' +
      encodeURIComponent(photo?.contentHash ?? photo?.url ?? '')
    );
  }
  function hasPhoto(index: number) {
    return (
      Boolean(cuts.value[index]?.photo) &&
      !failedPhotos.value.has(photoSrc(index))
    );
  }
  function markPhotoFailed(index: number) {
    const src = photoSrc(index);
    failedPhotos.value = failedPhotos.value.has(src)
      ? failedPhotos.value
      : new Set([...failedPhotos.value, src]);
  }
  function resetPhotoFailures() {
    failedPhotos.value = new Set();
  }
  const counts = computed(() => {
    const result = {
      unassigned: 0,
      unreadable: 0,
      cards: 0,
      ai: 0,
      uploads: 0,
      actual: 0
    };
    cuts.value.forEach(({ photo }, index) => {
      if (!photo) result.unassigned++;
      else if (!hasPhoto(index)) result.unreadable++;
      else if (isTextCard(photo.url)) result.cards++;
      else if (photo.origin === 'AI') result.ai++;
      else if (photo.origin === 'UPLOAD') result.uploads++;
      else result.actual++;
    });
    return result;
  });
  const unassignedPhotos = computed(() => counts.value.unassigned);
  const unreadablePhotos = computed(() => counts.value.unreadable);
  const missing = computed(
    () => unassignedPhotos.value + unreadablePhotos.value
  );
  const readyPhotos = computed(() => cuts.value.length - missing.value);
  const readyCards = computed(() => counts.value.cards);
  const materials = computed(() => {
    const { ai, uploads, actual } = counts.value;
    const labels = [];
    if (actual > 0) labels.push(`실제 장소 사진 ${actual}장`);
    if (uploads > 0) labels.push(`내 사진 ${uploads}장`);
    if (ai > 0) labels.push(`AI 생성 이미지 ${ai}장`);
    if (readyCards.value > 0) labels.push(`글자 카드 ${readyCards.value}장`);
    return labels.join(' · ') || '사진 준비 전';
  });
  const preparationPercent = computed(() =>
    props.script
      ? Math.floor(((1 + readyPhotos.value) * 100) / (1 + cuts.value.length))
      : 0
  );
  const photoStage = computed(() => {
    if (!props.view.localMode || !preparing.value || !props.script) return '';
    if (props.view.errorCode === 'IMAGE_SUBMITTING') return 'AI 이미지 생성 중';
    if (props.view.errorCode === 'PHOTO_LOOKUP')
      return '실제 장소 사진 검색 중';
    return '';
  });
  const preparationLabel = computed(() => {
    if (!props.script)
      return props.view.creation?.scriptSource === 'openai'
        ? 'OpenAI 대본 작성 중'
        : '대본 준비';
    const count = `참조 이미지 ${readyPhotos.value}/${cuts.value.length}`;
    return photoStage.value ? `${photoStage.value} · ${count}` : count;
  });
  const photoRecovery = computed(() => {
    if (
      !props.view.localMode ||
      props.view.status !== 'REVIEW' ||
      !unassignedPhotos.value
    )
      return null;
    switch (props.view.errorCode) {
      case 'PHOTO_LOOKUP_FAILED':
        return {
          message:
            '실제 사진 검색에 문제가 생겼어요. 다시 검색하거나 내 사진을 올려 주세요.',
          retry: true
        };
      case 'PHOTO_UNVERIFIED':
        return {
          message:
            '등록되지 않은 장소가 있어요. 컷의 장소를 목록에서 선택하거나 내 사진을 올려 주세요.',
          retry: false
        };
      case 'IMAGE_NOT_CONFIGURED':
        return {
          message:
            '이 서버에서 OpenAI 이미지 생성이 설정되지 않았어요. 컷에 내 사진을 올릴 수 있어요.',
          retry: false
        };
      case 'IMAGE_REQUEST_FAILED':
        return {
          message:
            'OpenAI 이미지 생성 요청을 완료하지 못했어요. 다시 시도하거나 내 사진을 올려 주세요.',
          retry: true
        };
      case 'IMAGE_RESPONSE_UNCERTAIN':
        return {
          message:
            '이전 OpenAI 요청 결과를 확인할 수 없어요. 다시 시도하면 비용이 드는 새 요청이 전송될 수 있어요.',
          retry: true
        };
      case 'IMAGE_LIMIT_REACHED':
        return {
          message:
            '오늘 AI 이미지 준비 한도 20회를 모두 사용했어요. 내 사진을 올리거나 한국 시간 오전 9시 이후 다시 시도해 주세요.',
          retry: false
        };
      default:
        return null;
    }
  });
  const unsupportedLocalPhotos = computed(
    () =>
      props.view.localPhotoVideo === false &&
      cuts.value.some((cut) => cut.photo?.origin)
  );
  return {
    cuts,
    photoSrc,
    hasPhoto,
    markPhotoFailed,
    resetPhotoFailures,
    unreadablePhotos,
    readyCards,
    materials,
    unassignedPhotos,
    missing,
    preparationPercent,
    photoStage,
    preparationLabel,
    photoRecovery,
    unsupportedLocalPhotos
  };
}

export type StudioPhotos = ReturnType<typeof useStudioPhotos>;
