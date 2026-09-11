<template>
  <span class="brand-lockup" role="img" aria-label="向阳学力，让成绩向上，让少年向阳">
    <img :src="logoMark" alt="" width="64" height="60" />
    <span class="brand-wordmark">
      <strong>向阳<span>学</span>力</strong>
      <small>— 让成绩向上，让少年向阳 —</small>
    </span>
  </span>
</template>

<script setup lang="ts">
import logoMark from '@/assets/brand/logo-mark.png'
</script>

<style scoped>
.brand-lockup { display: inline-flex; align-items: center; gap: .55em; font-size: var(--brand-logo-size, 30px); color: #082e70; white-space: nowrap; }
.brand-lockup img { width: 2em; height: 1.9em; object-fit: contain; flex-shrink: 0; }
.brand-wordmark { display: flex; flex-direction: column; }
.brand-wordmark strong { color: #082e70; font-size: 1em; line-height: 1.25; font-weight: 900; letter-spacing: .02em; }
.brand-wordmark strong span { color: #20ae44; }
.brand-wordmark small { font-size: .28em; letter-spacing: .04em; line-height: 1.8; font-weight: 600; }
</style>
