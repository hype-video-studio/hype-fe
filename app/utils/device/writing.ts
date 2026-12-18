import { durationConflict } from '#shared/prompt';
import { themes, type Result } from './contract';

export type WritingKind = 'topic' | 'title' | 'scene' | 'caption';
export type Brief = { kind: WritingKind; source: string; context: string };
export const writing = {
  topic: {
    label: '주제 다듬기',
    limit: 2000,
    task: '이 영상을 어떻게 찍을지 카메라 구도나 움직임을 한 문장으로 제안해 줘. 인물, 주소, 정보는 추가하지 마.'
  },
  title: {
    label: '영상 제목 제안',
    limit: 100,
    task: '주요 장소를 넣어서 영상 제목을 25자 안으로 지어 줘. 설명 없이 제목만 써.'
  },
  scene: {
    label: '장면 설명 제안',
    limit: 350,
    task: '장소가 어떻게 보이는지 영상의 한 장면을 한 문장으로 묘사해 줘.'
  },
  caption: {
    label: '자막 문구 제안',
    limit: 300,
    task: '이 장면을 소개하는 짧은 한 줄 자막을 25자 안으로 써 줘. 자막만 써.'
  }
} as const;

// Ordered like the embedding prompts in themes. Short lines avoid invented
// place names. Only the user's brief supplies names, numbers or claims.
const copy = [
  [
    '물결을 따라',
    '파도 소리에 발걸음을 맞춰요.',
    '수평선을 넓게 담은 뒤 발끝에 닿는 물결을 가까이 보여 줘.',
    '물결 위에 번지는 빛을 따라 시선이 멀어진다.'
  ],
  [
    '밤이 켜지는 시간',
    '불빛이 하나둘 켜지기 시작해요.',
    '어둠 속 작은 불빛에서 시작해 야경 전체로 천천히 펼쳐 줘.',
    '화면 한쪽의 작은 불빛 너머로 밤 풍경이 펼쳐진다.'
  ],
  [
    '천천히 걷는 하루',
    '바람이 지나간 자리에 잠시 멈춰요.',
    '바람에 움직이는 잎을 가까이 담고 길을 따라 시선을 옮겨 줘.',
    '바람에 흔들리는 잎 사이로 부드러운 빛이 비친다.'
  ],
  [
    '시간이 머문 자리',
    '오래된 풍경 속으로 한 걸음 더.',
    '오래된 재료의 질감을 먼저 보여 주고 주변 풍경으로 시선을 넓혀 줘.',
    '빛과 그늘을 따라 오래된 표면의 결이 드러난다.'
  ],
  [
    '한입에 담은 여행',
    '딱 한입이면 기억에 남을 맛.',
    '음식을 준비하는 손에서 시작해 완성된 한 접시로 이어 줘.',
    '분주하게 움직이는 손 너머로 한 접시가 완성된다.'
  ],
  [
    '멈추지 않는 하루',
    '지금부터 속도를 올려 볼까요?',
    '움직임에 맞춰 리듬감 있게 컷을 바꾼 뒤 마지막 장면만 길게 남겨 줘.',
    '움직임을 따라 빠르게 바뀌던 배경이 한순간 선명해진다.'
  ],
  [
    '우리의 하루',
    '함께라서 더 오래 기억할 오늘.',
    '서로 눈을 맞추는 순간과 나란히 걷는 뒷모습을 담아 줘.',
    '서로를 보며 웃다가 나란히 걸어가는 뒷모습이 보인다.'
  ],
  [
    '한눈에 보기',
    '첫 장면부터 차근차근 살펴봐요.',
    '가장 중요한 장면부터 보여 주고 핵심을 짧은 자막으로 정리해 줘.',
    '넓은 전경을 보여 준 뒤 눈에 띄는 한 부분을 가까이 담는다.'
  ],
  [
    '여운이 남는 순간',
    '이 순간이 조금 더 길었으면 해요.',
    '잔잔한 음악에 맞춰 빛이 변하는 모습을 담고 마지막 컷은 천천히 흐려 줘.',
    '부드러운 빛이 화면 위에 천천히 번지다 사라진다.'
  ]
] as const;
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
const line = (text: string) => text.replace(/\s+/g, ' ').trim();
export function copyPrompt(brief: Brief, variation: number) {
  const clean = (s: string) =>
    line(s)
      .replace(/[<>|]/g, '')
      .replace(/\/(?:no_)?think/gi, '')
      .slice(0, 240);
  const style = [
    '담백하고 자연스럽게',
    '리듬감 있고 경쾌하게',
    '차분하고 감성적으로'
  ][variation % 3];
  const details = brief.context
    ? '장소와 맥락: ' + clean(brief.context) + '\n'
    : '';
  return (
    '<|im_start|>system\n한국어 영상 작가입니다. 주어진 내용에서 지명과 사실을 그대로 유지합니다. 다른 장소를 추가하지 않습니다. 따옴표, 설명, 번호 없이 결과 한 줄만 씁니다.<|im_end|>\n' +
    '<|im_start|>user\n' +
    details +
    '원문: ' +
    clean(brief.source) +
    '\n' +
    writing[brief.kind].task +
    ' ' +
    style +
    ' 써 줘. /no_think<|im_end|>\n' +
    '<|im_start|>assistant\n<think>\n\n</think>\n\n'
  );
}

