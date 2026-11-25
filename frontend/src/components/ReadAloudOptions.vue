<template>
  <section class="read-aloud-options" aria-label="英文朗读选项">
    <button type="button" class="read-aloud-toggle" :aria-expanded="expanded" @click="$emit('toggle')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>
      {{ expanded ? '收起朗读' : '读一读' }}
    </button>
    <span v-if="expanded" role="status">点英文旁的小喇叭，就能听短词和句子</span>
    <button v-if="expanded && playbackRate !== undefined" type="button" class="read-aloud-rate"
      :aria-pressed="playbackRate === 0.8" @click="$emit('toggleSlow')">慢速 0.8×</button>
  </section>
</template>

<script setup lang="ts">
defineProps<{ expanded: boolean; playbackRate?: 1 | 0.8 }>()
defineEmits<{ toggle: []; toggleSlow: [] }>()
</script>

<style scoped>
.read-aloud-options { display:flex; align-items:center; flex-wrap:wrap; flex-shrink:0; gap:6px 10px; max-width:100%; margin:0; }
.read-aloud-toggle, .read-aloud-rate { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:44px; padding:6px 12px; border:1px solid var(--color-control-border); border-radius:10px; color:var(--color-secondary-dark); background:var(--color-bg-card); font:inherit; font-size:13px; cursor:pointer; }
.read-aloud-toggle:hover, .read-aloud-toggle[aria-expanded="true"], .read-aloud-rate:hover, .read-aloud-rate[aria-pressed="true"] { background:var(--color-secondary-bg); }
.read-aloud-options button:focus-visible { outline:3px solid var(--color-focus-ring); outline-offset:2px; }
svg { width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
span { color:var(--color-text-secondary); font-size:12px; }
</style>
