<script setup lang="ts">
const authors = [
  {
    name: '박미르',
    image: '/images/presentation/mireu.jpg',
    duration: '54s',
    prompts: [
      '영상 생성 요청이 두 번 들어가는 원인부터 찾아줘.',
      '생성 중인 장면마다 진행률을 따로 보여줘.',
      '새로고침해도 진행 중인 작업을 이어서 불러와 줘.',
      '실패한 장면만 다시 만들 수 있게 해줘.',
      '영상 길이가 바뀌면 자막도 같이 이동해야 해.',
      '타임라인 끝에서 소리가 먼저 끊겨. 재현해 봐.',
      '첫 장면을 맨 뒤로 옮기는 테스트를 추가해 줘.',
      '클립을 나눠도 원본 영상은 그대로 유지해 줘.',
      '저장 중에 편집한 내용이 누락되는지 확인해 줘.',
      '자동 저장은 마지막 입력 후 1초 뒤에 실행해 줘.',
      '탭을 닫았다가 다시 열어도 편집 위치를 기억해 줘.',
      '미리보기는 첫 프레임부터 먼저 띄워 줘.',
      '같은 썸네일을 매번 다시 받아오는 이유가 뭐야?',
      '음악만 바꾸면 기존 대사와 영상은 유지해 줘.',
      '배경음이 끝나는 지점에 페이드아웃을 넣어 줘.',
      '모바일에서 재생 헤드가 밀리는 문제를 확인해 줘.',
      '되돌리기 한 번에 한 가지 변경만 취소되게 해줘.',
      '내보내기 전에 빈 장면이 있는지 검사해 줘.',
      '합성 결과와 미리보기의 재생 시간을 비교해 줘.',
      '세로 영상에서도 자막이 잘리지 않는지 테스트해 줘.'
    ]
  },
  {
    name: '정지혁',
    image: '/images/presentation/jihyuk.jpg',
    duration: '62s',
    prompts: [
      '첫 화면에는 채팅 입력창 하나만 크게 보여줘.',
      '주제가 막막한 사람에게 어떤 질문을 먼저 할까?',
      '기획안 세 개를 한눈에 비교할 수 있게 해줘.',
      '제목 위에 첫 장면을 미리 보여주면 어떨까?',
      '선택한 기획안은 채팅 안에 그대로 남겨줘.',
      '생성 버튼에 애플 표준 파란색을 적용해 줘.',
      '헤더는 조금 더 투명하게. 블러도 그에 맞춰줘.',
      '스크롤할 때만 헤더 뒤로 내용이 비치게 해줘.',
      '구분선은 빼고 여백으로 구분해 봐.',
      '세 카드의 제목과 버튼 높이를 맞춰줘.',
      '영상 만드는 동안 지금 뭘 하는지 한 줄로 알려줘.',
      '완성된 영상을 채팅에서 바로 재생하고 싶어.',
      '재생 버튼이 썸네일의 주인공을 가리지 않게 해줘.',
      '한 손으로도 음악을 바꾸기 쉽게 배치해 봐.',
      '아이폰에서 키보드가 올라오면 입력창도 따라오게 해줘.',
      '화면 아래쪽은 안전 영역만큼 띄워줘.',
      '로그인하고 돌아오면 아까 쓴 문장을 복원해 줘.',
      '빈 프로젝트에 첫 영상을 만드는 예시를 넣어줘.',
      '공유 화면에선 영상 자체가 가장 먼저 보이게 해줘.',
      '처음 온 사용자 입장에서 전체 흐름을 다시 살펴봐.'
    ]
  }
];

const report = useTemplateRef('report');
const visible = ref(false);
let observer: IntersectionObserver | undefined;

onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    visible.value = entry.isIntersecting;
  });
  observer.observe(report.value!);
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div
    ref="report"
    class="mx-auto grid w-full max-w-7xl flex-1 grid-cols-2 grid-rows-[1fr_auto] gap-x-4 gap-y-6 text-center sm:gap-x-[5vw] sm:gap-y-[5cqh]"
  >
    <article
      v-for="author in authors"
      :key="author.name"
      class="flex min-w-0 flex-col items-center"
    >
      <h2
        class="flex items-center gap-2 text-[clamp(1.125rem,2vw,2rem)] font-semibold tracking-tight sm:gap-3"
      >
        <img
          loading="lazy"
          :src="author.image"
          alt=""
          class="size-[calc(clamp(4rem,min(12vw,16cqh),9rem)/3)] rounded-full object-cover object-[center_15%]"
        />
        {{ author.name }}
      </h2>
      <div
        tabindex="0"
        :aria-label="author.name + '의 예시 프롬프트'"
        role="region"
        class="group relative mt-4 w-full flex-1 overflow-hidden rounded-lg outline-system-blue-contrast motion-safe:[mask-image:linear-gradient(transparent,#000_23%,#000_77%,transparent)] motion-reduce:overflow-y-auto sm:mt-6"
      >
        <div
          class="absolute inset-x-0 top-0 group-focus-visible:[animation-play-state:paused]"
          :class="{ 'motion-safe:animate-prompt-scroll': visible }"
          :style="{ animationDuration: author.duration }"
        >
          <ul
            v-for="copy in 2"
            :key="copy"
            :aria-hidden="copy === 2"
            :class="{ 'motion-reduce:hidden': copy === 2 }"
          >
            <li
              v-for="prompt in author.prompts"
              :key="prompt"
              class="py-[clamp(0.625rem,1.85cqh,1.5rem)] text-[clamp(0.875rem,1.55vw,1.5rem)] leading-relaxed font-medium tracking-tight text-balance text-white/90"
            >
              {{ prompt }}
            </li>
          </ul>
        </div>
      </div>
    </article>
    <footer
      class="col-span-2 flex items-center justify-center gap-4 pb-2 sm:gap-6"
    >
      <span class="text-xs font-medium text-white/55 sm:text-base"
        >사용한 도구</span
      >
      <ul
        class="flex items-center gap-4 text-sm font-semibold tracking-tight sm:gap-6 sm:text-lg"
      >
        <li class="flex items-center gap-1.5">
          <img
            loading="lazy"
            src="/images/presentation/tech/codex.png"
            alt=""
            class="size-[1.75em]"
          />
          Codex
        </li>
        <li class="flex items-center gap-2">
          <img
            loading="lazy"
            src="/images/presentation/tech/kiro.png"
            alt=""
            class="size-[1.45em]"
          />
          Kiro
        </li>
      </ul>
    </footer>
  </div>
</template>
