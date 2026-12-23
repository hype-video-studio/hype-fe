<script setup lang="ts">
import {
  ArrowDown,
  ArrowDownUp,
  ArrowRight,
  ArrowRightLeft,
  MonitorSmartphone
} from '@lucide/vue';

const stack = [
  {
    title: '프론트엔드',
    tools: [
      ['nuxt', 'Nuxt 4'],
      ['vue', 'Vue 3'],
      ['pinia', 'Pinia'],
      ['typescript', 'TypeScript'],
      ['tailwindcss', 'Tailwind CSS 4']
    ]
  },
  {
    title: '백엔드',
    tools: [
      ['java', 'Java 25'],
      ['springboot', 'Spring Boot 4'],
      ['spring', 'Spring AI'],
      ['gradle', 'Gradle']
    ]
  },
  {
    title: '데이터베이스',
    tools: [
      ['mysql', 'MySQL'],
      ['mybatis', 'MyBatis'],
      ['flyway', 'Flyway']
    ]
  },
  { title: '영상·음악 처리', tools: [['ffmpeg', 'FFmpeg · ffprobe']] },
  {
    title: '인프라·자동 배포',
    tools: [
      ['oracle', 'OCI'],
      ['cloudflare', 'Cloudflare'],
      ['docker', 'Docker'],
      ['github-actions', 'GitHub Actions']
    ]
  }
] as const;
const services = [
  { name: 'OpenAI', role: '기획·연출·쇼츠 문구', logo: 'openai' },
  { name: 'Gemini Omni', role: '영상 생성', logo: 'google-gemini' },
  { name: 'Lyria 4', role: '음악 생성', logo: 'deepmind' },
  { name: 'YouTube', role: '쇼츠 업로드', logo: 'youtube' }
];
</script>

