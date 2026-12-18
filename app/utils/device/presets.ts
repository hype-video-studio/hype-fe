export const scores = [
  {
    name: '물결 산책',
    bpm: 96,
    key: 2,
    lead: 'bell',
    chords: [0, 4, 5, 3],
    beat: 'light'
  },
  {
    name: '도시의 밤',
    bpm: 88,
    key: 3,
    lead: 'electric',
    chords: [5, 3, 0, 4],
    beat: 'hop'
  },
  {
    name: '숲 사이로',
    bpm: 80,
    key: 7,
    lead: 'harp',
    chords: [0, 1, 3, 0],
    beat: 'light'
  },
  {
    name: '기와 너머',
    bpm: 72,
    key: 5,
    lead: 'harp',
    chords: [5, 0, 3, 5],
    beat: 'quiet'
  },
  {
    name: '골목 카페',
    bpm: 112,
    key: 0,
    lead: 'electric',
    chords: [1, 4, 0, 5],
    beat: 'swing'
  },
  {
    name: '달려가는 길',
    bpm: 128,
    key: 4,
    lead: 'pluck',
    chords: [3, 4, 5, 0],
    beat: 'drive'
  },
  {
    name: '한 장의 기억',
    bpm: 88,
    key: 7,
    lead: 'piano',
    chords: [0, 2, 3, 4],
    beat: 'light'
  },
  {
    name: '여행 노트',
    bpm: 96,
    key: 0,
    lead: 'pluck',
    chords: [0, 3, 1, 4],
    beat: 'hop'
  },
  {
    name: '해 질 무렵',
    bpm: 72,
    key: 9,
    lead: 'piano',
    chords: [3, 0, 5, 4],
    beat: 'quiet'
  }
] as const;
export type ScoreId = number;
export type ScoreConfig = { index: ScoreId; seed: number; percussion: boolean };
export const sampleRate = 44100;
