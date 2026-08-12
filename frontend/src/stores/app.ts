import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useAppStore = defineStore('app', () => {
  // ─── State ────────────────────────────────────
  const globalLoading = ref<boolean>(false)
  const theme = ref<'light'>('light')
  const isMobile = ref<boolean>(false)

  // ─── Actions ──────────────────────────────────
  function setGlobalLoading(val: boolean) {
    globalLoading.value = val
  }

  function detectDevice() {
    isMobile.value = window.innerWidth < 768
  }

  return {
    globalLoading,
    theme,
    isMobile,
    setGlobalLoading,
    detectDevice,
  }
})