<template>
  <div
    class="mx-auto grid w-full max-w-[1440px] gap-y-12 tracking-tight lg:grid-cols-2 lg:divide-x lg:divide-white/10"
  >
    <div class="flex flex-col lg:px-[6%]">
      <h2 class="text-center text-2xl font-bold sm:text-3xl xl:text-4xl">
        개발 환경
      </h2>
      <dl
        class="mx-auto mt-[clamp(16px,3cqh,44px)] grid w-full max-w-xl flex-1 divide-y divide-white/10"
      >
        <div
          v-for="item in stack"
          :key="item.title"
          class="flex flex-col justify-center gap-2 py-3"
        >
          <dt class="text-lg font-semibold xl:text-xl 2xl:text-2xl">
            {{ item.title }}
          </dt>
          <dd
            class="grid grid-cols-2 items-center gap-x-2 gap-y-2 text-sm sm:flex sm:flex-wrap sm:gap-x-4 text-zinc-300 xl:gap-x-5 xl:text-base 2xl:text-lg"
          >
            <span
              v-for="[logo, name] in item.tools"
              :key="logo"
              class="inline-flex items-center gap-1.5 only:col-span-2"
            >
              <img
                loading="lazy"
                :src="
                  '/images/presentation/tech/' +
                  logo +
                  (logo === 'mybatis' ? '.png' : '.svg')
                "
                alt=""
                class="size-5 shrink-0 object-contain xl:size-6"
              />
              {{ name }}
            </span>
          </dd>
        </div>
      </dl>
    </div>

    <div class="text-center lg:px-[5%]">
      <h2 class="text-2xl font-bold sm:text-3xl xl:text-4xl">시스템 구조</h2>
      <div
        class="mx-auto mt-[clamp(22px,4cqh,54px)] max-w-2xl text-xs sm:text-sm xl:text-base"
      >
        <div class="flex items-center justify-center gap-2">
          <MonitorSmartphone class="size-6 text-zinc-300" />
          <strong class="text-base font-semibold xl:text-lg"
            >웹 브라우저</strong
          >
          <span class="text-zinc-400">PC · 모바일</span>
        </div>
        <div
          class="relative flex h-[clamp(30px,5cqh,58px)] items-center justify-center text-zinc-400"
        >
          <ArrowDown class="size-5" />
          <span class="absolute left-[calc(50%+16px)] text-xs">HTTPS</span>
        </div>
        <div
          class="rounded-3xl border border-system-blue/35 bg-linear-to-b from-system-blue/10 to-system-blue/[0.025] px-[3%] py-[clamp(14px,2.5cqh,32px)]"
        >
          <h3
            class="flex items-center justify-center gap-2 text-sm font-semibold text-system-blue-contrast sm:text-base xl:text-lg"
          >
            <img
              loading="lazy"
              src="/images/presentation/tech/oracle.svg"
              alt=""
              class="size-6 object-contain"
            />Oracle Cloud Infrastructure
          </h3>
          <div
            class="mt-3 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2"
          >
            <img
              loading="lazy"
              src="/images/presentation/tech/caddy.svg"
              alt=""
              class="size-5 object-contain"
            /><strong>Caddy</strong
            ><span class="text-zinc-300">리버스 프록시</span>
          </div>
          <div
            aria-hidden="true"
            class="ml-[14%] h-[clamp(14px,2.7cqh,32px)] w-[36%] border-x border-zinc-500"
          ></div>
          <div class="grid grid-cols-[28%_7%_30%_7%_28%] items-center">
            <div
              class="flex h-full flex-col justify-center gap-1 rounded-xl border border-white/10 bg-[#242730] py-3"
            >
              <img
                loading="lazy"
                src="/images/presentation/tech/nuxt.svg"
                alt=""
                class="mx-auto size-5 xl:size-6 object-contain"
              /><strong class="text-sm sm:text-base xl:text-lg">Nuxt</strong>
              <span class="text-zinc-300">화면 렌더링</span>
            </div>
            <ArrowRight
              class="mx-auto w-4/5 max-w-5 text-zinc-400"
              aria-label="API 요청"
            />
            <div
              class="flex h-full flex-col justify-center gap-1 rounded-xl border border-system-blue/50 bg-system-blue/15 py-3"
            >
              <img
                loading="lazy"
                src="/images/presentation/tech/springboot.svg"
                alt=""
                class="mx-auto size-5 xl:size-6 object-contain"
              /><strong class="text-sm sm:text-base xl:text-lg"
                >Spring Boot</strong
              >
              <span class="text-system-blue-contrast">영상 제작 관리</span>
            </div>
            <ArrowRightLeft
              class="mx-auto w-4/5 max-w-5 text-zinc-400"
              aria-label="저장 및 조회"
            />
            <div
              class="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#242730] px-1 text-[11px] sm:text-sm xl:text-base"
            >
              <div
                class="flex flex-col items-center justify-center gap-1 py-1.5 font-medium sm:flex-row"
              >
                <img
                  loading="lazy"
                  src="/images/presentation/tech/mysql.svg"
                  alt=""
                  class="size-4 xl:size-5 object-contain"
                />MySQL
              </div>
              <div
                class="flex flex-col items-center justify-center gap-1 py-1.5 font-medium sm:flex-row"
              >
                <img
                  loading="lazy"
                  src="/images/presentation/tech/docker.svg"
                  alt=""
                  class="size-4 xl:size-5 object-contain"
                />Docker Volume
              </div>
            </div>
          </div>
        </div>
        <div
          class="relative flex h-[clamp(36px,6cqh,72px)] items-center justify-center text-system-blue-contrast"
        >
          <ArrowDownUp class="size-5" />
          <span class="absolute left-[calc(50%+16px)] text-xs sm:text-sm"
            >외부 API</span
          >
        </div>
        <dl class="grid grid-cols-4 divide-x divide-white/15">
          <div v-for="service in services" :key="service.name" class="px-1">
            <dt
              class="flex flex-col items-center justify-center gap-1.5 font-semibold sm:text-base 2xl:flex-row 2xl:text-lg"
            >
              <img
                loading="lazy"
                :src="'/images/presentation/tech/' + service.logo + '.svg'"
                alt=""
                class="size-5 shrink-0 object-contain xl:size-6"
              />
              {{ service.name }}
            </dt>
            <dd class="mt-1 text-balance text-zinc-400">{{ service.role }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </div>
</template>