export function cleanCopy(brief: Brief, raw: string) {
  const pieces = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .split(/\r?\n/)
    .map((s) =>
      s
        .replace(
          /^\s*(?:[-*•]\s*|\d+[.)]\s*)?(?:(?:영상 )?(?:제목|자막|결과|장면 설명|기획안?)\s*[:：]\s*)?/,
          ''
        )
        .replace(/^[\s"'“‘「*#]+|[\s"'”’」*#]+$/g, '')
        .trim()
    );
  const candidate = pieces.find((s) => s.length >= 4 && !/[:：]$/.test(s));
  if (
    !candidate ||
    candidate.length >
      Math.min(brief.kind === 'caption' ? 54 : 140, writing[brief.kind].limit)
  )
    return '';
  if (
    !/[가-힣]/.test(candidate) ||
    /[<>{}|\u4e00-\u9fff]|https?:|(.{2,10})\1{2,}|원문|no_think|영상 작가|결과만|예시|써 줘|써주세요|설명 없이/.test(
      candidate
    )
  )
    return '';
  const input = brief.source + ' ' + brief.context;
  if (line(brief.source) === candidate || durationConflict(candidate))
    return '';
  const invented =
    candidate.match(
      /어린이|아이들|연인|여자|남자|가족|캐릭터|학생|인물|[가-힣]{2,5}(?:광역시|특별시|특별자치도|군청|구청)|\d+(?:년|월|일|명|위|원|시|개)/g
    ) ?? [];
  if (invented.some((detail) => !input.includes(detail))) return '';
  if (
    /에 위치|주소|명소입니다|해설|촬영 방법은|촬영법|프롬프트|촬영하세요|<\||출력|방문객/.test(
      candidate
    )
  )
    return '';
  if (
    brief.kind === 'topic' &&
    !/촬영|카메라|줌|앵글|보여|담|초점|프레임|풍경|장면|화면|컷|조명|렌즈|클로즈업|구도|천천히|시작해/.test(
      candidate
    )
  )
    return '';
  const places =
    candidate.match(
      /서울|부산|경주|제주|인천|대구|광주|울산|강릉|대전|전주|여수|해운대|광안리|불국사|첨성대|남산|한강|한라산|월정교|북촌/g
    ) ?? [];
  if (places.some((place) => !input.includes(place))) return '';
  if (
    brief.kind === 'topic' &&
    !line(brief.source)
      .split(' ')
      .every((part) => candidate.includes(part))
  ) {
    const prefix = line(brief.source);
    return prefix + (prefix.match(/[.!?]$/) ? ' ' : '. ') + candidate;
  }
  return candidate;
}

export function suggestions(brief: Brief, result: Result, attempt: number) {
  const anchor =
    line(brief.context).split(/[·,→]/)[0].trim() || line(brief.source);
  const key =
    anchor.length > 28
      ? anchor.slice(0, 26).replace(/\s+\S*$/, '') + '…'
      : anchor;
  const match = result.kind === 'match';
  const proposed = result.kind === 'copy' ? cleanCopy(brief, result.text) : '';
  const choices = matchedThemes(
    brief.source + ' ' + brief.context,
    match ? result.scores : []
  );
  const best = choices[0];
  // Do not add a guessed landmark or action to an ambiguous brief.
  const index =
    match || hints[best].test(brief.source + ' ' + brief.context) ? best : 7;
  const [title, caption, topic, scene] = copy[index];
  const alternatives = {
    topic: [
      topic,
      '가장 눈에 띄는 장면으로 시작해서 마지막에 첫 장면으로 자연스럽게 이어 줘.',
      '가까이서 본 모습과 전체 풍경을 번갈아 보여 주고 현장 소리를 살려 줘.'
    ].map(
      (extra) =>
        line(brief.source) +
        (line(brief.source).match(/[.!?]$/) ? ' ' : '. ') +
        extra
    ),
    title: [key + ', ' + title, title + ' · ' + key, key + '의 하루'],
    scene: [
      (key ? key + ' — ' : '') + scene,
      '가까운 곳에서 먼 곳으로 초점이 옮겨가며 ' + key + '의 전경이 보인다.',
      key + '의 가장 인상적인 부분을 화면 중앙에 담고 잠시 머문다.'
    ],
    caption: [caption, key + ' · ' + title, '잠깐, 이 장면을 기억해 두세요.']
  }[brief.kind];
  const recommended = alternatives[attempt % alternatives.length];
  return { text: proposed || recommended, template: !proposed && !match };
}
