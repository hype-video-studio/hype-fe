import { themes } from './contract';

const hints = [
  /바다|바닷|파도|해변|해수욕장|해안|물결/,
  /야경|야간|밤|네온|조명|불빛/,
  /산책|산길|공원|숲|자연|정원|단풍|벚꽃/,
  /한옥|유적|전통|궁궐|불국사|사찰|첨성대|궁전|경복궁|문화재/,
  /시장|음식|먹방|맛집|카페|디저트|요리|커피|비빔밥/,
  /경쾌|빠른|활기|에너지|축제|서핑|드라이브|스포츠|자전거|신나/,
  /커플|연인|가족|함께|엄마|아빠|부모|친구|아이들|우정/,
  /설명|소개|방법|안내|정보|배우|사용법|정리/,
  /차분|조용|느린|노을|비 오는|새벽|잔잔|고요|여운/
];

export function matchedThemes(text: string, scores: number[]) {
  return themes
    .map((_, i) => ({
      i,
      score: (scores[i] ?? 0) + (hints[i].test(text) ? 0.045 : 0)
    }))
    .sort((a, b) => b.score - a.score)
    .map((v) => v.i);
}
