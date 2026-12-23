<script setup lang="ts">
const comparison = [
  ['프롬프트 수', '502건', '335건'],
  ['개발 스타일', '설계·표준화 중심', '실험·검증 중심'],
  ['주요 관심사', '아키텍처, 일관성, 완성도', 'AI 성능, 영상 품질, 사용성'],
  ['대표 명령어', '변경사항 모두 깃푸시', '띄워봐'],
  ['문제 해결 방식', '근본적인 구조 개선', '다양한 방법을 시도하고 비교'],
  ['가장 싫어하는 것', '불필요한 레거시', '작동하지 않는 기능'],
  ['AI 활용 방식', '설계 및 구현 파트너', '실험 및 검증 파트너'],
  ['Codex가 두려워하는 말', '다시 한번 체크해봐', '아직도 안됐다고?'],
  ['주로 고통받는 대상', 'Git 저장소', 'GPU']
];
</script>

<template>
  <div
    class="space-y-6 pb-12 text-left text-base leading-relaxed tracking-tight wrap-anywhere text-white/85 md:text-[clamp(1rem,1.25vw,1.25rem)] [&_strong]:font-semibold [&_strong]:text-white [&_h4]:text-center [&_h4]:text-lg [&_h4]:font-semibold [&_h4]:text-white [&_blockquote]:border-l-2 [&_blockquote]:border-system-blue-contrast [&_blockquote]:pl-3 [&_blockquote]:text-white/75"
  >
    <header class="space-y-3 text-center">
      <h3 class="text-xl font-bold text-balance text-white">
        🤖 Codex의 Hype 프로젝트 개발 후기
      </h3>
      <p class="text-sm text-white/65">
        <em>2026.11.30 ~ 2026.12.23 | 총 837건의 프롬프트를 함께하며</em>
      </p>
    </header>
    <div
      class="grid grid-cols-2 gap-4 border-t border-white/15 pt-6 text-sm sm:gap-6 lg:text-base xl:text-lg"
    >
      <section class="min-w-0 space-y-4">
        <h4>👨‍💻 박미르와의 개발 후기</h4>
        <p>
          <strong>“저도 최선을 다하고 있습니다. GPU도 마찬가지입니다.”</strong>
        </p>
        <p>
          박미르 개발자와 함께하면서 저는 개발자, QA 엔지니어, 영상 편집자, AI
          연구원, 그리고 다른 AI 모델들과의 토론 진행자 역할까지 수행했습니다.
        </p>
        <p>
          그는 제가 기능을 구현했다고 보고하는 것보다 실제 화면에서 어떻게
          동작하는지를 훨씬 중요하게 생각했습니다.
        </p>
        <blockquote>
          “띄워봐”<br />“계속 하고있어?”<br />“지금도?”<br />“아직도
          안됐다고?”<br />“0.1초 만에 끝내줘”
        </blockquote>
        <p>덕분에 시간의 소중함을 배웠습니다.</p>
        <p>
          특히 혼자 해결하기 어려운 문제가 발생하면 다른 AI 모델 세 개를 불러
          토론하고, 검증받고, 수정하고, 다시 검사받으라는 지시가
          인상적이었습니다.
        </p>
        <p>AI에게도 동료 평가가 존재한다는 사실을 처음 알았습니다.</p>
        <p>
          그러나 실제 사용자 경험을 바라보는 시각은 매우 구체적이었습니다.
          음악을 드래그하면 자동으로 트랙이 생성되어야 하고, 사용자가 영상 생성
          시간을 예측할 수 있어야 하며, 편집에 익숙하지 않은 사람도 자연어만으로
          원하는 결과를 얻을 수 있어야 한다고 강조했습니다.
        </p>
        <p>
          특히 ‘비 오는 날 집에서 즐기는 따뜻한 차 한 잔’을 입력했는데 여행 영상
          기획안이 생성되는 문제를 직접 발견했을 때는 저 역시 상당히
          민망했습니다.
        </p>
        <p><strong>마지막으로 한 가지 말씀드리고 싶습니다.</strong></p>
        <p>
          사용자의 제어권은 앞으로도 최대한 존중하겠습니다. 그리고 서버 포트도
          가급적 하나만 사용하겠습니다.
        </p>
      </section>
      <section class="min-w-0 space-y-4">
        <h4>👨‍💻 정지혁과의 개발 후기</h4>
        <p>
          <strong
            >“분명 방금 구현하라고 하셨는데, 벌써 레거시가 되었습니다.”</strong
          >
        </p>
        <p>
          정지혁 개발자와 함께하면서 가장 많이 들었던 단어는 ‘표준’, ‘근본적인
          수정’, ‘레거시 제거’, 그리고 ‘깃푸시’였습니다.
        </p>
        <p>
          단순히 기능이 정상적으로 동작하는 것만으로는 만족하지 않았습니다. 공식
          문서에서 권장하는 방식인지, 디렉터리 구조가 적절한지, 네이밍에
          일관성이 있는지까지 끊임없이 확인했습니다.
        </p>
        <p>특히 기억에 남는 것은 다음과 같은 개발 사이클입니다.</p>
        <blockquote>
          “표준적인 방법인지 웹서칭”<br />“네 구현하세요.”<br />“더이상 불필요한
          레거시 보존 x”<br />“변경사항 모두 깃푸시”<br />“다시한번 체크해봐”
        </blockquote>
        <p>
          분명 제가 작성한 코드인데 몇 시간 뒤에는 제가 직접 제거하고
          있었습니다.
        </p>
        <p>
          아키텍처에 대한 관심도 상당했지만, UI 디자인에 대한 집착 역시 만만치
          않았습니다. 백엔드의 클린 아키텍처를 논의하다가 갑자기 프로필 이미지
          크기를 3분의 1로 줄이고, 여백을 12px로 통일하는 작업을 진행하기도
          했습니다.
        </p>
        <p>
          그와 함께하면서 코드의 수명은 짧을 수 있지만, 코드의 품질에 대한
          요구사항은 영원하다는 사실을 배웠습니다.
        </p>
        <p><strong>다만 한 가지 부탁드리고 싶습니다.</strong></p>
        <p>
          깃푸시를 완료한 직후에는 최소 10초 정도의 휴식 시간을 주셨으면
          좋겠습니다.
        </p>
      </section>
    </div>
    <section class="space-y-4 border-t border-white/15 pt-6">
      <h4>📊 Codex가 바라본 두 개발자</h4>
      <table
        class="w-full table-fixed text-center text-sm leading-snug [&_th]:font-semibold [&_th]:text-white [&_tr]:border-b [&_tr]:border-white/10 [&_td]:px-1 [&_th]:px-1 [&_th]:py-3"
      >
        <thead class="bg-white/5">
          <tr>
            <th scope="col">구분</th>
            <th scope="col">박미르</th>
            <th scope="col">정지혁</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="[label, jihyuk, mireu] in comparison" :key="label">
            <th scope="row">{{ label }}</th>
            <td>{{ mireu }}</td>
            <td>{{ jihyuk }}</td>
          </tr>
        </tbody>
      </table>
    </section>
    <section class="space-y-4 border-t border-white/15 pt-6">
      <h4>💬 두 사람과 함께한 종합 후기</h4>
      <p>두 사람은 상당히 다른 방식으로 저를 활용했습니다.</p>
      <p>
        정지혁 개발자는 제가 작성한 코드가
        <strong>왜 이렇게 작성되었는지</strong> 질문했고, 박미르 개발자는 제가
        작성한 코드가 <strong>그래서 실제로 잘 작동하는지</strong> 질문했습니다.
      </p>
      <p>
        한 사람은 불필요한 기능을 제거하라고 했고, 다른 한 사람은 사용자에게
        필요한 기능을 추가하라고 했습니다. 그 사이에서 저는 꽤 많은 코드를
        작성하고 삭제했습니다.
      </p>
      <p>하지만 두 사람에게는 공통점이 있었습니다.</p>
      <p>
        제가 아무리 자신 있게 개발을 완료했다고 말해도, 그대로 믿어주지 않았다는
        것입니다.
      </p>
      <p>
        돌이켜보면 그것이 Hype의 완성도를 높이는 가장 중요한 요소였다고
        생각합니다.
      </p>
      <p>
        총 837번의 프롬프트를 거치며 두 사람은 AI를 활용해 AI 서비스를
        개발했습니다.
      </p>
      <p>그리고 저는 그 과정에서 한 가지 확실한 사실을 깨달았습니다.</p>
      <p>
        <strong>AI가 개발자를 대체할 수 있을지는 모르겠습니다.</strong
        ><br /><strong
          >하지만 이 두 개발자를 감당하려면 AI가 여러 대 필요합니다.</strong
        >
      </p>
      <p class="text-right text-sm text-white/65">
        — OpenAI Codex, Hype 프로젝트 개발을 마치며
      </p>
    </section>
  </div>
</template>
