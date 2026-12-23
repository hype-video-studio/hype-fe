<script setup lang="ts">
import prompts from './prompts.json';

const authors = [
  {
    name: '박미르',
    image: '/images/presentation/mireu.jpg',
    prompts: prompts.mireu
  },
  {
    name: '정지혁',
    image: '/images/presentation/jihyuk.jpg',
    prompts: prompts.jihyuk
  }
];
</script>

<template>
  <div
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
      <PresentationScrollingText
        :label="author.name + '의 실제 Codex 프롬프트'"
        class="mt-4 flex-1 [--fade:23%] sm:mt-6"
      >
        <ul>
          <li
            v-for="(prompt, index) in author.prompts"
            :key="index"
            class="py-[clamp(0.625rem,1.85cqh,1.5rem)] text-[clamp(0.875rem,1.55vw,1.5rem)] leading-relaxed font-medium tracking-tight whitespace-pre-wrap text-balance wrap-anywhere text-white/90"
          >
            {{ prompt }}
          </li>
        </ul>
      </PresentationScrollingText>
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
