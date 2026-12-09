import type { Idea, IdeaKind, Lyrics } from '#shared/types/idea';

const LYRICS_BY_KIND: Record<IdeaKind, Lyrics> = {
  kind1: {
    title: '처음의 온도',
    genre: '어쿠스틱 팝 · 84 BPM',
    lines: [
      '아무렇지 않던 하루 끝에',
      '작은 용기가 문을 열고',
      '우린 다시 시작을 노래해'
    ]
  },
  kind2: {
    title: '한 걸음씩',
    genre: 'Lo-fi 힙합 · 90 BPM',
    lines: [
      '어렵던 건 잠깐이야',
      '하나 둘 셋 정리해 보면',
      '이제 너도 알 수 있어'
    ]
  },
  kind3: {
    title: '리믹스 나우',
    genre: '일렉트로 팝 · 124 BPM',
    lines: ['지금 이 순간 플레이', '박자 위에 몸을 맡겨', '모두 따라 해 챌린지']
  }
};

export function getIdeaLyrics(idea: Idea): Lyrics {
  return idea.lyrics ?? LYRICS_BY_KIND[idea.kind];
}
