<template>
  <nav class="mobile-bottom-navigation" aria-label="手机主导航">
    <button
      v-for="item in items"
      :key="item.to"
      type="button"
      :class="{ active: isActive(item) }"
      :aria-current="isActive(item) ? 'page' : undefined"
      @click="go(item.to)"
    >
      <component :is="item.icon" aria-hidden="true" />
      <span>{{ item.label }}</span>
    </button>
  </nav>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import type { Component } from 'vue'

export type MobileNavigationItem = { label: string; to: string; icon: Component; activePaths?: string[] }

const props = defineProps<{ items: MobileNavigationItem[]; activeTo?: string }>()

const route = useRoute()
const router = useRouter()

function isActive(item: MobileNavigationItem) {
  if (props.activeTo) return props.activeTo === item.to
  const specific = props.items.find(candidate => candidate.activePaths?.some(path => route.path === path || route.path.startsWith(path + '/')))
  if (specific) return specific === item
  return route.path === item.to || route.path.startsWith(item.to + '/')
}

function go(to: string) {
  if (route.fullPath !== to) void router.push(to)
}
</script>

<style scoped>
.mobile-bottom-navigation { display: none; }

@media (max-width: 768px) {
  .mobile-bottom-navigation {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    min-height: 68px;
    padding: 8px 8px max(8px, env(safe-area-inset-bottom));
    border-top: 1px solid var(--color-border-light);
    background: #fff;
  }

  .mobile-bottom-navigation button {
    display: grid;
    place-items: center;
    gap: 3px;
    min-width: 0;
    min-height: 48px;
    padding: 3px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: var(--color-text-placeholder);
    font: inherit;
    font-size: 11px;
    line-height: 1.2;
    cursor: pointer;
  }

  .mobile-bottom-navigation button.active { color: #171717; font-weight: 700; }
  .mobile-bottom-navigation svg { width: 23px; height: 23px; }
  .mobile-bottom-navigation button.active svg { color: #171717; }
  .mobile-bottom-navigation button:focus-visible { outline: 3px solid var(--color-focus-ring); outline-offset: 2px; }
}
</style>
