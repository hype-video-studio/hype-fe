import type { Hardware } from './hardware';
import type { ModelId } from './models';

export type TimedPhrase = {
  timestamp: [number | null, number | null];
  text: string;
};
export type Language = 'korean' | 'english' | 'auto';
export type Payload =
  | { kind: 'depth'; rgb: Uint8ClampedArray }
  | { kind: 'copy'; text: string; prompt: string; variation: number }
  | { kind: 'match'; text: string }
  | { kind: 'speech'; audio: Float32Array; language: Language };
export type Result =
  | { kind: 'depth'; map: Uint8Array }
  | { kind: 'copy'; text: string }
  | { kind: 'match'; scores: number[] }
  | { kind: 'speech'; text: string; phrases: TimedPhrase[] };

export type Work =
  | { cmd: 'probe'; cpuOnly: boolean }
  | { cmd: 'run'; id: ModelId; threads: number; input: Payload };
export type Reply =
  | { type: 'hardware'; profile: Hardware }
  | { type: 'loading'; progress: number }
  | { type: 'running' }
  | { type: 'done'; value: Result }
  | { type: 'failed' };

// The index order is shared by the local writing and music tools.
export const themes = [
  '푸른 바다 해변 여름 바닷가 파도 해수욕장 모래사장 물놀이 시원한 청량감',
  '도시의 화려한 밤 야경 불빛 피어나는 네온 거리 밤바다 몽환적인 달빛',
  '자연 풍경 산책 새소리 숲길 봄 꽃 단풍 맑은 초록 산과 공원 평온한 힐링',
  '기와지붕 한옥 고궁 고즈넉한 절과 사찰 불국사 첨성대 문화유산 역사 유적 전통 한국',
  '시장 길거리 음식 맛있는 식당과 카페 디저트 먹방 맛집 아기자기한 요리',
  '빠르고 강렬한 운동 체험 자전거 스포츠 드라이브 활기찬 축제 신나는 모험',
  '다정하고 따스한 감성 가족과 친구 연인 여행 일상 소중한 추억 사랑 행복한 시간',
  '소개 영상 차분하고 간결한 설명 안내 정보 정리 팁 방법 다큐멘터리',
  '고요한 새벽 해 질 무렵 노을 비 오는 날 조용하고 느린 피아노 잔잔한 여운'
] as const;
