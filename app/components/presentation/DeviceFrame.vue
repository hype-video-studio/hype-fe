<script setup lang="ts">
defineProps<{ device: 'phone' | 'laptop'; screenshot: string }>();
</script>

<template>
  <div
    aria-hidden="true"
    class="relative mx-auto flex aspect-[6/5] w-[96%] items-center justify-center"
  >
    <div
      class="relative bg-linear-to-br from-[#f5f5f6] via-[#66676b] to-[#cacbd0] shadow-[0_8px_14px_-6px_#000b]"
      :class="
        device === 'phone'
          ? 'aspect-[10/21] w-[37%] rounded-[21%/10%] p-[0.8%] ring-1 ring-black'
          : 'aspect-[1.54] w-[88%] rounded-t-[5%_8%] rounded-b-[1%] p-[0.55%]'
      "
    >
      <template v-if="device === 'phone'">
        <span
          class="absolute top-[22%] -left-[1.5%] h-[7%] w-[2%] rounded-l-sm bg-zinc-400 shadow-[0_15px_#888]"
        ></span>
        <span
          class="absolute top-[29%] -right-[1.5%] h-[12%] w-[2%] rounded-r-sm bg-zinc-400"
        ></span>
      </template>
      <div
        class="relative size-full bg-black"
        :class="
          device === 'phone'
            ? 'rounded-[20%/9.5%] p-[4%]'
            : 'rounded-t-[4.5%_7%] px-[2%] pt-[2%] pb-[3%]'
        "
      >
        <div
          class="relative size-full overflow-hidden bg-surface-outer"
          :class="
            device === 'phone' ? 'rounded-[18%/8.5%]' : 'rounded-t-[3%_5%]'
          "
        >
          <div
            class="absolute inset-x-0"
            :class="
              device === 'phone' ? 'top-[7%] bottom-[4%]' : 'top-[5%] bottom-0'
            "
          >
            <img
              loading="lazy"
              decoding="async"
              :src="screenshot"
              alt=""
              class="size-full object-contain"
            />
          </div>
          <span
            class="absolute left-1/2 -translate-x-1/2 bg-black"
            :class="
              device === 'phone'
                ? 'top-[1.5%] h-[3.5%] w-[30%] rounded-full'
                : 'top-0 h-[4%] w-[13%] rounded-b-[20%_50%]'
            "
          ></span>
          <span
            v-if="device === 'phone'"
            class="absolute bottom-[1.3%] left-1/2 h-[0.6%] w-1/3 -translate-x-1/2 rounded-full bg-white/80"
          ></span>
        </div>
      </div>
      <div
        v-if="device === 'laptop'"
        class="absolute top-full left-1/2 h-[6%] w-[113%] -translate-x-1/2 rounded-b-[5%_85%] bg-linear-to-b from-zinc-200 via-zinc-400 to-zinc-600 shadow-[0_3px_5px_#0009]"
      >
        <div class="mx-auto h-1/2 w-[16%] rounded-b-full bg-zinc-500/65"></div>
      </div>
    </div>
  </div>
</template>
