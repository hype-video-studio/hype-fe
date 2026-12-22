<script setup lang="ts">
const competitors = [
  {
    name: 'CapCut',
    icon: '/images/presentation/capcut.ico',
    url: 'https://www.capcut.com/tools/ai-video-generator'
  },
  {
    name: 'InVideo AI',
    icon: '/images/presentation/invideo.png',
    url: 'https://invideo.io/make/AI-VIDEO-Generator/'
  }
];

const rows = [
  ['기획', 'AI 브레인스토밍', '프롬프트로 대본 작성', '대화로 기획안 비교'],
  ['장면 제작', '대본을 장면으로 변환', 'AI가 장면 구성', '연출 검토 후 생성'],
  ['음악', '라이브러리에서 선택', '배경음악 자동 삽입', '영상에 맞춰 작곡'],
  ['수정', '장면·자막·효과 편집', '텍스트로 수정 요청', '원음과 음악 분리 편집']
];
</script>

<template>
  <div class="mx-auto w-full max-w-[1360px] text-center tracking-tight">
    <h2
      class="text-2xl leading-tight font-bold text-balance sm:text-3xl lg:text-4xl"
    >
      기획은 AI와 함께,
      <span class="text-system-blue">최종 편집은 내 손으로</span>
    </h2>
    <div
      class="mt-[clamp(22px,4cqh,60px)] grid items-center gap-7 lg:grid-cols-[36fr_64fr] lg:gap-4"
    >
      <div
        class="relative mx-auto aspect-square w-full max-w-[clamp(268px,42cqh,432px)] rounded-full border border-white/15 bg-linear-to-b from-white/7 to-transparent text-sm font-medium xl:text-base"
        role="group"
        aria-label="Hype의 목표 고객"
      >
        <p class="absolute inset-x-0 top-[7%] text-zinc-300">
          디지털 영상 제작 시장
        </p>
        <div
          class="absolute inset-x-[10%] bottom-[1.5%] aspect-square rounded-full border border-system-blue/40 bg-linear-to-b from-system-blue/15 to-system-blue/5"
        >
          <p class="absolute inset-x-0 top-[9%] text-system-blue-contrast">
            AI 숏폼 제작 시장
          </p>
          <div
            class="absolute inset-x-[14%] bottom-[3%] flex aspect-square flex-col items-center justify-center gap-1 rounded-full border border-system-blue/70 bg-radial-[at_50%_10%] from-system-blue/65 to-[#092044]"
          >
            <img
              loading="lazy"
              src="/images/brand/hype-header-logo.svg"
              alt="Hype"
              class="w-[40%]"
            />
            <p class="text-sm leading-snug font-semibold xl:text-base">
              기획과 편집이<br />낯선 입문자
            </p>
          </div>
        </div>
      </div>
      <table
        class="w-full table-fixed text-xs text-balance leading-snug sm:text-sm xl:text-base"
      >
        <caption class="sr-only">
          AI 숏폼 제작 서비스별 대표 제작 방식
        </caption>
        <thead>
          <tr>
            <th scope="col" class="w-[16%] font-medium text-zinc-400">
              제작 단계
            </th>
            <th v-for="brand in competitors" :key="brand.name" scope="col">
              <a
                :href="brand.url"
                target="_blank"
                rel="noopener"
                class="inline-flex flex-col items-center gap-2 font-semibold hover:underline sm:flex-row sm:text-base xl:text-lg"
              >
                <img
                  loading="lazy"
                  :src="brand.icon"
                  alt=""
                  class="size-6 rounded-md xl:size-7"
                />{{ brand.name }}
              </a>
            </th>
            <th scope="col" class="rounded-t-2xl bg-system-blue/15 py-2">
              <div
                class="flex flex-col items-center justify-center gap-1 sm:flex-row sm:text-lg xl:text-xl"
              >
                <img
                  loading="lazy"
                  src="/images/brand/hype-header-logo.svg"
                  class="w-10 xl:w-12"
                  alt=""
                />Hype
              </div>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/10 border-t border-white/10">
          <tr
            v-for="[stage, capcut, invideo, hype] in rows"
            :key="stage"
            class="group"
          >
            <th
              scope="row"
              class="py-[clamp(14px,2.35cqh,30px)] font-medium text-zinc-300"
            >
              {{ stage }}
            </th>
            <td class="px-1 text-zinc-400">{{ capcut }}</td>
            <td class="px-1 text-zinc-400">{{ invideo }}</td>
            <td
              class="bg-system-blue/10 px-1 font-semibold text-system-blue-contrast group-last:rounded-b-2xl"
            >
              {{ hype }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
