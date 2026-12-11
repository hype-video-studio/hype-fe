<script setup lang="ts">
const sections = [
  '기획 배경 & 목표',
  '추진 계획',
  '시장 분석',
  '개발 결과',
  '개발 환경 & 시스템 구조',
  '화면 흐름도 및 시연',
  '적용 패턴 & 핵심 알고리즘',
  '기대 효과',
  '개발 후기',
  'AI 사용 보고서'
];
</script>

<template>
  <section data-presentation class="flex min-w-0 flex-1 flex-col">
    <header
      class="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-center bg-[#17171c]"
    >
      <h1 class="text-xl font-semibold tracking-tight text-[#f2f4f6]">목차</h1>
    </header>
    <div class="flex flex-1 flex-col px-4 py-6 sm:px-5 sm:py-10">
      <ol
        aria-label="발표 목차"
        class="m-auto w-fit space-y-[clamp(8px,1.5dvh,20px)] text-[#f2f4f6]"
      >
        <li
          v-for="(title, index) in sections"
          :key="title"
          class="w-fit origin-left text-[clamp(1.125rem,min(2.5vw,4vh),2.25rem)] leading-[1.35] font-semibold tracking-tight transition-transform duration-200 ease-out hover:scale-105 motion-reduce:transition-none"
        >
          {{ index + 1 }}.&nbsp;{{ title }}
        </li>
      </ol>
    </div>
  </section>
</template>
